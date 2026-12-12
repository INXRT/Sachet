"""4-stage pipeline orchestrator persisting stage checkpoints and streaming SSE progress."""

from __future__ import annotations

import json
import time
from collections.abc import Iterator
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from backend.app.agents.card_builder import CardBuilderAgent
from backend.app.agents.episodic_memory import EpisodicMemoryAgent
from backend.app.agents.llm_router import LLMRouter
from backend.app.agents.noise_compactor import NoiseCompactorAgent
from backend.app.agents.physics_checker import PhysicsCheckerAgent
from backend.app.db.models import OperatorCard, PipelineRun


class SachetOrchestrator:
    """Runs Stage 1 -> 2 -> 3 -> 4 and strictly pauses at AWAITING_HUMAN_GATE."""

    def __init__(self) -> None:
        self.llm_router = LLMRouter()
        self.stage1 = NoiseCompactorAgent()
        self.stage2 = EpisodicMemoryAgent(self.llm_router)
        self.stage3 = PhysicsCheckerAgent()
        self.stage4 = CardBuilderAgent(self.llm_router)

    def execute_pipeline_events(
        self,
        db: Session,
        raw_bytes: bytes,
        source_filename: str,
        trigger_type: str = "upload",
        fallback_vehicle_code: str = "UNKNOWN-UNIT",
        fallback_domain: str = "aviation",
        simulate_sensor_dropout: bool = False,
        simulate_api_timeout: bool = False,
        retry_base_seconds: float | None = None,
    ) -> Iterator[dict[str, Any]]:
        """Execute all 4 stages while yielding SSE-ready stage checkpoint events."""
        overall_start = time.perf_counter()
        run = PipelineRun(
            vehicle_code=fallback_vehicle_code,
            domain=fallback_domain,
            trigger_type=trigger_type,
            source_filename=source_filename,
            status="RUNNING",
            current_stage="NOISE_COMPACTOR",
            stage_timings_json={},
            stage_snapshots_json={},
            degraded_flags_json=[],
        )
        db.add(run)
        db.commit()
        db.refresh(run)

        yield {"event": "run_started", "run_id": run.id, "stage": "NOISE_COMPACTOR"}

        try:
            # --- Stage 1: Noise Compactor (Router) ---
            parsed, snap1 = self.stage1.run(
                raw_bytes=raw_bytes,
                fallback_vehicle_code=fallback_vehicle_code,
                fallback_domain=fallback_domain,
                force_sensor_dropout=simulate_sensor_dropout,
            )
            run.vehicle_code = parsed.vehicle_code
            run.domain = parsed.domain
            run.total_rows = parsed.total_rows
            run.clean_rows = parsed.clean_rows
            run.quarantined_rows = parsed.quarantined_rows
            run.noise_filtered_pct = parsed.noise_filtered_pct
            run.current_stage = "EPISODIC_MEMORY"
            run.stage_timings_json = {**run.stage_timings_json, "NOISE_COMPACTOR": snap1["duration_ms"]}
            run.stage_snapshots_json = {**run.stage_snapshots_json, "NOISE_COMPACTOR": snap1}

            flags: list[str] = []
            if parsed.gps_fallback_active:
                flags.append("SENSOR_DROPOUT_GPS_FALLBACK")
            if parsed.csv_integrity_degraded:
                flags.append("BROKEN_CSV_QUARANTINE")
            run.degraded_flags_json = flags
            db.commit()

            yield {"event": "stage_complete", "run_id": run.id, "stage": "NOISE_COMPACTOR", "snapshot": snap1}

            # --- Stage 2: Episodic Memory (Evaluator-Optimizer) ---
            episodic, snap2 = self.stage2.run(
                db=db,
                parsed=parsed,
                simulate_api_timeout=simulate_api_timeout,
                retry_base_seconds=retry_base_seconds,
            )
            if episodic.api_degraded:
                flags.append("EXTERNAL_API_TIMEOUT_CACHED_FALLBACK")
                run.degraded_flags_json = flags
            run.current_stage = "PHYSICS_CHECKER"
            run.stage_timings_json = {**run.stage_timings_json, "EPISODIC_MEMORY": snap2["duration_ms"]}
            run.stage_snapshots_json = {**run.stage_snapshots_json, "EPISODIC_MEMORY": snap2}
            db.commit()

            yield {"event": "stage_complete", "run_id": run.id, "stage": "EPISODIC_MEMORY", "snapshot": snap2}

            # --- Stage 3: Physics Checker (Tool Call) ---
            physics, snap3, sandbox_fallback = self.stage3.run(parsed=parsed, episodic=episodic)
            if sandbox_fallback:
                flags.append(sandbox_fallback)
                run.degraded_flags_json = flags
            run.current_stage = "CARD_BUILDER"
            run.stage_timings_json = {**run.stage_timings_json, "PHYSICS_CHECKER": snap3["duration_ms"]}
            run.stage_snapshots_json = {**run.stage_snapshots_json, "PHYSICS_CHECKER": snap3}
            db.commit()

            yield {"event": "stage_complete", "run_id": run.id, "stage": "PHYSICS_CHECKER", "snapshot": snap3}

            # --- Stage 4: Card Builder + Strict Human Gate Pause ---
            card, snap4 = self.stage4.run(
                db=db,
                run=run,
                parsed=parsed,
                episodic=episodic,
                physics=physics,
                sandbox_fallback_flag=sandbox_fallback,
            )
            total_ms = int((time.perf_counter() - overall_start) * 1000)
            run.current_stage = "HUMAN_GATE"
            run.status = "AWAITING_HUMAN_GATE"
            run.duration_ms = total_ms
            run.completed_at = datetime.now(timezone.utc)
            run.stage_timings_json = {**run.stage_timings_json, "CARD_BUILDER": snap4["duration_ms"]}
            run.stage_snapshots_json = {**run.stage_snapshots_json, "CARD_BUILDER": snap4}
            db.commit()
            db.refresh(card)

            yield {
                "event": "awaiting_human_gate",
                "run_id": run.id,
                "card_id": card.id,
                "stage": "HUMAN_GATE",
                "duration_ms": total_ms,
                "snapshot": snap4,
            }
        except Exception as exc:
            run.status = "FAILED"
            run.error_message = str(exc)
            run.duration_ms = int((time.perf_counter() - overall_start) * 1000)
            run.completed_at = datetime.now(timezone.utc)
            db.commit()
            yield {"event": "run_failed", "run_id": run.id, "error": str(exc)}

    def execute_pipeline(
        self,
        db: Session,
        raw_bytes: bytes,
        source_filename: str,
        trigger_type: str = "upload",
        fallback_vehicle_code: str = "UNKNOWN-UNIT",
        fallback_domain: str = "aviation",
        simulate_sensor_dropout: bool = False,
        simulate_api_timeout: bool = False,
        retry_base_seconds: float | None = None,
    ) -> tuple[PipelineRun, OperatorCard | None]:
        """Synchronously execute the 4-stage pipeline and return (PipelineRun, OperatorCard)."""
        run_id: str | None = None
        for evt in self.execute_pipeline_events(
            db=db,
            raw_bytes=raw_bytes,
            source_filename=source_filename,
            trigger_type=trigger_type,
            fallback_vehicle_code=fallback_vehicle_code,
            fallback_domain=fallback_domain,
            simulate_sensor_dropout=simulate_sensor_dropout,
            simulate_api_timeout=simulate_api_timeout,
            retry_base_seconds=retry_base_seconds,
        ):
            if "run_id" in evt:
                run_id = evt["run_id"]

        run = db.query(PipelineRun).filter(PipelineRun.id == run_id).first()
        card = db.query(OperatorCard).filter(OperatorCard.run_id == run_id).first() if run else None
        assert run is not None
        return run, card


def format_sse_event(payload: dict[str, Any]) -> str:
    """Format a dictionary as an SSE data frame."""
    event_name = payload.get("event", "message")
    return f"event: {event_name}\ndata: {json.dumps(payload)}\n\n"
