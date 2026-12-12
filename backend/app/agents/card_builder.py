"""Stage 4 Sub-Agent: Card Builder + Mandatory Human-in-the-Loop Gate."""

from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from backend.app.agents.episodic_memory import EpisodicContext
from backend.app.agents.llm_router import LLMRouter
from backend.app.db.models import OperatorCard, PipelineRun, TelemetryWindow
from backend.app.sandbox.base import SandboxExecutionResult
from backend.app.services.csv_parser import ParsedTelemetry


class CardBuilderAgent:
    """Stage 4 (HITL): compiles 2-Minute Operator Card and strictly pauses before action."""

    stage_name = "CARD_BUILDER"

    def __init__(self, llm_router: LLMRouter) -> None:
        self.llm_router = llm_router

    def run(
        self,
        db: Session,
        run: PipelineRun,
        parsed: ParsedTelemetry,
        episodic: EpisodicContext,
        physics: SandboxExecutionResult,
        sandbox_fallback_flag: str | None = None,
    ) -> tuple[OperatorCard, dict[str, Any]]:
        started = time.perf_counter()

        # 1. Compute calibrated confidence score (penalized by broken CSV rows, sensor dropouts, API degradation)
        confidence = 0.97
        if parsed.csv_integrity_degraded:
            penalty = min(0.28, 0.14 + parsed.quarantined_rows * 0.01)
            confidence -= penalty
        if parsed.gps_fallback_active:
            confidence -= 0.12
        if episodic.api_degraded:
            confidence -= 0.06
        confidence = round(max(0.35, min(0.99, confidence)), 2)

        # 2. Determine risk level & recommended gated action
        breaches = physics.breached_checks
        requires_mandatory_inspection = bool(
            parsed.csv_integrity_degraded or parsed.gps_fallback_active or breaches
        )

        if len(breaches) >= 2 or "railway_braking_distance" in breaches:
            risk_level = "CRITICAL"
        elif len(breaches) == 1:
            risk_level = "HIGH"
        elif parsed.gps_fallback_active or parsed.csv_integrity_degraded:
            risk_level = "MEDIUM"
        else:
            risk_level = "LOW"

        if breaches:
            if parsed.domain == "aviation":
                recommended_action = "HOLD_AOG"
            elif "railway_braking_distance" in breaches:
                recommended_action = "SPEED_LIMIT"
            else:
                recommended_action = "BAY_INSPECTION"
        elif parsed.gps_fallback_active or parsed.csv_integrity_degraded:
            recommended_action = "BAY_INSPECTION"
        elif episodic.matched_serviced_quirk:
            recommended_action = "MONITOR"
        else:
            recommended_action = "CLEAR"

        # 3. Assemble operator alert banners for all active failure modes
        banners: list[dict[str, Any]] = list(episodic.api_banners)
        if parsed.gps_fallback_active:
            banners.append(
                {
                    "code": "SENSOR_DEGRADED",
                    "severity": "critical",
                    "title": "Primary Sensor Dropout — GPS Backup Active (Margin 15% → 35%)",
                    "detail": (
                        f"{parsed.sensor_offline_count} telemetry rows reported OFFLINE/DROPPED probes. "
                        "Switched to GPS/motion proxy channels and expanded physics safety margin from 15% to 35%."
                    ),
                }
            )
        if parsed.csv_integrity_degraded:
            banners.append(
                {
                    "code": "CSV_QUARANTINE",
                    "severity": "warning",
                    "title": f"Broken CSV Rows Isolated ({parsed.quarantined_rows} quarantined)",
                    "detail": (
                        f"Isolated {parsed.quarantined_rows} malformed rows and {len(parsed.header_warnings)} "
                        "broken header block(s) without crashing. Confidence lowered; mandatory human inspection required."
                    ),
                }
            )
        if sandbox_fallback_flag:
            banners.append(
                {
                    "code": "SANDBOX_FALLBACK",
                    "severity": "info",
                    "title": "Daytona Remote Sandbox Fallback Used",
                    "detail": f"Executed deterministic physics locally ({sandbox_fallback_flag}).",
                }
            )

        sensor_health_status = (
            "DEGRADED"
            if parsed.gps_fallback_active
            else ("WARNING" if parsed.csv_integrity_degraded else "NOMINAL")
        )

        # 4. Synthesize concise 2-Minute Operator Card summary via TrueFoundry GPT-4o or offline router
        risk_summary, card_model = self.llm_router.summarize_operator_card(
            {
                "vehicle_code": parsed.vehicle_code,
                "domain": parsed.domain,
                "risk_level": risk_level,
                "breached_checks": breaches,
                "safety_margin_pct": physics.safety_margin_pct,
                "gps_fallback_active": parsed.gps_fallback_active,
                "quarantined_rows": parsed.quarantined_rows,
                "open_tickets": episodic.open_tickets,
                "matched_serviced_quirk": episodic.matched_serviced_quirk,
            }
        )

        # 5. Update rolling 30-day memory & vehicle sensor health
        episodic.vehicle.sensor_health = sensor_health_status
        window_summary = {
            k: v.get("max") if k in {"egt_c", "bearing_vib_g", "bearing_temp_c", "brake_disc_temp_c"} else v.get("min")
            for k, v in parsed.metric_stats.items()
        }
        db.add(
            TelemetryWindow(
                vehicle_id=episodic.vehicle.id,
                run_id=run.id,
                recorded_at=datetime.now(timezone.utc),
                source_file=run.source_filename,
                anomaly_count=parsed.compacted_event_rows,
                noise_reduction_pct=parsed.noise_filtered_pct,
                confidence_score=confidence,
                summary_json=window_summary,
            )
        )

        drift_evidence = {
            "drift_narrative": episodic.drift_narrative,
            "evaluator_model": episodic.evaluator_model,
            "card_model": card_model,
            "drift_alerts": episodic.drift_alerts,
            "open_tickets": episodic.open_tickets,
            "serviced_quirk_matches": episodic.serviced_quirk_matches,
            "matched_serviced_quirk": episodic.matched_serviced_quirk,
            "baselines": episodic.baselines,
            "history_timeline": episodic.history_timeline,
            "crew_notes": parsed.crew_notes,
            "weather_context": episodic.weather_context,
            "crew_context": episodic.crew_context,
            "chart_points": parsed.chart_points,
        }

        physics_proof = {
            "sandbox_backend": physics.backend,
            "passed": physics.passed,
            "safety_margin_pct": physics.safety_margin_pct,
            "breached_checks": physics.breached_checks,
            "checks": physics.checks,
            "stdout_trace": physics.stdout_trace,
            "execution_ms": physics.execution_ms,
        }

        card = OperatorCard(
            run_id=run.id,
            vehicle_id=episodic.vehicle.id,
            vehicle_code=parsed.vehicle_code,
            domain=parsed.domain,
            risk_level=risk_level,
            recommended_action=recommended_action,
            risk_summary=risk_summary,
            anomalies_json=parsed.anomaly_events[:25],
            drift_evidence_json=drift_evidence,
            physics_proof_json=physics_proof,
            gps_fallback_active=parsed.gps_fallback_active,
            gps_backup_json=parsed.gps_backup_summary,
            safety_margin_pct=physics.safety_margin_pct,
            confidence_score=confidence,
            sensor_health_status=sensor_health_status,
            requires_mandatory_inspection=requires_mandatory_inspection,
            alert_banners_json=banners,
            gate_status="PENDING_SIGNOFF",
        )
        db.add(card)
        db.flush()

        elapsed_ms = int((time.perf_counter() - started) * 1000)
        snapshot = {
            "stage": self.stage_name,
            "pattern": "Human-in-the-Loop Gate",
            "card_id": card.id,
            "risk_level": risk_level,
            "recommended_action": recommended_action,
            "gate_status": card.gate_status,
            "confidence_score": confidence,
            "safety_margin_pct": physics.safety_margin_pct,
            "card_model": card_model,
            "duration_ms": elapsed_ms,
        }
        return card, snapshot
