"""Reproducible generator for 10,000+ row aviation and railway sample CSVs."""

from __future__ import annotations

import csv
import math
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

DATASETS_DIR = Path(__file__).resolve().parent

HEADERS = [
    "timestamp",
    "vehicle_code",
    "domain",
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
    "sensor_status",
    "crew_note",
]


def _iso_ts(base: datetime, step_idx: int) -> str:
    return (base + timedelta(seconds=step_idx * 3)).isoformat()


def generate_vt_ax9() -> Path:
    """10,500 rows: ~99% steady cruise + late multi-day EGT creep & hydraulic sag."""
    rng = random.Random(42)
    out = DATASETS_DIR / "aviation_tail_vt_ax9_drift.csv"
    base = datetime(2026, 12, 12, 8, 0, 0, tzinfo=timezone.utc)
    total = 10500
    anomaly_start = 10395  # 105 anomaly rows -> ~99.0% steady-state noise

    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(HEADERS)
        for i in range(total):
            if i < anomaly_start:
                egt = round(785.0 + rng.uniform(-14.0, 14.0), 1)
                hyd = round(2980.0 + rng.uniform(-16.0, 16.0), 1)
                vib = round(1.15 + rng.uniform(-0.18, 0.18), 3)
                spd = round(820.0 + rng.uniform(-8.0, 8.0), 1)
                gps_spd = round(spd + rng.uniform(-2.0, 2.0), 1)
                alt = round(10650.0 + rng.uniform(-15.0, 15.0), 1)
                note = ""
            else:
                k = i - anomaly_start
                # EGT climbs to ~926 C; combined with +1.85 C/day drift breaches 15% margin of 950 C
                egt = round(848.0 + k * 0.75 + rng.uniform(-1.5, 1.5), 1)
                # Hydraulic pressure drops linearly toward ~1965 PSI (actuation floor 1850 PSI)
                hyd = round(2815.0 - k * 8.1 + rng.uniform(-2.0, 2.0), 1)
                vib = round(1.42 + 0.008 * k + rng.uniform(-0.05, 0.05), 3)
                spd = round(540.0 - k * 1.1, 1)
                gps_spd = round(spd + 2.4, 1)
                alt = round(7200.0 - k * 35.0, 1)
                note = (
                    "Sector-3 climb EGT elevated; green hydraulic loop pressure trending down."
                    if k == 45
                    else ""
                )

            w.writerow(
                [
                    _iso_ts(base, i),
                    "VT-AX9",
                    "aviation",
                    egt,
                    hyd,
                    vib,
                    round(58.0 + rng.uniform(-1.5, 1.5), 1),
                    "",
                    spd,
                    gps_spd,
                    alt,
                    "",
                    34.0,
                    "NOMINAL",
                    note,
                ]
            )
    return out


def generate_vt_k42() -> Path:
    """10,214 rows: malformed header + 14 corrupted CSV rows + primary sensor dropout (GPS fallback)."""
    rng = random.Random(99)
    out = DATASETS_DIR / "aviation_tail_vt_k42_dropout_broken.csv"
    base = datetime(2026, 12, 12, 9, 15, 0, tzinfo=timezone.utc)
    total = 10200
    dropout_start = 10105  # 95 degraded/dropout rows

    corrupt_injections = {
        412: ["BAD_TS", "VT-K42", "aviation", "792.1", "2985.0", "1.2"],  # Column mismatch
        1205: [_iso_ts(base, 1205), "VT-K42", "aviation", "CORRUPT_VAL", "2980.0", "1.2", "55", "", "790", "792", "9800", "", "31", "NOMINAL", ""],
        2330: [_iso_ts(base, 2330), "VT-K42", "aviation", "790.0", "-999.0", "1.3", "55", "", "790", "792", "9800", "", "31", "NOMINAL", ""],
        3510: [_iso_ts(base, 3510), "VT-K42", "aviation", "789.0", "2990.0", "NaN", "55", "", "790", "792", "9800", "", "31", "NOMINAL", ""],
        4988: ["INVALID", "VT-K42", "aviation", "791.0", "2988.0", "1.2", "55", "", "790", "792", "9800", "", "31", "NOMINAL", ""],
        6100: ["###GARBAGE_FRAME###", "###"],
        7420: [_iso_ts(base, 7420), "VT-K42", "aviation", "-250.0", "2980.0", "1.2", "55", "", "790", "792", "9800", "", "31", "NOMINAL", ""],
        8215: [_iso_ts(base, 8215), "VT-K42", "aviation", "790.2", "inf", "1.2", "55", "", "790", "792", "9800", "", "31", "NOMINAL", ""],
        8990: [_iso_ts(base, 8990), "VT-K42", "aviation", "791.4", "2980.0", "1.2", "55", "", "-120.0", "792", "9800", "", "31", "NOMINAL", ""],
        9444: [_iso_ts(base, 9444), "VT-K42", "aviation", "792.0", "2980.0", "ERR", "55", "", "790", "792", "9800", "", "31", "NOMINAL", ""],
    }

    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        # Intentionally malformed preamble header line (Stage 1 drops safely)
        w.writerow(["##CORRUPT_HEADER_BLOCK", "SYNC_LOSS", "0xDEAD"])
        w.writerow(HEADERS)

        for i in range(total):
            if i in corrupt_injections:
                w.writerow(corrupt_injections[i])

            if i < dropout_start:
                egt: str | float = round(792.0 + rng.uniform(-12.0, 12.0), 1)
                hyd = round(2988.0 + rng.uniform(-15.0, 15.0), 1)
                vib = round(1.26 + rng.uniform(-0.15, 0.15), 3)
                spd: str | float = round(805.0 + rng.uniform(-6.0, 6.0), 1)
                gps_spd = round(float(spd) + rng.uniform(-2.0, 2.0), 1)
                alt = round(9900.0 + rng.uniform(-12.0, 12.0), 1)
                status = "NOMINAL"
                note = ""
            else:
                k = i - dropout_start
                # Primary EGT & pitot speed drop offline while GPS telemetry remains live
                egt = "OFFLINE"
                hyd = round(2420.0 - k * 3.2, 1)
                vib = round(2.15 + rng.uniform(-0.1, 0.25), 3)
                spd = "OFFLINE"
                gps_spd = round(310.0 - k * 0.4, 1)
                alt = round(2450.0 - k * 12.0, 1)
                status = "OFFLINE"
                note = (
                    "Primary EGT & air-data probes dropped offline in monsoon squall; switched to GPS backup."
                    if k == 10
                    else ""
                )

            w.writerow(
                [
                    _iso_ts(base, i),
                    "VT-K42",
                    "aviation",
                    egt,
                    hyd,
                    vib,
                    round(57.0 + rng.uniform(-1.0, 1.0), 1),
                    "",
                    spd,
                    gps_spd,
                    alt,
                    "",
                    31.5,
                    status,
                    note,
                ]
            )
    return out


