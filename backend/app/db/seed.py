"""Idempotent 30-day rolling memory and API fallback cache seeder."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.db.models import (
    ApiCache,
    MaintenanceTicket,
    SensorBaseline,
    TelemetryWindow,
    Vehicle,
)


def ensure_seeded(db: Session) -> None:
    """Seed fleet vehicles, 30-day rolling baselines, tickets, and API caches if empty."""
    if db.query(Vehicle).count() > 0:
        return

    now = datetime.now(timezone.utc)

    vehicles_spec = [
        {
            "vehicle_code": "VT-AX9",
            "domain": "aviation",
            "model_type": "Airbus A320neo (LEAP-1A)",
            "route_corridor": "DEL-BOM-BLR",
            "sensor_health": "NOMINAL",
            "baselines": [
                {
                    "metric_name": "egt_c",
                    "unit": "°C",
                    "baseline_mean": 782.0,
                    "baseline_std": 9.5,
                    "redline_limit": 950.0,
                    "drift_slope_per_day": 1.85,
                },
                {
                    "metric_name": "hydraulic_psi",
                    "unit": "PSI",
                    "baseline_mean": 2985.0,
                    "baseline_std": 18.0,
                    "redline_limit": 1850.0,
                    "drift_slope_per_day": -6.2,
                },
                {
                    "metric_name": "bearing_vib_g",
                    "unit": "g",
                    "baseline_mean": 1.15,
                    "baseline_std": 0.14,
                    "redline_limit": 4.5,
                    "drift_slope_per_day": 0.02,
                },
            ],
            "tickets": [
                {
                    "ticket_code": "TKT-AX9-104",
                    "component": "Eng-2 EGT Harness & Green Hydraulic Loop",
                    "status": "open",
                    "severity": "MEDIUM",
                    "crew_note": "Pilot noted +18C climb EGT bias over last 5 sectors; borescope pending next overnight check.",
                    "technician_id": "AME-A.KULKARNI",
                    "signed_off_at": None,
                },
                {
                    "ticket_code": "TKT-AX9-089",
                    "component": "APU Bleed Valve",
                    "status": "resolved",
                    "severity": "LOW",
                    "crew_note": "Replaced pneumatic seal and ops-checked normal.",
                    "technician_id": "AME-S.NAIR",
                    "signed_off_at": now - timedelta(days=14),
                },
            ],
            "weather_cache": {
                "corridor": "DEL-BOM-BLR",
                "ambient_temp_c": 34.0,
                "crosswind_kts": 16.0,
                "precipitation": "clear",
                "adhesion_factor": 1.0,
                "source": "cached_regional_metar",
            },
            "crew_cache": {
                "vehicle_code": "VT-AX9",
                "recent_notes": [
                    "EGT margin trending tight during high-OAT climb out of DEL.",
                    "Minor hydraulic reservoir top-up (-0.4L) logged 4 days ago.",
                ],
                "source": "cached_crew_logbook",
            },
            "history_fn": lambda d: {
                "egt_peak_c": round(782.0 + (28 - d) * 1.85, 2),
                "hydraulic_min_psi": round(2985.0 - (28 - d) * 6.2, 1),
                "bearing_rms_g": round(1.15 + (28 - d) * 0.015, 3),
            },
        },
        {
            "vehicle_code": "VT-K42",
            "domain": "aviation",
            "model_type": "Boeing 737 MAX 8",
            "route_corridor": "HYD-MAA-COK",
            "sensor_health": "DEGRADED",
            "baselines": [
                {
                    "metric_name": "egt_c",
                    "unit": "°C",
                    "baseline_mean": 790.0,
                    "baseline_std": 11.0,
                    "redline_limit": 945.0,
                    "drift_slope_per_day": 0.95,
                },
                {
                    "metric_name": "hydraulic_psi",
                    "unit": "PSI",
                    "baseline_mean": 2990.0,
                    "baseline_std": 20.0,
                    "redline_limit": 1850.0,
                    "drift_slope_per_day": -3.1,
                },
                {
                    "metric_name": "bearing_vib_g",
                    "unit": "g",
                    "baseline_mean": 1.28,
                    "baseline_std": 0.16,
                    "redline_limit": 4.5,
                    "drift_slope_per_day": 0.01,
                },
            ],
            "tickets": [
                {
                    "ticket_code": "TKT-K42-211",
                    "component": "Air-Data / EGT Probe Channel-B",
                    "status": "open",
                    "severity": "HIGH",
                    "crew_note": "Intermittent ARINC-429 bus dropouts during coastal descent; inspect connector moisture seal.",
                    "technician_id": "AME-V.MENON",
                    "signed_off_at": None,
                },
            ],
            "weather_cache": {
                "corridor": "HYD-MAA-COK",
                "ambient_temp_c": 31.5,
                "crosswind_kts": 22.0,
                "precipitation": "moderate_monsoon_squall",
                "adhesion_factor": 0.85,
                "source": "cached_regional_metar",
            },
            "crew_cache": {
                "vehicle_code": "VT-K42",
                "recent_notes": [
                    "Primary EGT probe flickered 2x in rain descent; GPS groundspeed cross-check used.",
                ],
                "source": "cached_crew_logbook",
            },
            "history_fn": lambda d: {
                "egt_peak_c": round(790.0 + (28 - d) * 0.95, 2),
                "hydraulic_min_psi": round(2990.0 - (28 - d) * 3.1, 1),
                "bearing_rms_g": round(1.28 + (28 - d) * 0.01, 3),
            },
        },
        {
            "vehicle_code": "LOCO-WAP7-30412",
            "domain": "railway",
            "model_type": "WAP-7 6000HP Electric Loco",
            "route_corridor": "Igatpuri-Kasara Ghat (-1.8% Grade)",
            "sensor_health": "NOMINAL",
            "baselines": [
                {
                    "metric_name": "bearing_vib_g",
                    "unit": "g",
                    "baseline_mean": 1.35,
                    "baseline_std": 0.22,
                    "redline_limit": 4.5,
                    "drift_slope_per_day": 0.085,
                },
                {
                    "metric_name": "bearing_temp_c",
                    "unit": "°C",
                    "baseline_mean": 54.0,
                    "baseline_std": 3.5,
                    "redline_limit": 110.0,
                    "drift_slope_per_day": 1.15,
                },
                {
                    "metric_name": "brake_disc_temp_c",
                    "unit": "°C",
                    "baseline_mean": 195.0,
                    "baseline_std": 18.0,
                    "redline_limit": 420.0,
                    "drift_slope_per_day": 5.4,
                },
            ],
            "tickets": [
                {
                    "ticket_code": "TKT-WAP7-882",
                    "component": "Bogie-2 Axle-3 Roller Bearing & Brake Rigging",
                    "status": "open",
                    "severity": "HIGH",
                    "crew_note": "High-frequency whine noted descending Kasara Ghat; ultrasonic bearing check scheduled.",
                    "technician_id": "SSE-P.DESHMUKH",
                    "signed_off_at": None,
                },
            ],
            "weather_cache": {
                "corridor": "Igatpuri-Kasara Ghat (-1.8% Grade)",
                "ambient_temp_c": 27.0,
                "crosswind_kts": 19.0,
                "precipitation": "heavy_rain_wet_rail",
                "adhesion_factor": 0.62,  # Wet rail lowers braking friction mu
                "source": "cached_imd_rail_weather",
            },
            "crew_cache": {
                "vehicle_code": "LOCO-WAP7-30412",
                "recent_notes": [
                    "Wet rail sanding active on downhill ghat blocks; brake disc temps climbing.",
                ],
                "source": "cached_crew_logbook",
            },
            "history_fn": lambda d: {
                "bearing_rms_g": round(1.35 + (28 - d) * 0.085, 3),
                "bearing_temp_c": round(54.0 + (28 - d) * 1.15, 1),
                "brake_disc_temp_c": round(195.0 + (28 - d) * 5.4, 1),
            },
        },
        {
            "vehicle_code": "LOCO-WAG9-41088",
            "domain": "railway",
            "model_type": "WAG-9H Freight Locomotive",
            "route_corridor": "Nagpur-Itarsi Freight Corridor",
            "sensor_health": "NOMINAL",
            "baselines": [
                {
                    "metric_name": "bearing_vib_g",
                    "unit": "g",
                    "baseline_mean": 1.25,
                    "baseline_std": 0.19,
                    "redline_limit": 4.5,
                    "drift_slope_per_day": 0.005,
                },
                {
                    "metric_name": "bearing_temp_c",
                    "unit": "°C",
                    "baseline_mean": 52.0,
                    "baseline_std": 2.8,
                    "redline_limit": 110.0,
                    "drift_slope_per_day": 0.05,
                },
                {
                    "metric_name": "brake_disc_temp_c",
                    "unit": "°C",
                    "baseline_mean": 175.0,
                    "baseline_std": 14.0,
                    "redline_limit": 420.0,
                    "drift_slope_per_day": 0.2,
                },
            ],
            "tickets": [
                {
                    "ticket_code": "TKT-WAG9-519",
                    "component": "Axle-2 Vibration Transducer",
                    "status": "serviced_quirk",
                    "severity": "LOW",
                    "crew_note": "Transducer bracket replaced 2 days ago; brief 2.4g seating harmonic expected for 500km post-service—physically inspected OK.",
                    "technician_id": "SSE-R.SHARMA",
                    "signed_off_at": now - timedelta(days=2),
                },
            ],
            "weather_cache": {
                "corridor": "Nagpur-Itarsi Freight Corridor",
                "ambient_temp_c": 29.0,
                "crosswind_kts": 8.0,
                "precipitation": "clear_dry",
                "adhesion_factor": 1.0,
                "source": "cached_imd_rail_weather",
            },
            "crew_cache": {
                "vehicle_code": "LOCO-WAG9-41088",
                "recent_notes": [
                    "Post-calibration run following Axle-2 bracket torque sign-off.",
                ],
                "source": "cached_crew_logbook",
            },
            "history_fn": lambda d: {
                "bearing_rms_g": round(1.25 + (28 - d) * 0.005, 3),
                "bearing_temp_c": round(52.0 + (28 - d) * 0.05, 1),
                "brake_disc_temp_c": round(175.0 + (28 - d) * 0.2, 1),
            },
        },
    ]

    for spec in vehicles_spec:
        vehicle = Vehicle(
            vehicle_code=spec["vehicle_code"],
            domain=spec["domain"],
            model_type=spec["model_type"],
            route_corridor=spec["route_corridor"],
            sensor_health=spec["sensor_health"],
        )
        db.add(vehicle)
        db.flush()

        for b in spec["baselines"]:
            db.add(SensorBaseline(vehicle_id=vehicle.id, window_days=30, **b))

        for t in spec["tickets"]:
            db.add(MaintenanceTicket(vehicle_id=vehicle.id, **t))

        # Populate 8 historical checkpoints over the past 28 days (within 30-day rolling window)
        for day_offset in [28, 24, 20, 16, 12, 8, 4, 1]:
            db.add(
                TelemetryWindow(
                    vehicle_id=vehicle.id,
                    run_id=None,
                    recorded_at=now - timedelta(days=day_offset),
                    source_file=f"shift_archive_d-{day_offset:02d}.csv",
                    anomaly_count=1 if spec["vehicle_code"] in {"VT-AX9", "LOCO-WAP7-30412"} else 0,
                    noise_reduction_pct=99.1,
                    confidence_score=0.94,
                    summary_json=spec["history_fn"](day_offset),
                )
            )

        db.add(
            ApiCache(
                cache_key=f"weather:{spec['vehicle_code']}",
                provider="weather",
                vehicle_code=spec["vehicle_code"],
                payload_json=spec["weather_cache"],
                fetched_at=now - timedelta(minutes=25),
            )
        )
        db.add(
            ApiCache(
                cache_key=f"crew_logs:{spec['vehicle_code']}",
                provider="crew_logs",
                vehicle_code=spec["vehicle_code"],
                payload_json=spec["crew_cache"],
                fetched_at=now - timedelta(minutes=25),
            )
        )

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
