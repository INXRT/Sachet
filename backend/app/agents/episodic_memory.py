"""Stage 2 Sub-Agent: Episodic Memory (Evaluator-Optimizer Pattern)."""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.orm import Session

from backend.app.agents.llm_router import LLMRouter
from backend.app.config import get_settings
from backend.app.db.models import (
    MaintenanceTicket,
    SensorBaseline,
    TelemetryWindow,
    Vehicle,
)
from backend.app.services.csv_parser import ParsedTelemetry
from backend.app.services.external_apis import fetch_external_context


@dataclass
class EpisodicContext:
    """30-day rolling vehicle history, baselines, tickets, and external weather/crew context."""

    vehicle: Vehicle
    baselines: dict[str, dict[str, Any]]
    drift_alerts: list[dict[str, Any]]
    open_tickets: list[dict[str, Any]]
    serviced_quirk_matches: list[dict[str, Any]]
    matched_serviced_quirk: bool
    drift_tightened: bool
    history_timeline: list[dict[str, Any]]
    weather_context: dict[str, Any]
    crew_context: dict[str, Any]
    api_degraded: bool
    api_banners: list[dict[str, Any]] = field(default_factory=list)
    api_retry_trace: list[dict[str, Any]] = field(default_factory=list)
    drift_narrative: str = ""
    evaluator_model: str = ""


