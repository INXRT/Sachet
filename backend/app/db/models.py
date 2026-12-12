"""SQLAlchemy ORM models for Project Sachet."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.db.database import Base


def utcnow() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    """Generate a compact string UUID."""
    return str(uuid.uuid4())


class Vehicle(Base):
    """Master vehicle registry keyed by tail number or locomotive unit ID."""

    __tablename__ = "vehicles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    vehicle_code: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    domain: Mapped[str] = mapped_column(String(24), index=True)  # aviation | railway
    model_type: Mapped[str] = mapped_column(String(96))
    route_corridor: Mapped[str] = mapped_column(String(128))
    sensor_health: Mapped[str] = mapped_column(String(24), default="NOMINAL")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    baselines: Mapped[list["SensorBaseline"]] = relationship(
        back_populates="vehicle", cascade="all, delete-orphan"
    )
    telemetry_windows: Mapped[list["TelemetryWindow"]] = relationship(
        back_populates="vehicle", cascade="all, delete-orphan"
    )
    tickets: Mapped[list["MaintenanceTicket"]] = relationship(
        back_populates="vehicle", cascade="all, delete-orphan"
    )
    operator_cards: Mapped[list["OperatorCard"]] = relationship(
        back_populates="vehicle", cascade="all, delete-orphan"
    )


class SensorBaseline(Base):
    """Calibrated 7-30 day vehicle baseline & multi-day drift slope per sensor metric."""

    __tablename__ = "sensor_baselines"
    __table_args__ = (
        UniqueConstraint("vehicle_id", "metric_name", name="uq_vehicle_metric"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    vehicle_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("vehicles.id", ondelete="CASCADE"), index=True
    )
    metric_name: Mapped[str] = mapped_column(String(64))
    unit: Mapped[str] = mapped_column(String(24))
    baseline_mean: Mapped[float] = mapped_column(Float)
    baseline_std: Mapped[float] = mapped_column(Float, default=1.0)
    redline_limit: Mapped[float] = mapped_column(Float)
    drift_slope_per_day: Mapped[float] = mapped_column(Float, default=0.0)
    window_days: Mapped[int] = mapped_column(Integer, default=30)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    vehicle: Mapped["Vehicle"] = relationship(back_populates="baselines")


class TelemetryWindow(Base):
    """Rolling 30-day operational telemetry history per vehicle."""

    __tablename__ = "telemetry_windows"
    __table_args__ = (
        Index("ix_telemetry_vehicle_recorded", "vehicle_id", "recorded_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    vehicle_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("vehicles.id", ondelete="CASCADE")
    )
    run_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    source_file: Mapped[str] = mapped_column(String(180))
    anomaly_count: Mapped[int] = mapped_column(Integer, default=0)
    noise_reduction_pct: Mapped[float] = mapped_column(Float, default=99.0)
    confidence_score: Mapped[float] = mapped_column(Float, default=0.95)
    summary_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)

    vehicle: Mapped["Vehicle"] = relationship(back_populates="telemetry_windows")


class MaintenanceTicket(Base):
    """Open, resolved, or serviced-quirk maintenance notes & technician sign-offs."""

    __tablename__ = "maintenance_tickets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    vehicle_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("vehicles.id", ondelete="CASCADE"), index=True
    )
    ticket_code: Mapped[str] = mapped_column(String(48), index=True)
    component: Mapped[str] = mapped_column(String(96))
    status: Mapped[str] = mapped_column(
        String(24), default="open"
    )  # open | resolved | serviced_quirk
    severity: Mapped[str] = mapped_column(String(16), default="MEDIUM")
    crew_note: Mapped[str] = mapped_column(Text)
    technician_id: Mapped[str] = mapped_column(String(64), default="TECH-UNASSIGNED")
    signed_off_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    vehicle: Mapped["Vehicle"] = relationship(back_populates="tickets")


class PipelineRun(Base):
    """Persisted state of a 4-stage pipeline execution (serverless-safe)."""

    __tablename__ = "pipeline_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    vehicle_code: Mapped[str] = mapped_column(String(64), index=True)
    domain: Mapped[str] = mapped_column(String(24), default="aviation")
    trigger_type: Mapped[str] = mapped_column(String(32), default="upload")
    source_filename: Mapped[str] = mapped_column(String(180))
    status: Mapped[str] = mapped_column(
        String(32), default="RUNNING", index=True
    )  # RUNNING | AWAITING_HUMAN_GATE | COMPLETED | FAILED
    current_stage: Mapped[str] = mapped_column(String(48), default="NOISE_COMPACTOR")
    total_rows: Mapped[int] = mapped_column(Integer, default=0)
    clean_rows: Mapped[int] = mapped_column(Integer, default=0)
    quarantined_rows: Mapped[int] = mapped_column(Integer, default=0)
    noise_filtered_pct: Mapped[float] = mapped_column(Float, default=0.0)
    degraded_flags_json: Mapped[list[str]] = mapped_column(JSON, default=list)
    stage_timings_json: Mapped[dict[str, int]] = mapped_column(JSON, default=dict)
    stage_snapshots_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    duration_ms: Mapped[int] = mapped_column(Integer, default=0)

    operator_card: Mapped["OperatorCard | None"] = relationship(
        back_populates="run", uselist=False, cascade="all, delete-orphan"
    )


class OperatorCard(Base):
    """2-Minute Operator Card paused strictly before irreversible operational actions."""

    __tablename__ = "operator_cards"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    run_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("pipeline_runs.id", ondelete="CASCADE"), unique=True
    )
    vehicle_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("vehicles.id", ondelete="CASCADE"), index=True
    )
    vehicle_code: Mapped[str] = mapped_column(String(64), index=True)
    domain: Mapped[str] = mapped_column(String(24))
    risk_level: Mapped[str] = mapped_column(String(24), index=True)
    recommended_action: Mapped[str] = mapped_column(String(48))
    risk_summary: Mapped[str] = mapped_column(Text)
    anomalies_json: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    drift_evidence_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    physics_proof_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    gps_fallback_active: Mapped[bool] = mapped_column(Boolean, default=False)
    gps_backup_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    safety_margin_pct: Mapped[float] = mapped_column(Float, default=15.0)
    confidence_score: Mapped[float] = mapped_column(Float, default=0.95)
    sensor_health_status: Mapped[str] = mapped_column(String(32), default="NOMINAL")
    requires_mandatory_inspection: Mapped[bool] = mapped_column(Boolean, default=False)
    alert_banners_json: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    gate_status: Mapped[str] = mapped_column(
        String(32), default="PENDING_SIGNOFF", index=True
    )  # PENDING_SIGNOFF | HOLD_APPROVED | OVERRIDDEN
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    run: Mapped["PipelineRun"] = relationship(back_populates="operator_card")
    vehicle: Mapped["Vehicle"] = relationship(back_populates="operator_cards")
    audit_logs: Mapped[list["AuditLog"]] = relationship(
        back_populates="card", cascade="all, delete-orphan"
    )


class AuditLog(Base):
    """Immutable audit trail for Human Gate sign-offs and downstream gated actions."""

    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    card_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("operator_cards.id", ondelete="CASCADE"), index=True
    )
    run_id: Mapped[str] = mapped_column(String(36), index=True)
    vehicle_code: Mapped[str] = mapped_column(String(64), index=True)
    decision: Mapped[str] = mapped_column(String(48))  # APPROVE_HOLD | OVERRIDE_WITH_JUSTIFICATION
    user_id: Mapped[str] = mapped_column(String(96))
    rationale: Mapped[str] = mapped_column(Text)
    downstream_action_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    card: Mapped["OperatorCard"] = relationship(back_populates="audit_logs")


class ApiCache(Base):
    """Cached Weather and Crew Log API payloads for 3x backoff timeout resilience."""

    __tablename__ = "api_cache"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    cache_key: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    provider: Mapped[str] = mapped_column(String(32))  # weather | crew_logs
    vehicle_code: Mapped[str] = mapped_column(String(64), index=True)
    payload_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
