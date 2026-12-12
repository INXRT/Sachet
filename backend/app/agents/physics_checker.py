"""Stage 3 Sub-Agent: Physics Checker (Tool Call Pattern — Zero LLM Math)."""

from __future__ import annotations

import time
from typing import Any

from backend.app.agents.episodic_memory import EpisodicContext
from backend.app.config import get_settings
from backend.app.sandbox.base import SandboxExecutionResult
from backend.app.sandbox.factory import execute_physics_with_fallback
from backend.app.services.csv_parser import ParsedTelemetry


class PhysicsCheckerAgent:
    """Stage 3 (Tool Call): executes exact physics equations inside an isolated Python sandbox."""

    stage_name = "PHYSICS_CHECKER"

    def __init__(self) -> None:
        self.settings = get_settings()

    def _build_payload(
        self, parsed: ParsedTelemetry, episodic: EpisodicContext
    ) -> dict[str, Any]:
        # Failure Mode #1: Widen safety margin from 15% -> 35% when primary sensors drop offline
        safety_margin = (
            self.settings.degraded_safety_margin_pct
            if parsed.gps_fallback_active
            else self.settings.nominal_safety_margin_pct
        )

        baselines = episodic.baselines
        stats = parsed.metric_stats
        series = parsed.metric_series
        gps = parsed.gps_backup_summary

        # Tighten projection horizon when multi-day upward drift is confirmed in 30d memory
        horizon_days = 2.0 if episodic.drift_tightened else 1.0

        if parsed.domain == "aviation":
            egt_base = baselines.get("egt_c", {})
            hyd_base = baselines.get("hydraulic_psi", {})
            vib_base = baselines.get("bearing_vib_g", {})
            return {
                "domain": "aviation",
                "safety_margin_pct": safety_margin,
                "sensor_degraded": parsed.gps_fallback_active,
                "horizon_days": horizon_days,
                "egt_series_c": series.get("egt_c", []),
                "baseline_egt_c": egt_base.get("baseline_mean", 785.0),
                "egt_redline_c": egt_base.get("redline_limit", 950.0),
                "egt_drift_rate_c_per_day": egt_base.get("drift_slope_per_day", 0.0),
                "gps_altitude_m": gps.get("gps_altitude_min_m"),
                "hydraulic_series_psi": series.get("hydraulic_psi", []),
                "hydraulic_nominal_psi": hyd_base.get("baseline_mean", 3000.0),
                "hydraulic_min_actuation_psi": hyd_base.get("redline_limit", 1850.0),
                "vib_series_g": series.get("bearing_vib_g", []),
                "bearing_temp_c": stats.get("bearing_temp_c", {}).get("max"),
                "iso_alarm_rms_g": vib_base.get("redline_limit", 4.5),
            }

        vib_base = baselines.get("bearing_vib_g", {})
        btemp_base = baselines.get("bearing_temp_c", {})
        weather = episodic.weather_context

        speed_max = stats.get("speed_kmh", {}).get("max")
        gps_speed_max = gps.get("gps_speed_peak_kmh") or None
        if parsed.gps_fallback_active:
            speed_max = None  # Force deterministic fallback to GPS speed reading

        return {
            "domain": "railway",
            "safety_margin_pct": safety_margin,
            "sensor_degraded": parsed.gps_fallback_active,
            "vib_series_g": series.get("bearing_vib_g", []),
            "bearing_temp_c": stats.get("bearing_temp_c", {}).get("max"),
            "iso_alarm_rms_g": vib_base.get("redline_limit", 4.5),
            "max_bearing_temp_c": btemp_base.get("redline_limit", 110.0),
            "speed_kmh": speed_max,
            "gps_speed_kmh": gps_speed_max,
            "brake_disc_temp_c": stats.get("brake_disc_temp_c", {}).get("max", 210.0),
            "track_grade_pct": stats.get("track_grade_pct", {}).get("min", -0.5),
            "weather_adhesion_factor": float(weather.get("adhesion_factor", 1.0)),
            "wear_factor": 0.14 if episodic.drift_tightened else 0.06,
            "signal_block_dist_m": 1100.0,
        }

    def run(
        self, parsed: ParsedTelemetry, episodic: EpisodicContext
    ) -> tuple[SandboxExecutionResult, dict[str, Any], str | None]:
        started = time.perf_counter()
        payload = self._build_payload(parsed, episodic)
        result, fallback_flag = execute_physics_with_fallback(payload)
        elapsed_ms = int((time.perf_counter() - started) * 1000)

        snapshot = {
            "stage": self.stage_name,
            "pattern": "Tool Call (Deterministic Python Sandbox)",
            "sandbox_backend": result.backend,
            "passed": result.passed,
            "safety_margin_pct": result.safety_margin_pct,
            "breached_checks": result.breached_checks,
            "checks": result.checks,
            "sandbox_execution_ms": result.execution_ms,
            "fallback_flag": fallback_flag,
            "duration_ms": elapsed_ms,
        }
        return result, snapshot, fallback_flag