class EpisodicMemoryAgent:
    """Stage 2 (Evaluator-Optimizer): queries 7-30d vehicle history and contextualizes anomalies."""

    stage_name = "EPISODIC_MEMORY"

    def __init__(self, llm_router: LLMRouter) -> None:
        self.llm_router = llm_router
        self.settings = get_settings()

    def _ensure_vehicle(self, db: Session, parsed: ParsedTelemetry) -> Vehicle:
        vehicle = (
            db.query(Vehicle)
            .filter(Vehicle.vehicle_code == parsed.vehicle_code)
            .first()
        )
        if vehicle:
            return vehicle

        vehicle = Vehicle(
            vehicle_code=parsed.vehicle_code,
            domain=parsed.domain,
            model_type=(
                "Commercial Narrowbody"
                if parsed.domain == "aviation"
                else "Electric Freight/Passenger Loco"
            ),
            route_corridor="Unassigned Dispatch Sector",
            sensor_health="DEGRADED" if parsed.gps_fallback_active else "NOMINAL",
        )
        db.add(vehicle)
        db.flush()

        default_baselines = (
            [
                ("egt_c", "°C", 785.0, 10.0, 950.0, 0.0),
                ("hydraulic_psi", "PSI", 2985.0, 18.0, 1850.0, 0.0),
                ("bearing_vib_g", "g", 1.2, 0.15, 4.5, 0.0),
            ]
            if parsed.domain == "aviation"
            else [
                ("bearing_vib_g", "g", 1.3, 0.2, 4.5, 0.0),
                ("bearing_temp_c", "°C", 54.0, 3.0, 110.0, 0.0),
                ("brake_disc_temp_c", "°C", 190.0, 16.0, 420.0, 0.0),
            ]
        )
        for name, unit, mean, std, redline, slope in default_baselines:
            db.add(
                SensorBaseline(
                    vehicle_id=vehicle.id,
                    metric_name=name,
                    unit=unit,
                    baseline_mean=mean,
                    baseline_std=std,
                    redline_limit=redline,
                    drift_slope_per_day=slope,
                    window_days=self.settings.rolling_memory_days,
                )
            )
        db.flush()
        return vehicle

    def run(
        self,
        db: Session,
        parsed: ParsedTelemetry,
        simulate_api_timeout: bool = False,
        retry_base_seconds: float | None = None,
    ) -> tuple[EpisodicContext, dict[str, Any]]:
        started = time.perf_counter()
        vehicle = self._ensure_vehicle(db, parsed)

        cutoff = datetime.now(timezone.utc) - timedelta(days=self.settings.rolling_memory_days)
        # Enforce rolling 30-day memory retention
        db.query(TelemetryWindow).filter(
            TelemetryWindow.vehicle_id == vehicle.id,
            TelemetryWindow.recorded_at < cutoff,
        ).delete()

        baseline_rows = (
            db.query(SensorBaseline)
            .filter(SensorBaseline.vehicle_id == vehicle.id)
            .all()
        )
        baselines = {
            b.metric_name: {
                "unit": b.unit,
                "baseline_mean": b.baseline_mean,
                "baseline_std": b.baseline_std,
                "redline_limit": b.redline_limit,
                "drift_slope_per_day": b.drift_slope_per_day,
                "window_days": b.window_days,
            }
            for b in baseline_rows
        }

        drift_alerts: list[dict[str, Any]] = []
        for metric, b in baselines.items():
            slope = float(b["drift_slope_per_day"])
            is_degrading = (
                (metric == "egt_c" and slope >= 0.75)
                or (metric == "hydraulic_psi" and slope <= -2.5)
                or (metric == "bearing_vib_g" and slope >= 0.04)
                or (metric == "bearing_temp_c" and slope >= 0.6)
                or (metric == "brake_disc_temp_c" and slope >= 2.0)
            )
            if is_degrading:
                drift_alerts.append(
                    {
                        "metric": metric,
                        "unit": b["unit"],
                        "baseline_mean": b["baseline_mean"],
                        "slope_per_day": slope,
                        "window_days": b["window_days"],
                        "30d_projected_delta": round(slope * 30.0, 2),
                    }
                )

        tickets = (
            db.query(MaintenanceTicket)
            .filter(MaintenanceTicket.vehicle_id == vehicle.id)
            .order_by(MaintenanceTicket.created_at.desc())
            .all()
        )
        open_tickets = [
            {
                "ticket_code": t.ticket_code,
                "component": t.component,
                "severity": t.severity,
                "crew_note": t.crew_note,
                "technician_id": t.technician_id,
            }
            for t in tickets
            if t.status == "open"
        ]
        serviced_quirks = [
            {
                "ticket_code": t.ticket_code,
                "component": t.component,
                "crew_note": t.crew_note,
                "technician_id": t.technician_id,
                "signed_off_at": t.signed_off_at.isoformat() if t.signed_off_at else None,
            }
            for t in tickets
            if t.status == "serviced_quirk"
        ]

        # Detect false alarm mitigation when anomalies match a recently serviced sensor quirk & zero drift
        matched_serviced_quirk = bool(
            serviced_quirks
            and not drift_alerts
            and not open_tickets
            and parsed.compacted_event_rows > 0
            and not parsed.gps_fallback_active
        )
        drift_tightened = len(drift_alerts) > 0

        history_rows = (
            db.query(TelemetryWindow)
            .filter(
                TelemetryWindow.vehicle_id == vehicle.id,
                TelemetryWindow.recorded_at >= cutoff,
            )
            .order_by(TelemetryWindow.recorded_at.asc())
            .all()
        )
        history_timeline = [
            {
                "recorded_at": h.recorded_at.strftime("%b %d"),
                "anomaly_count": h.anomaly_count,
                **h.summary_json,
            }
            for h in history_rows
        ]

        weather_res = fetch_external_context(
            db=db,
            provider="weather",
            vehicle_code=vehicle.vehicle_code,
            force_timeout=simulate_api_timeout,
            retry_base_seconds=retry_base_seconds,
        )
        crew_res = fetch_external_context(
            db=db,
            provider="crew_logs",
            vehicle_code=vehicle.vehicle_code,
            force_timeout=simulate_api_timeout,
            retry_base_seconds=retry_base_seconds,
        )

        api_banners = [r.banner for r in (weather_res, crew_res) if r.banner]
        api_degraded = weather_res.degraded or crew_res.degraded
        api_retry_trace = [
            {
                "provider": r.provider,
                "attempts": r.attempts,
                "retry_delays_s": r.retry_delays_s,
                "degraded": r.degraded,
                "error_detail": r.error_detail,
            }
            for r in (weather_res, crew_res)
        ]

        drift_narrative, evaluator_model = self.llm_router.evaluate_drift_context(
            {
                "vehicle_code": vehicle.vehicle_code,
                "drift_alerts": drift_alerts,
                "open_tickets": open_tickets,
                "serviced_quirk_matches": serviced_quirks,
                "weather_context": weather_res.payload,
            }
        )

        ctx = EpisodicContext(
            vehicle=vehicle,
            baselines=baselines,
            drift_alerts=drift_alerts,
            open_tickets=open_tickets,
            serviced_quirk_matches=serviced_quirks,
            matched_serviced_quirk=matched_serviced_quirk,
            drift_tightened=drift_tightened,
            history_timeline=history_timeline,
            weather_context=weather_res.payload,
            crew_context=crew_res.payload,
            api_degraded=api_degraded,
            api_banners=api_banners,
            api_retry_trace=api_retry_trace,
            drift_narrative=drift_narrative,
            evaluator_model=evaluator_model,
        )

        elapsed_ms = int((time.perf_counter() - started) * 1000)
        snapshot = {
            "stage": self.stage_name,
            "pattern": "Evaluator-Optimizer",
            "vehicle_code": vehicle.vehicle_code,
            "rolling_window_days": self.settings.rolling_memory_days,
            "history_points": len(history_timeline),
            "drift_alerts": drift_alerts,
            "open_tickets": open_tickets,
            "serviced_quirk_matches": serviced_quirks,
            "matched_serviced_quirk": matched_serviced_quirk,
            "drift_tightened": drift_tightened,
            "api_degraded": api_degraded,
            "api_retry_trace": api_retry_trace,
            "drift_narrative": drift_narrative,
            "evaluator_model": evaluator_model,
            "duration_ms": elapsed_ms,
        }
        return ctx, snapshot
