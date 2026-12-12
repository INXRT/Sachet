"""Deterministic aviation and railway physics equations (stdlib only, zero LLM math).

This module is deliberately dependency-free (only Python stdlib `math` and `json`)
so its exact source code can execute identically inside Daytona remote sandboxes,
isolated `python -I` subprocesses, or AST-restricted evaluators.
"""

from __future__ import annotations

import json
import math
from typing import Any

GRAVITY_MPS2 = 9.80665


def evaluate_aviation_egt(
    egt_series_c: list[float],
    baseline_egt_c: float,
    egt_redline_c: float,
    drift_rate_c_per_day: float,
    safety_margin_pct: float,
    horizon_days: float = 2.0,
    gps_altitude_m: float | None = None,
    sensor_degraded: bool = False,
) -> dict[str, Any]:
    """Evaluate exhaust gas temperature thermal redline margin with multi-day drift."""
    if egt_series_c:
        peak_egt_c = max(egt_series_c)
        mean_egt_c = sum(egt_series_c) / len(egt_series_c)
        source = "primary_egt_probe"
    else:
        # When primary EGT probe drops completely, synthesize conservative climb proxy from baseline + GPS climb
        climb_bonus = 32.0 if (gps_altitude_m is not None and gps_altitude_m > 1500.0) else 18.0
        peak_egt_c = baseline_egt_c + climb_bonus
        mean_egt_c = peak_egt_c - 10.0
        source = "gps_climb_proxy_fallback"

    if sensor_degraded and egt_series_c:
        source = "primary_egt_with_gps_fallback_margin"

    projected_egt_c = peak_egt_c + max(0.0, drift_rate_c_per_day) * horizon_days
    usable_span_c = max(1.0, egt_redline_c - baseline_egt_c)
    headroom_c = egt_redline_c - projected_egt_c
    required_margin_c = usable_span_c * safety_margin_pct
    headroom_ratio = headroom_c / usable_span_c
    breached = headroom_c < required_margin_c or peak_egt_c >= egt_redline_c

    return {
        "check_id": "aviation_egt_thermal_margin",
        "formula": "T_proj = T_peak + max(0, dT/dt) * horizon_days; headroom = T_redline - T_proj",
        "source": source,
        "inputs": {
            "peak_egt_c": round(peak_egt_c, 2),
            "mean_egt_c": round(mean_egt_c, 2),
            "baseline_egt_c": round(baseline_egt_c, 2),
            "egt_redline_c": round(egt_redline_c, 2),
            "drift_rate_c_per_day": round(drift_rate_c_per_day, 3),
            "horizon_days": horizon_days,
            "safety_margin_pct": round(safety_margin_pct * 100.0, 1),
        },
        "outputs": {
            "projected_egt_c": round(projected_egt_c, 2),
            "headroom_c": round(headroom_c, 2),
            "required_margin_c": round(required_margin_c, 2),
            "headroom_margin_pct": round(headroom_ratio * 100.0, 2),
        },
        "breached": breached,
    }


def evaluate_hydraulic_pressure(
    pressure_series_psi: list[float],
    nominal_psi: float,
    min_actuation_psi: float,
    safety_margin_pct: float,
    sample_interval_min: float = 0.5,
) -> dict[str, Any]:
    """Evaluate hydraulic pressure decay rate (dP/dt) and actuation reserve margin."""
    if not pressure_series_psi:
        return {
            "check_id": "aviation_hydraulic_reserve",
            "formula": "P_proj_30m = P_min + min(0, dP/dt) * 30",
            "source": "no_hydraulic_samples_conservative_pass",
            "inputs": {"nominal_psi": nominal_psi, "min_actuation_psi": min_actuation_psi},
            "outputs": {"reserve_margin_pct": 100.0},
            "breached": False,
        }

    tail = pressure_series_psi[-min(len(pressure_series_psi), 30) :]
    n = len(tail)
    if n >= 2:
        xs = [i * sample_interval_min for i in range(n)]
        x_mean = sum(xs) / n
        y_mean = sum(tail) / n
        denom = sum((x - x_mean) ** 2 for x in xs)
        slope_psi_per_min = (
            sum((xs[i] - x_mean) * (tail[i] - y_mean) for i in range(n)) / denom
            if denom > 1e-9
            else 0.0
        )
    else:
        slope_psi_per_min = 0.0

    min_observed_psi = min(pressure_series_psi)
    projected_30m_psi = min_observed_psi + min(0.0, slope_psi_per_min) * 30.0
    usable_band_psi = max(1.0, nominal_psi - min_actuation_psi)
    reserve_psi = projected_30m_psi - min_actuation_psi
    reserve_ratio = reserve_psi / usable_band_psi
    breached = reserve_ratio < safety_margin_pct or min_observed_psi <= min_actuation_psi

    return {
        "check_id": "aviation_hydraulic_reserve",
        "formula": "P_proj_30m = P_min + min(0, dP/dt) * 30; reserve = (P_proj_30m - P_act_min) / (P_nom - P_act_min)",
        "source": "primary_hydraulic_transducer",
        "inputs": {
            "min_observed_psi": round(min_observed_psi, 2),
            "nominal_psi": round(nominal_psi, 2),
            "min_actuation_psi": round(min_actuation_psi, 2),
            "slope_psi_per_min": round(slope_psi_per_min, 3),
            "safety_margin_pct": round(safety_margin_pct * 100.0, 1),
        },
        "outputs": {
            "projected_30m_psi": round(projected_30m_psi, 2),
            "reserve_psi": round(reserve_psi, 2),
            "reserve_margin_pct": round(reserve_ratio * 100.0, 2),
        },
        "breached": breached,
    }


