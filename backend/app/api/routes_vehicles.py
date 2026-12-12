"""30-day rolling vehicle-indexed Episodic Memory endpoints."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.app.db.database import get_db
from backend.app.db.models import (
    ApiCache,
    MaintenanceTicket,
    SensorBaseline,
    TelemetryWindow,
    Vehicle,
)


router = APIRouter(tags=["vehicles"])


@router.get("/vehicles")
def list_vehicles(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    """List tracked aircraft tails and railway locomotives with open ticket counts."""
    vehicles = db.query(Vehicle).order_by(Vehicle.domain.asc(), Vehicle.vehicle_code.asc()).all()
    results: list[dict[str, Any]] = []
    for v in vehicles:
        open_count = (
            db.query(MaintenanceTicket)
            .filter(
                MaintenanceTicket.vehicle_id == v.id,
                MaintenanceTicket.status == "open",
            )
            .count()
        )
        baselines = (
            db.query(SensorBaseline)
            .filter(SensorBaseline.vehicle_id == v.id)
            .all()
        )
        results.append(
            {
                "id": v.id,
                "vehicle_code": v.vehicle_code,
                "domain": v.domain,
                "model_type": v.model_type,
                "route_corridor": v.route_corridor,
                "sensor_health": v.sensor_health,
                "open_tickets_count": open_count,
                "baselines": [
                    {
                        "metric_name": b.metric_name,
                        "unit": b.unit,
                        "baseline_mean": b.baseline_mean,
                        "redline_limit": b.redline_limit,
                        "drift_slope_per_day": b.drift_slope_per_day,
                    }
                    for b in baselines
                ],
            }
        )
    return results


@router.get("/vehicles/{vehicle_code}/memory")
def get_vehicle_memory(vehicle_code: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Return full 30-day rolling Episodic Memory dossier for a tail or locomotive unit."""
    vehicle = db.query(Vehicle).filter(Vehicle.vehicle_code == vehicle_code).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail=f"Vehicle {vehicle_code} not found.")

    baselines = (
        db.query(SensorBaseline)
        .filter(SensorBaseline.vehicle_id == vehicle.id)
        .all()
    )
    windows = (
        db.query(TelemetryWindow)
        .filter(TelemetryWindow.vehicle_id == vehicle.id)
        .order_by(TelemetryWindow.recorded_at.asc())
        .all()
    )
    tickets = (
        db.query(MaintenanceTicket)
        .filter(MaintenanceTicket.vehicle_id == vehicle.id)
        .order_by(MaintenanceTicket.created_at.desc())
        .all()
    )
    caches = (
        db.query(ApiCache)
        .filter(ApiCache.vehicle_code == vehicle.vehicle_code)
        .all()
    )

    return {
        "vehicle": {
            "id": vehicle.id,
            "vehicle_code": vehicle.vehicle_code,
            "domain": vehicle.domain,
            "model_type": vehicle.model_type,
            "route_corridor": vehicle.route_corridor,
            "sensor_health": vehicle.sensor_health,
        },
        "baselines": [
            {
                "metric_name": b.metric_name,
                "unit": b.unit,
                "baseline_mean": b.baseline_mean,
                "baseline_std": b.baseline_std,
                "redline_limit": b.redline_limit,
                "drift_slope_per_day": b.drift_slope_per_day,
                "window_days": b.window_days,
                "updated_at": b.updated_at.isoformat(),
            }
            for b in baselines
        ],
        "telemetry_windows": [
            {
                "id": w.id,
                "run_id": w.run_id,
                "recorded_at": w.recorded_at.isoformat(),
                "source_file": w.source_file,
                "anomaly_count": w.anomaly_count,
                "noise_reduction_pct": w.noise_reduction_pct,
                "confidence_score": w.confidence_score,
                "summary_json": w.summary_json,
            }
            for w in windows
        ],
        "maintenance_tickets": [
            {
                "id": t.id,
                "ticket_code": t.ticket_code,
                "component": t.component,
                "status": t.status,
                "severity": t.severity,
                "crew_note": t.crew_note,
                "technician_id": t.technician_id,
                "signed_off_at": t.signed_off_at.isoformat() if t.signed_off_at else None,
                "created_at": t.created_at.isoformat(),
            }
            for t in tickets
        ],
        "cached_apis": [
            {
                "provider": c.provider,
                "payload_json": c.payload_json,
                "fetched_at": c.fetched_at.isoformat(),
            }
            for c in caches
        ],
    }
