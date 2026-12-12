"""Pipeline execution, CSV upload, presets, Vercel Cron, and SSE streaming routes."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from backend.app.agents.orchestrator import SachetOrchestrator, format_sse_event
from backend.app.api.schemas import PresetRunRequest, ShiftBatchRequest
from backend.app.config import get_settings
from backend.app.db.database import SessionLocal, get_db
from backend.app.db.models import OperatorCard, PipelineRun
from backend.app.services.batch_runner import (
    PRESET_SCENARIOS,
    load_preset_bytes,
    run_shift_end_batch,
)


router = APIRouter(tags=["pipeline"])


def _serialize_run(run: PipelineRun) -> dict[str, Any]:
    return {
        "id": run.id,
        "vehicle_code": run.vehicle_code,
        "domain": run.domain,
        "trigger_type": run.trigger_type,
        "source_filename": run.source_filename,
        "status": run.status,
        "current_stage": run.current_stage,
        "total_rows": run.total_rows,
        "clean_rows": run.clean_rows,
        "quarantined_rows": run.quarantined_rows,
        "noise_filtered_pct": run.noise_filtered_pct,
        "degraded_flags_json": run.degraded_flags_json,
        "stage_timings_json": run.stage_timings_json,
        "stage_snapshots_json": run.stage_snapshots_json,
        "error_message": run.error_message,
        "started_at": run.started_at.isoformat(),
        "completed_at": run.completed_at.isoformat() if run.completed_at else None,
        "duration_ms": run.duration_ms,
    }


def _serialize_card(card: OperatorCard) -> dict[str, Any]:
    return {
        "id": card.id,
        "run_id": card.run_id,
        "vehicle_id": card.vehicle_id,
        "vehicle_code": card.vehicle_code,
        "domain": card.domain,
        "risk_level": card.risk_level,
        "recommended_action": card.recommended_action,
        "risk_summary": card.risk_summary,
        "anomalies_json": card.anomalies_json,
        "drift_evidence_json": card.drift_evidence_json,
        "physics_proof_json": card.physics_proof_json,
        "gps_fallback_active": card.gps_fallback_active,
        "gps_backup_json": card.gps_backup_json,
        "safety_margin_pct": card.safety_margin_pct,
        "confidence_score": card.confidence_score,
        "sensor_health_status": card.sensor_health_status,
        "requires_mandatory_inspection": card.requires_mandatory_inspection,
        "alert_banners_json": card.alert_banners_json,
        "gate_status": card.gate_status,
        "created_at": card.created_at.isoformat(),
        "updated_at": card.updated_at.isoformat(),
    }


@router.get("/presets")
def list_presets() -> list[dict[str, Any]]:
    """Return available pre-generated 10,000+ row demonstration scenarios."""
    return list(PRESET_SCENARIOS.values())


@router.post("/pipeline/upload")
async def upload_csv_pipeline(
    file: UploadFile = File(...),
    vehicle_code: str = Form(default="UNKNOWN-UNIT"),
    domain: str = Form(default="aviation"),
    simulate_sensor_dropout: bool = Form(default=False),
    simulate_api_timeout: bool = Form(default=False),
    stream: bool = Form(default=False),
    db: Session = Depends(get_db),
):
    """Ingest a telemetry CSV upload and execute the 4-stage pipeline up to the Human Gate."""
    settings = get_settings()
    raw_bytes = await file.read()
    if len(raw_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=413,
            detail="CSV exceeds 4.5 MB serverless upload limit; split batch or use smaller window.",
        )

    orchestrator = SachetOrchestrator()
    filename = file.filename or "uploaded_telemetry.csv"

    if stream:
        def _event_gen():
            with SessionLocal() as stream_db:
                for evt in orchestrator.execute_pipeline_events(
                    db=stream_db,
                    raw_bytes=raw_bytes,
                    source_filename=filename,
                    trigger_type="upload",
                    fallback_vehicle_code=vehicle_code,
                    fallback_domain=domain,
                    simulate_sensor_dropout=simulate_sensor_dropout,
                    simulate_api_timeout=simulate_api_timeout,
                ):
                    yield format_sse_event(evt)

        return StreamingResponse(_event_gen(), media_type="text/event-stream")

    run, card = orchestrator.execute_pipeline(
        db=db,
        raw_bytes=raw_bytes,
        source_filename=filename,
        trigger_type="upload",
        fallback_vehicle_code=vehicle_code,
        fallback_domain=domain,
        simulate_sensor_dropout=simulate_sensor_dropout,
        simulate_api_timeout=simulate_api_timeout,
    )
    return {"run": _serialize_run(run), "card": _serialize_card(card) if card else None}


@router.post("/pipeline/run-preset/{scenario_id}")
def run_preset_pipeline(
    scenario_id: str,
    body: PresetRunRequest | None = None,
    db: Session = Depends(get_db),
):
    """Execute the 4-stage pipeline on one of the pre-generated 10,000+ row datasets."""
    req = body or PresetRunRequest()
    try:
        raw_bytes, spec = load_preset_bytes(scenario_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    orchestrator = SachetOrchestrator()

    if req.stream:
        def _event_gen():
            with SessionLocal() as stream_db:
                for evt in orchestrator.execute_pipeline_events(
                    db=stream_db,
                    raw_bytes=raw_bytes,
                    source_filename=spec["filename"],
                    trigger_type="preset",
                    fallback_vehicle_code=spec["vehicle_code"],
                    fallback_domain=spec["domain"],
                    simulate_sensor_dropout=req.simulate_sensor_dropout,
                    simulate_api_timeout=req.simulate_api_timeout,
                ):
                    yield format_sse_event(evt)

        return StreamingResponse(_event_gen(), media_type="text/event-stream")

    run, card = orchestrator.execute_pipeline(
        db=db,
        raw_bytes=raw_bytes,
        source_filename=spec["filename"],
        trigger_type="preset",
        fallback_vehicle_code=spec["vehicle_code"],
        fallback_domain=spec["domain"],
        simulate_sensor_dropout=req.simulate_sensor_dropout,
        simulate_api_timeout=req.simulate_api_timeout,
    )
    return {"run": _serialize_run(run), "card": _serialize_card(card) if card else None}


@router.post("/pipeline/shift-batch")
def trigger_shift_batch(
    body: ShiftBatchRequest | None = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Manually execute the shift-end batch check across intake/ or core dispatch fleet."""
    req = body or ShiftBatchRequest()
    results = run_shift_end_batch(
        db=db,
        trigger_type="shift_batch",
        simulate_api_timeout=req.simulate_api_timeout,
    )
    return {"trigger": "shift_batch", "processed": len(results), "runs": results}