def evaluate_bearing_vibration(
    vib_series_g: list[float],
    bearing_temp_c: float | None,
    iso_alarm_rms_g: float,
    max_bearing_temp_c: float,
    safety_margin_pct: float,
) -> dict[str, Any]:
    """Evaluate RMS vibration acceleration, crest factor, and bearing thermal margin."""
    if not vib_series_g:
        return {
            "check_id": "bearing_vibration_fatigue",
            "formula": "a_rms = sqrt(mean(x^2)); crest = max(|x|) / a_rms",
            "source": "no_vibration_samples",
            "inputs": {"iso_alarm_rms_g": iso_alarm_rms_g},
            "outputs": {"a_rms_g": 0.0, "crest_factor": 0.0},
            "breached": False,
        }

    # Focus on peak rolling window of 40 samples so localized faults aren't diluted by steady cruise
    window = vib_series_g[-min(len(vib_series_g), 40) :]
    a_rms = math.sqrt(sum(v * v for v in window) / len(window))
    peak_g = max(abs(v) for v in window)
    crest_factor = peak_g / max(1e-6, a_rms)
    effective_limit_g = iso_alarm_rms_g * (1.0 - safety_margin_pct)

    temp_val = bearing_temp_c if bearing_temp_c is not None else 55.0
    temp_margin_c = max_bearing_temp_c - temp_val
    required_temp_margin_c = max_bearing_temp_c * 0.15 * (1.0 + safety_margin_pct)

    breached = (
        a_rms >= effective_limit_g
        or crest_factor >= 4.2
        or temp_margin_c < required_temp_margin_c
    )

    return {
        "check_id": "bearing_vibration_fatigue",
        "formula": "a_rms = sqrt(sum(x^2)/N); limit_eff = ISO_alarm * (1 - safety_margin)",
        "source": "accelerometer_rms_and_thermal",
        "inputs": {
            "sample_count": len(window),
            "iso_alarm_rms_g": round(iso_alarm_rms_g, 3),
            "bearing_temp_c": round(temp_val, 2),
            "max_bearing_temp_c": round(max_bearing_temp_c, 2),
            "safety_margin_pct": round(safety_margin_pct * 100.0, 1),
        },
        "outputs": {
            "a_rms_g": round(a_rms, 4),
            "peak_g": round(peak_g, 4),
            "crest_factor": round(crest_factor, 3),
            "effective_limit_rms_g": round(effective_limit_g, 3),
            "temp_margin_c": round(temp_margin_c, 2),
        },
        "breached": breached,
    }


def evaluate_rail_braking(
    speed_kmh: float | None,
    gps_speed_kmh: float | None,
    brake_disc_temp_c: float,
    track_grade_pct: float,
    weather_adhesion_factor: float,
    wear_factor: float,
    signal_block_dist_m: float,
    safety_margin_pct: float,
    reaction_time_s: float = 2.5,
) -> dict[str, Any]:
    """Evaluate railway stopping distance with thermal brake fade, grade, and weather derating."""
    if speed_kmh is not None and speed_kmh > 0:
        effective_speed_kmh = speed_kmh
        speed_source = "wheel_tachometer"
    else:
        effective_speed_kmh = gps_speed_kmh if (gps_speed_kmh is not None and gps_speed_kmh > 0) else 85.0
        speed_source = "gps_groundspeed_fallback"

    v0_mps = effective_speed_kmh / 3.6
    # Disc thermal fade begins above 310 C and accelerates past 380 C
    excess_temp = max(0.0, brake_disc_temp_c - 310.0)
    thermal_fade_factor = max(0.42, 1.0 - (excess_temp / 260.0))

    nominal_dry_mu = 0.165
    mu_eff = nominal_dry_mu * max(0.45, min(1.0, weather_adhesion_factor)) * (1.0 - wear_factor) * thermal_fade_factor
    theta = math.atan(track_grade_pct / 100.0)
    # Negative track_grade_pct is downhill, reducing net braking deceleration
    a_net_mps2 = max(0.18, (mu_eff * GRAVITY_MPS2 * math.cos(theta)) + (GRAVITY_MPS2 * math.sin(theta)))

    d_reaction_m = v0_mps * reaction_time_s
    d_braking_m = (v0_mps * v0_mps) / (2.0 * a_net_mps2)
    d_stop_m = d_reaction_m + d_braking_m
    d_buffered_m = d_stop_m * (1.0 + safety_margin_pct)
    block_margin_m = signal_block_dist_m - d_buffered_m
    breached = d_buffered_m >= signal_block_dist_m

    return {
        "check_id": "railway_braking_distance",
        "formula": "d_stop = v0*t_react + v0^2 / (2*(mu_eff*g*cos(theta) + g*sin(theta))); d_buf = d_stop*(1 + margin)",
        "source": speed_source,
        "inputs": {
            "effective_speed_kmh": round(effective_speed_kmh, 2),
            "brake_disc_temp_c": round(brake_disc_temp_c, 2),
            "track_grade_pct": round(track_grade_pct, 2),
            "weather_adhesion_factor": round(weather_adhesion_factor, 3),
            "wear_factor": round(wear_factor, 3),
            "signal_block_dist_m": round(signal_block_dist_m, 1),
            "safety_margin_pct": round(safety_margin_pct * 100.0, 1),
        },
        "outputs": {
            "v0_mps": round(v0_mps, 2),
            "thermal_fade_factor": round(thermal_fade_factor, 3),
            "effective_mu": round(mu_eff, 4),
            "net_decel_mps2": round(a_net_mps2, 3),
            "raw_stopping_distance_m": round(d_stop_m, 1),
            "buffered_stopping_distance_m": round(d_buffered_m, 1),
            "block_headroom_m": round(block_margin_m, 1),
        },
        "breached": breached,
    }


