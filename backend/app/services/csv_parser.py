"""Resilient streaming CSV telemetry parser with broken-row quarantine and noise compaction."""

from __future__ import annotations

import csv
import io
import math
import statistics
from dataclasses import dataclass, field
from typing import Any


HEADER_ALIASES: dict[str, str] = {
    "vehicle_code": "vehicle_code",
    "tail_number": "vehicle_code",
    "tail_id": "vehicle_code",
    "loco_id": "vehicle_code",
    "unit_id": "vehicle_code",
    "aircraft_id": "vehicle_code",
    "domain": "domain",
    "fleet_type": "domain",
    "mode": "domain",
    "timestamp": "timestamp",
    "recorded_at": "timestamp",
    "time": "timestamp",
    "ts": "timestamp",
    "egt_c": "egt_c",
    "egt": "egt_c",
    "exhaust_gas_temp_c": "egt_c",
    "exhaust_temp_c": "egt_c",
    "hydraulic_psi": "hydraulic_psi",
    "hyd_psi": "hydraulic_psi",
    "hydraulic_pressure_psi": "hydraulic_psi",
    "bearing_vib_g": "bearing_vib_g",
    "vib_g": "bearing_vib_g",
    "vibration_g": "bearing_vib_g",
    "axle_vib_g": "bearing_vib_g",
    "bearing_temp_c": "bearing_temp_c",
    "axle_temp_c": "bearing_temp_c",
    "brake_disc_temp_c": "brake_disc_temp_c",
    "disc_temp_c": "brake_disc_temp_c",
    "brake_temp_c": "brake_disc_temp_c",
    "speed_kmh": "speed_kmh",
    "wheel_speed_kmh": "speed_kmh",
    "airspeed_kts": "speed_kmh",
    "gps_speed_kmh": "gps_speed_kmh",
    "gps_groundspeed_kmh": "gps_speed_kmh",
    "gps_altitude_m": "gps_altitude_m",
    "gps_alt_m": "gps_alt_m",
    "track_grade_pct": "track_grade_pct",
    "grade_pct": "track_grade_pct",
    "ambient_temp_c": "ambient_temp_c",
    "oat_c": "ambient_temp_c",
    "sensor_status": "sensor_status",
    "probe_status": "sensor_status",
    "crew_note": "crew_note",
    "maintenance_note": "crew_note",
    "note": "crew_note",
    "remarks": "crew_note",
}

NUMERIC_FIELDS = (
    "egt_c",
    "hydraulic_psi",
    "bearing_vib_g",
    "bearing_temp_c",
    "brake_disc_temp_c",
    "speed_kmh",
    "gps_speed_kmh",
    "gps_altitude_m",
    "track_grade_pct",
    "ambient_temp_c",
)

OFFLINE_TOKENS = {"OFFLINE", "DROPPED", "NO_SIGNAL", "TIMEOUT", "NULL", "NONE", "N/A"}

# Conservative nominal thresholds used strictly for steady-state noise compaction (Stage 1 Router).
# Deterministic safety limit verification always happens in Stage 3 (PhysicsSandbox).
STEADY_BANDS: dict[str, tuple[float, float]] = {
    "egt_c": (400.0, 825.0),
    "hydraulic_psi": (2860.0, 3150.0),
    "bearing_vib_g": (0.0, 2.25),
    "bearing_temp_c": (15.0, 72.0),
    "brake_disc_temp_c": (15.0, 290.0),
}


@dataclass
class ParsedTelemetry:
    """Structured Stage-1 output from raw telemetry CSV."""

    vehicle_code: str
    domain: str
    total_rows: int
    clean_rows: int
    quarantined_rows: int
    compacted_event_rows: int
    noise_filtered_pct: float
    sensor_offline_count: int
    gps_fallback_active: bool
    csv_integrity_degraded: bool
    header_warnings: list[str] = field(default_factory=list)
    quarantined_samples: list[dict[str, Any]] = field(default_factory=list)
    anomaly_events: list[dict[str, Any]] = field(default_factory=list)
    crew_notes: list[str] = field(default_factory=list)
    metric_stats: dict[str, dict[str, float]] = field(default_factory=dict)
    metric_series: dict[str, list[float]] = field(default_factory=dict)
    gps_backup_summary: dict[str, Any] = field(default_factory=dict)
    chart_points: list[dict[str, Any]] = field(default_factory=list)


