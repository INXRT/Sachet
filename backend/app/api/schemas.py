"""Pydantic API request and response schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


class PresetRunRequest(BaseModel):
    """Options for running a preset 10,000+ row scenario."""

    simulate_sensor_dropout: bool = False
    simulate_api_timeout: bool = False
    stream: bool = False


class ShiftBatchRequest(BaseModel):
    """Options for triggering shift-end batch execution."""

    simulate_api_timeout: bool = False


class SignoffRequest(BaseModel):
    """Mandatory Human Safety Gate sign-off payload."""

    decision: Literal["APPROVE_HOLD", "OVERRIDE_WITH_JUSTIFICATION"]
    user_id: str = Field(min_length=2, max_length=96)
    rationale: str = Field(min_length=8, max_length=2000)


class OperatorCardResponse(BaseModel):
    """Serialized 2-Minute Operator Card."""

    id: str
    run_id: str
    vehicle_id: str
    vehicle_code: str
    domain: str
    risk_level: str
    recommended_action: str
    risk_summary: str
    anomalies_json: list[dict[str, Any]]
    drift_evidence_json: dict[str, Any]
    physics_proof_json: dict[str, Any]
    gps_fallback_active: bool
    gps_backup_json: dict[str, Any]
    safety_margin_pct: float
    confidence_score: float
    sensor_health_status: str
    requires_mandatory_inspection: bool
    alert_banners_json: list[dict[str, Any]]
    gate_status: str
    created_at: datetime
    updated_at: datetime


class PipelineRunResponse(BaseModel):
    """Serialized 4-stage pipeline execution state."""

    id: str
    vehicle_code: str
    domain: str
    trigger_type: str
    source_filename: str
    status: str
    current_stage: str
    total_rows: int
    clean_rows: int
    quarantined_rows: int
    noise_filtered_pct: float
    degraded_flags_json: list[str]
    stage_timings_json: dict[str, int]
    stage_snapshots_json: dict[str, Any]
    error_message: str | None
    started_at: datetime
    completed_at: datetime | None
    duration_ms: int