def generate_wap7() -> Path:
    """10,400 rows: railway WAP-7 downhill wet ghat braking overload & bearing spikes."""
    rng = random.Random(77)
    out = DATASETS_DIR / "railway_loco_wap7_30412_braking.csv"
    base = datetime(2026, 12, 12, 11, 30, 0, tzinfo=timezone.utc)
    total = 10400
    anomaly_start = 10296  # 104 anomaly rows (~99.0% steady noise filtered)

    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(HEADERS)
        for i in range(total):
            if i < anomaly_start:
                vib = round(1.38 + rng.uniform(-0.22, 0.22), 3)
                b_temp = round(55.0 + rng.uniform(-2.0, 2.0), 1)
                disc_temp = round(198.0 + rng.uniform(-12.0, 12.0), 1)
                spd = round(84.0 + rng.uniform(-3.0, 3.0), 1)
                gps_spd = round(spd + rng.uniform(-0.8, 0.8), 1)
                grade = -0.3
                note = ""
            else:
                k = i - anomaly_start
                # Severe bearing vibration pulses + high disc temp on steep -2.1% downhill ghat
                pulse = 2.9 if k % 7 == 0 else 0.0
                vib = round(3.85 + 0.45 * math.sin(k * 0.6) + pulse, 3)
                b_temp = round(84.0 + k * 0.16, 1)
                disc_temp = round(358.0 + k * 0.68, 1)
                spd = round(106.0 + rng.uniform(-1.5, 1.5), 1)
                gps_spd = round(spd + 0.5, 1)
                grade = -2.1
                note = (
                    "Kasara Ghat descent: Axle-3 acoustic spike and hot brake disc fade reported."
                    if k == 30
                    else ""
                )

            w.writerow(
                [
                    _iso_ts(base, i),
                    "LOCO-WAP7-30412",
                    "railway",
                    "",
                    "",
                    vib,
                    b_temp,
                    disc_temp,
                    spd,
                    gps_spd,
                    580.0,
                    grade,
                    27.0,
                    "NOMINAL",
                    note,
                ]
            )
    return out


def generate_wag9_quirk() -> Path:
    """10,100 rows: mild transient vibration quirk matching serviced ticket TKT-WAG9-519."""
    rng = random.Random(123)
    out = DATASETS_DIR / "railway_loco_wag9_41088_serviced_quirk.csv"
    base = datetime(2026, 12, 12, 13, 0, 0, tzinfo=timezone.utc)
    total = 10100
    quirk_start = 10030  # 70 mild spike rows -> triggers Stage 1, cleared by Stage 2+3

    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(HEADERS)
        for i in range(total):
            if i < quirk_start:
                vib = round(1.24 + rng.uniform(-0.15, 0.15), 3)
                note = ""
            else:
                k = i - quirk_start
                # Slightly above steady band (2.25 g) but well below physics limit (4.5 * 0.85 = 3.825 g)
                vib = round(2.38 + 0.14 * math.sin(k * 0.5), 3)
                note = (
                    "Brief Axle-2 transducer seating resonance after bracket torque service."
                    if k == 15
                    else ""
                )

            w.writerow(
                [
                    _iso_ts(base, i),
                    "LOCO-WAG9-41088",
                    "railway",
                    "",
                    "",
                    vib,
                    round(53.0 + rng.uniform(-1.0, 1.0), 1),
                    round(182.0 + rng.uniform(-6.0, 6.0), 1),
                    round(76.0 + rng.uniform(-2.0, 2.0), 1),
                    round(76.5 + rng.uniform(-1.5, 1.5), 1),
                    310.0,
                    0.1,
                    29.0,
                    "NOMINAL",
                    note,
                ]
            )
    return out


def generate_all() -> list[Path]:
    """Generate all four 10,000+ row sample telemetry datasets."""
    return [
        generate_vt_ax9(),
        generate_vt_k42(),
        generate_wap7(),
        generate_wag9_quirk(),
    ]


if __name__ == "__main__":
    paths = generate_all()
    for p in paths:
        size_kb = p.stat().st_size / 1024.0
        line_count = sum(1 for _ in p.open("r", encoding="utf-8"))
        print(f"Generated {p.name}: {line_count} lines ({size_kb:.1f} KB)")