def _normalize_header(raw_col: str) -> str:
    cleaned = raw_col.replace("\ufeff", "").strip().lower().replace(" ", "_").replace("-", "_")
    return HEADER_ALIASES.get(cleaned, cleaned)


def _parse_float(raw_val: str | None) -> tuple[float | None, bool, bool]:
    """Return (parsed_value, is_offline_token, is_corrupt)."""
    if raw_val is None:
        return None, False, False
    text = raw_val.strip()
    if text == "":
        return None, False, False
    upper = text.upper()
    if upper in OFFLINE_TOKENS:
        return None, True, False
    try:
        val = float(text)
    except ValueError:
        return None, False, True
    if not math.isfinite(val):
        return None, False, True
    return val, False, False


def parse_telemetry_csv(
    raw_bytes: bytes,
    fallback_vehicle_code: str = "UNKNOWN-UNIT",
    fallback_domain: str = "aviation",
    force_sensor_dropout: bool = False,
) -> ParsedTelemetry:
    """Stream-parse CSV telemetry, isolating broken rows and compacting ~99% normal noise."""
    text = raw_bytes.decode("utf-8", errors="replace").replace("\x00", "")
    lines = [ln for ln in text.splitlines() if ln.strip()]

    if not lines:
        return ParsedTelemetry(
            vehicle_code=fallback_vehicle_code,
            domain=fallback_domain,
            total_rows=0,
            clean_rows=0,
            quarantined_rows=1,
            compacted_event_rows=0,
            noise_filtered_pct=0.0,
            sensor_offline_count=0,
            gps_fallback_active=force_sensor_dropout,
            csv_integrity_degraded=True,
            header_warnings=["Empty CSV payload received."],
            quarantined_samples=[
                {"line_number": 1, "reason": "Empty CSV input", "raw_preview": ""}
            ],
        )

    reader = csv.reader(io.StringIO("\n".join(lines)))
    header_warnings: list[str] = []

    raw_header = next(reader, None)
    # Skip malformed preamble banner lines before a recognizable telemetry header
    header_line_num = 1
    while raw_header is not None:
        normalized = [_normalize_header(c) for c in raw_header]
        if len(normalized) >= 3 and (
            "timestamp" in normalized or "egt_c" in normalized or "bearing_vib_g" in normalized
        ):
            break
        header_warnings.append(
            f"Dropped malformed/non-telemetry header line {header_line_num}: {','.join(raw_header[:5])}"
        )
        raw_header = next(reader, None)
        header_line_num += 1

    if raw_header is None:
        return ParsedTelemetry(
            vehicle_code=fallback_vehicle_code,
            domain=fallback_domain,
            total_rows=len(lines),
            clean_rows=0,
            quarantined_rows=len(lines),
            compacted_event_rows=0,
            noise_filtered_pct=0.0,
            sensor_offline_count=0,
            gps_fallback_active=force_sensor_dropout,
            csv_integrity_degraded=True,
            header_warnings=header_warnings or ["No valid telemetry header found."],
            quarantined_samples=[
                {"line_number": 1, "reason": "Missing telemetry header", "raw_preview": lines[0][:120]}
            ],
        )

    col_names = [_normalize_header(c) for c in raw_header]
    expected_cols = len(col_names)

    total_rows = 0
    clean_rows = 0
    quarantined_rows = 0
    quarantined_samples: list[dict[str, Any]] = []
    sensor_offline_count = 0
    crew_notes_seen: set[str] = set()
    crew_notes: list[str] = []

    detected_vehicle: str | None = None
    detected_domain: str | None = None

    values_by_metric: dict[str, list[float]] = {m: [] for m in NUMERIC_FIELDS}
    anomaly_events: list[dict[str, Any]] = []
    gps_speeds: list[float] = []
    gps_alts: list[float] = []
    sampled_rows: list[dict[str, Any]] = []

    for idx, row in enumerate(reader, start=header_line_num + 1):
        total_rows += 1
        if len(row) != expected_cols:
            quarantined_rows += 1
            if len(quarantined_samples) < 12:
                quarantined_samples.append(
                    {
                        "line_number": idx,
                        "reason": f"Column count mismatch (expected {expected_cols}, got {len(row)})",
                        "raw_preview": ",".join(row)[:140],
                    }
                )
            continue

        row_map = {col_names[i]: row[i].strip() for i in range(expected_cols)}
        ts_val = row_map.get("timestamp", "")
        if not ts_val or len(ts_val) < 6 or ts_val.upper() in {"BAD_TS", "INVALID", "CORRUPT"}:
            quarantined_rows += 1
            if len(quarantined_samples) < 12:
                quarantined_samples.append(
                    {
                        "line_number": idx,
                        "reason": "Missing or invalid timestamp",
                        "raw_preview": ",".join(row)[:140],
                    }
                )
            continue

        if not detected_vehicle and row_map.get("vehicle_code"):
            detected_vehicle = row_map["vehicle_code"]
        if not detected_domain and row_map.get("domain") in {"aviation", "railway"}:
            detected_domain = row_map["domain"]

        parsed_nums: dict[str, float] = {}
        row_corrupt_reasons: list[str] = []
        row_sensor_offline = False

        status_flag = row_map.get("sensor_status", "").upper()
        if status_flag in {"OFFLINE", "DROPPED", "DEGRADED", "FAULT"}:
            row_sensor_offline = True

        for field_name in NUMERIC_FIELDS:
            if field_name not in row_map:
                continue
            val, is_off, is_bad = _parse_float(row_map[field_name])
            if is_bad:
                row_corrupt_reasons.append(f"Unparseable {field_name}='{row_map[field_name]}'")
            elif is_off:
                if field_name in {"egt_c", "hydraulic_psi", "bearing_vib_g", "speed_kmh", "brake_disc_temp_c"}:
                    row_sensor_offline = True
            elif val is not None:
                # Reject physically impossible corrupted sensor values
                if field_name == "hydraulic_psi" and (val < -10 or val > 6000):
                    row_corrupt_reasons.append(f"Impossible hydraulic_psi={val}")
                elif field_name == "egt_c" and (val < -60 or val > 2200):
                    row_corrupt_reasons.append(f"Impossible egt_c={val}")
                elif field_name == "bearing_vib_g" and (val < 0 or val > 100):
                    row_corrupt_reasons.append(f"Impossible bearing_vib_g={val}")
                elif field_name in {"speed_kmh", "gps_speed_kmh"} and (val < -5 or val > 1200):
                    row_corrupt_reasons.append(f"Impossible {field_name}={val}")
                else:
                    parsed_nums[field_name] = val

        if row_corrupt_reasons:
            quarantined_rows += 1
            if len(quarantined_samples) < 12:
                quarantined_samples.append(
                    {
                        "line_number": idx,
                        "reason": "; ".join(row_corrupt_reasons),
                        "raw_preview": ",".join(row)[:140],
                    }
                )
            continue

        clean_rows += 1
        if row_sensor_offline or force_sensor_dropout:
            sensor_offline_count += 1

        for metric_name, val in parsed_nums.items():
            values_by_metric[metric_name].append(val)

        if "gps_speed_kmh" in parsed_nums:
            gps_speeds.append(parsed_nums["gps_speed_kmh"])
        if "gps_altitude_m" in parsed_nums:
            gps_alts.append(parsed_nums["gps_altitude_m"])

        note = row_map.get("crew_note", "")
        if note and note not in crew_notes_seen:
            crew_notes_seen.add(note)
            crew_notes.append(note)

        # Check steady-state bands to compact normal logs (~99% noise reduction)
        triggered_metrics: list[dict[str, Any]] = []
        for metric_name, (low, high) in STEADY_BANDS.items():
            if metric_name not in parsed_nums:
                continue
            val = parsed_nums[metric_name]
            if val < low or val > high:
                triggered_metrics.append(
                    {"metric": metric_name, "value": val, "steady_band": [low, high]}
                )

        if triggered_metrics or row_sensor_offline:
            anomaly_events.append(
                {
                    "line_number": idx,
                    "timestamp": ts_val,
                    "sensor_offline": row_sensor_offline,
                    "triggered": triggered_metrics,
                    "metrics": parsed_nums,
                    "crew_note": note or None,
                }
            )

        # Keep stride samples for concise UI telemetry charting (~48 points max)
        if total_rows % 220 == 1 or triggered_metrics:
            if len(sampled_rows) < 60:
                sampled_rows.append({"timestamp": ts_val, **parsed_nums})

    compacted_event_rows = len(anomaly_events)
    if clean_rows > 0:
        filtered_ratio = max(0.0, (clean_rows - compacted_event_rows) / clean_rows)
        noise_filtered_pct = round(filtered_ratio * 100.0, 2)
    else:
        noise_filtered_pct = 0.0

    # Keep only the most informative anomaly events in memory/card payload while tracking exact count
    anomaly_events_sorted = sorted(
        anomaly_events,
        key=lambda e: (len(e["triggered"]), 1 if e["sensor_offline"] else 0),
        reverse=True,
    )[:60]

    metric_stats: dict[str, dict[str, float]] = {}
    metric_series: dict[str, list[float]] = {}
    for metric_name, vals in values_by_metric.items():
        if not vals:
            continue
        metric_stats[metric_name] = {
            "count": float(len(vals)),
            "min": round(min(vals), 4),
            "max": round(max(vals), 4),
            "mean": round(statistics.fmean(vals), 4),
            "std": round(statistics.pstdev(vals), 4) if len(vals) > 1 else 0.0,
        }
        # Preserve tail / anomalous readings for deterministic physics sandbox checks (up to 150 samples)
        if len(vals) <= 150:
            metric_series[metric_name] = [round(v, 4) for v in vals]
        else:
            step = max(1, len(vals) // 100)
            downsampled = [round(vals[i], 4) for i in range(0, len(vals), step)][:100]
            tail_window = [round(v, 4) for v in vals[-40:]]
            metric_series[metric_name] = downsampled + tail_window

    gps_fallback_active = force_sensor_dropout or sensor_offline_count > 0
    gps_backup_summary = {
        "gps_samples": len(gps_speeds),
        "gps_speed_peak_kmh": round(max(gps_speeds), 2) if gps_speeds else 0.0,
        "gps_speed_mean_kmh": round(statistics.fmean(gps_speeds), 2) if gps_speeds else 0.0,
        "gps_altitude_min_m": round(min(gps_alts), 1) if gps_alts else None,
        "gps_altitude_max_m": round(max(gps_alts), 1) if gps_alts else None,
        "offline_row_count": sensor_offline_count,
    }

    csv_integrity_degraded = quarantined_rows > 0 or len(header_warnings) > 0

    return ParsedTelemetry(
        vehicle_code=detected_vehicle or fallback_vehicle_code,
        domain=detected_domain or fallback_domain,
        total_rows=total_rows,
        clean_rows=clean_rows,
        quarantined_rows=quarantined_rows,
        compacted_event_rows=compacted_event_rows,
        noise_filtered_pct=noise_filtered_pct,
        sensor_offline_count=sensor_offline_count,
        gps_fallback_active=gps_fallback_active,
        csv_integrity_degraded=csv_integrity_degraded,
        header_warnings=header_warnings,
        quarantined_samples=quarantined_samples,
        anomaly_events=anomaly_events_sorted,
        crew_notes=crew_notes,
        metric_stats=metric_stats,
        metric_series=metric_series,
        gps_backup_summary=gps_backup_summary,
        chart_points=sampled_rows[:48],
    )