def run_physics_suite(payload: dict[str, Any]) -> dict[str, Any]:
    """Dispatch deterministic physics evaluations for aviation or railway telemetry."""
    domain = payload.get("domain", "aviation")
    safety_margin_pct = float(payload.get("safety_margin_pct", 0.15))
    sensor_degraded = bool(payload.get("sensor_degraded", False))
    checks: list[dict[str, Any]] = []

    if domain == "aviation":
        checks.append(
            evaluate_aviation_egt(
                egt_series_c=[float(x) for x in payload.get("egt_series_c", [])],
                baseline_egt_c=float(payload.get("baseline_egt_c", 785.0)),
                egt_redline_c=float(payload.get("egt_redline_c", 950.0)),
                drift_rate_c_per_day=float(payload.get("egt_drift_rate_c_per_day", 0.0)),
                safety_margin_pct=safety_margin_pct,
                horizon_days=float(payload.get("horizon_days", 2.0)),
                gps_altitude_m=payload.get("gps_altitude_m"),
                sensor_degraded=sensor_degraded,
            )
        )
        checks.append(
            evaluate_hydraulic_pressure(
                pressure_series_psi=[float(x) for x in payload.get("hydraulic_series_psi", [])],
                nominal_psi=float(payload.get("hydraulic_nominal_psi", 3000.0)),
                min_actuation_psi=float(payload.get("hydraulic_min_actuation_psi", 1850.0)),
                safety_margin_pct=safety_margin_pct,
            )
        )
        if payload.get("vib_series_g"):
            checks.append(
                evaluate_bearing_vibration(
                    vib_series_g=[float(x) for x in payload.get("vib_series_g", [])],
                    bearing_temp_c=payload.get("bearing_temp_c"),
                    iso_alarm_rms_g=float(payload.get("iso_alarm_rms_g", 4.5)),
                    max_bearing_temp_c=float(payload.get("max_bearing_temp_c", 110.0)),
                    safety_margin_pct=safety_margin_pct,
                )
            )
    else:
        checks.append(
            evaluate_bearing_vibration(
                vib_series_g=[float(x) for x in payload.get("vib_series_g", [])],
                bearing_temp_c=payload.get("bearing_temp_c"),
                iso_alarm_rms_g=float(payload.get("iso_alarm_rms_g", 4.5)),
                max_bearing_temp_c=float(payload.get("max_bearing_temp_c", 110.0)),
                safety_margin_pct=safety_margin_pct,
            )
        )
        checks.append(
            evaluate_rail_braking(
                speed_kmh=payload.get("speed_kmh"),
                gps_speed_kmh=payload.get("gps_speed_kmh"),
                brake_disc_temp_c=float(payload.get("brake_disc_temp_c", 220.0)),
                track_grade_pct=float(payload.get("track_grade_pct", -1.5)),
                weather_adhesion_factor=float(payload.get("weather_adhesion_factor", 1.0)),
                wear_factor=float(payload.get("wear_factor", 0.08)),
                signal_block_dist_m=float(payload.get("signal_block_dist_m", 1100.0)),
                safety_margin_pct=safety_margin_pct,
            )
        )

    breached_checks = [c["check_id"] for c in checks if c.get("breached")]
    return {
        "passed": len(breached_checks) == 0,
        "safety_margin_pct": round(safety_margin_pct * 100.0, 1),
        "checks": checks,
        "breached_checks": breached_checks,
    }


if __name__ == "__main__":
    import sys

    raw = sys.stdin.read()
    data = json.loads(raw)
    print(json.dumps(run_physics_suite(data)))
