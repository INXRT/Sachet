"""Preset registry and shift-end batch trigger service (Vercel Cron & manual)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from backend.app.agents.orchestrator import SachetOrchestrator
from backend.app.config import DATASETS_DIR, INTAKE_DIR


PRESET_SCENARIOS: dict[str, dict[str, Any]] = {
    "vt-ax9": {
        "id": "vt-ax9",
        "title": "VT-AX9 · Multi-Day EGT Creep & Hydraulic Sag",
        "filename": "aviation_tail_vt_ax9_drift.csv",
        "vehicle_code": "VT-AX9",
        "domain": "aviation",
        "description": "10,500 rows (~99% cruise noise) masking +1.85°C/day EGT drift and hydraulic pressure decay.",
    },
    "vt-k42": {
        "id": "vt-k42",
        "title": "VT-K42 · Sensor Dropout + Broken CSV Quarantine",
        "filename": "aviation_tail_vt_k42_dropout_broken.csv",
        "vehicle_code": "VT-K42",
        "domain": "aviation",
        "description": "Malformed preamble + 10 broken rows + EGT/speed dropout forcing GPS fallback & 35% safety margin.",
    },
    "wap7-30412": {
        "id": "wap7-30412",
        "title": "LOCO-WAP7-30412 · Wet Ghat Braking & Bearing Fatigue",
        "filename": "railway_loco_wap7_30412_braking.csv",
        "vehicle_code": "LOCO-WAP7-30412",
        "domain": "railway",
        "description": "10,400 rows descending -2.1% wet ghat with bearing RMS spikes & brake thermal fade exceeding signal block.",
    },
    "wag9-41088": {
        "id": "wag9-41088",
        "title": "LOCO-WAG9-41088 · Serviced Sensor Quirk (False-Alarm Filter)",
        "filename": "railway_loco_wag9_41088_serviced_quirk.csv",
        "vehicle_code": "LOCO-WAG9-41088",
        "domain": "railway",
        "description": "10,100 rows with transient transducer vibration matching signed-off calibration quirk TKT-WAG9-519.",
    },
}


def load_preset_bytes(scenario_id: str) -> tuple[bytes, dict[str, Any]]:
    """Read pre-generated 10,000+ row dataset bytes for a preset scenario."""
    spec = PRESET_SCENARIOS.get(scenario_id)
    if not spec:
        raise KeyError(f"Unknown preset scenario: {scenario_id}")
    csv_path = DATASETS_DIR / spec["filename"]
    if not csv_path.exists():
        raise FileNotFoundError(f"Dataset file missing: {csv_path}")
    return csv_path.read_bytes(), spec


def run_shift_end_batch(
    db: Session,
    trigger_type: str = "shift_batch",
    simulate_api_timeout: bool = False,
) -> list[dict[str, Any]]:
    """Scan intake/*.csv or fall back to core shift-end aviation/railway fleet checks."""
    orchestrator = SachetOrchestrator()
    results: list[dict[str, Any]] = []

    intake_files: list[Path] = []
    if INTAKE_DIR.exists():
        intake_files = sorted(INTAKE_DIR.glob("*.csv"))

    if intake_files:
        for csv_file in intake_files[:4]:
            run, card = orchestrator.execute_pipeline(
                db=db,
                raw_bytes=csv_file.read_bytes(),
                source_filename=csv_file.name,
                trigger_type=trigger_type,
                simulate_api_timeout=simulate_api_timeout,
            )
            results.append(
                {
                    "run_id": run.id,
                    "card_id": card.id if card else None,
                    "vehicle_code": run.vehicle_code,
                    "source": csv_file.name,
                    "risk_level": card.risk_level if card else None,
                    "status": run.status,
                }
            )
        return results

    # Default shift-end sweep: evaluate one aviation turnaround & one railway corridor dispatch
    for scenario_id in ("vt-ax9", "wap7-30412"):
        raw_bytes, spec = load_preset_bytes(scenario_id)
        run, card = orchestrator.execute_pipeline(
            db=db,
            raw_bytes=raw_bytes,
            source_filename=spec["filename"],
            trigger_type=trigger_type,
            fallback_vehicle_code=spec["vehicle_code"],
            fallback_domain=spec["domain"],
            simulate_api_timeout=simulate_api_timeout,
        )
        results.append(
            {
                "run_id": run.id,
                "card_id": card.id if card else None,
                "vehicle_code": run.vehicle_code,
                "source": spec["filename"],
                "risk_level": card.risk_level if card else None,
                "status": run.status,
            }
        )
    return results
