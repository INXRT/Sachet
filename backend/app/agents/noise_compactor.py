"""Stage 1 Sub-Agent: Noise Compactor (Router Pattern)."""

from __future__ import annotations

import time
from typing import Any

from backend.app.services.csv_parser import ParsedTelemetry, parse_telemetry_csv


class NoiseCompactorAgent:
    """Stage 1 (Router): isolates broken CSV rows and compacts ~99% steady-state noise."""

    stage_name = "NOISE_COMPACTOR"

    def run(
        self,
        raw_bytes: bytes,
        fallback_vehicle_code: str = "UNKNOWN-UNIT",
        fallback_domain: str = "aviation",
        force_sensor_dropout: bool = False,
    ) -> tuple[ParsedTelemetry, dict[str, Any]]:
        started = time.perf_counter()
        parsed = parse_telemetry_csv(
            raw_bytes=raw_bytes,
            fallback_vehicle_code=fallback_vehicle_code,
            fallback_domain=fallback_domain,
            force_sensor_dropout=force_sensor_dropout,
        )
        elapsed_ms = int((time.perf_counter() - started) * 1000)

        snapshot = {
            "stage": self.stage_name,
            "pattern": "Router",
            "vehicle_code": parsed.vehicle_code,
            "domain": parsed.domain,
            "total_rows": parsed.total_rows,
            "clean_rows": parsed.clean_rows,
            "quarantined_rows": parsed.quarantined_rows,
            "compacted_event_rows": parsed.compacted_event_rows,
            "noise_filtered_pct": parsed.noise_filtered_pct,
            "sensor_offline_count": parsed.sensor_offline_count,
            "gps_fallback_active": parsed.gps_fallback_active,
            "csv_integrity_degraded": parsed.csv_integrity_degraded,
            "header_warnings": parsed.header_warnings,
            "quarantined_samples": parsed.quarantined_samples,
            "crew_notes": parsed.crew_notes,
            "duration_ms": elapsed_ms,
        }
        return parsed, snapshot