@router.get("/cron/shift-batch")
def vercel_cron_shift_batch(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Vercel Cron Job endpoint for scheduled end-of-shift fleet checks."""
    settings = get_settings()
    expected = f"Bearer {settings.cron_secret}"
    if settings.cron_secret and authorization != expected:
        raise HTTPException(status_code=401, detail="Invalid CRON_SECRET authorization.")

    results = run_shift_end_batch(db=db, trigger_type="vercel_cron")
    return {"trigger": "vercel_cron", "processed": len(results), "runs": results}


@router.get("/pipeline/runs")
def list_pipeline_runs(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    """List recent 4-stage pipeline runs ordered newest first."""
    rows = (
        db.query(PipelineRun)
        .order_by(PipelineRun.started_at.desc())
        .limit(limit)
        .all()
    )
    return [_serialize_run(r) for r in rows]


@router.get("/pipeline/runs/{run_id}")
def get_pipeline_run(run_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Return a single pipeline run with full stage snapshots and linked card_id."""
    run = db.query(PipelineRun).filter(PipelineRun.id == run_id).first()
    if not run:
        raise HTTPException(status_code=404, detail="Pipeline run not found.")
    card = db.query(OperatorCard).filter(OperatorCard.run_id == run_id).first()
    return {
        "run": _serialize_run(run),
        "card": _serialize_card(card) if card else None,
    }
