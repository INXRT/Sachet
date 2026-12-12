"""Unit tests for resilient 10k+ CSV parsing and isolated deterministic physics."""

from __future__ import annotations

from pathlib import Path

from backend.app.sandbox.local_runner import LocalIsolatedSandbox
from backend.app.sandbox.physics_formulas import (
    evaluate_aviation_egt,
    evaluate_bearing_vibration,
    evaluate_hydraulic_pressure,
    evaluate_rail_braking,
)
from backend.app.sandbox.restricted_runner import RestrictedSandbox
from backend.app.services.csv_parser import parse_telemetry_csv


DATASETS_DIR = Path(__file__).resolve().parents[3] / "datasets"


def test_csv_parser_filters_99_percent_noise_on_vt_ax9() -> None:
    raw = (DATASETS_DIR / "aviation_tail_vt_ax9_drift.csv").read_bytes()
    parsed = parse_telemetry_csv(raw)
    assert parsed.vehicle_code == "VT-AX9"
    assert parsed.domain == "aviation"
    assert parsed.total_rows >= 10500
    assert parsed.clean_rows == 10500
    assert parsed.quarantined_rows == 0
    assert parsed.noise_filtered_pct >= 98.5
    assert len(parsed.crew_notes) >= 1
    assert not parsed.gps_fallback_active


def test_csv_parser_quarantines_broken_rows_and_detects_sensor_dropout() -> None:
    raw = (DATASETS_DIR / "aviation_tail_vt_k42_dropout_broken.csv").read_bytes()
    parsed = parse_telemetry_csv(raw)
    assert parsed.vehicle_code == "VT-K42"
    assert parsed.total_rows > 10200
    assert parsed.clean_rows == 10200
    assert parsed.quarantined_rows >= 10
    assert len(parsed.header_warnings) == 1
    assert parsed.csv_integrity_degraded is True
    assert parsed.gps_fallback_active is True
    assert parsed.sensor_offline_count > 0
    assert parsed.gps_backup_summary["gps_samples"] >= 10200


def test_physics_formulas_deterministic_and_margin_expansion() -> None:
    # 1. Aviation EGT drift breach
    egt_res = evaluate_aviation_egt(
        egt_series_c=[880.0, 912.0, 926.0],
        baseline_egt_c=782.0,
        egt_redline_c=950.0,
        drift_rate_c_per_day=1.85,
        safety_margin_pct=0.15,
        horizon_days=2.0,
    )
    assert egt_res["breached"] is True
    assert egt_res["outputs"]["projected_egt_c"] > 929.0

    # 2. Aviation hydraulic pressure sag breach
    hyd_res = evaluate_hydraulic_pressure(
        pressure_series_psi=[2800.0 - i * 28.0 for i in range(30)],
        nominal_psi=2985.0,
        min_actuation_psi=1850.0,
        safety_margin_pct=0.15,
    )
    assert hyd_res["breached"] is True

    # 3. Bearing vibration margin widens from 15% to 35%
    mild_vib = [2.95] * 25
    nominal_check = evaluate_bearing_vibration(
        vib_series_g=mild_vib,
        bearing_temp_c=60.0,
        iso_alarm_rms_g=4.5,
        max_bearing_temp_c=110.0,
        safety_margin_pct=0.15,  # effective limit = 3.825 g -> pass
    )
    degraded_check = evaluate_bearing_vibration(
        vib_series_g=mild_vib,
        bearing_temp_c=60.0,
        iso_alarm_rms_g=4.5,
        max_bearing_temp_c=110.0,
        safety_margin_pct=0.35,  # effective limit = 2.925 g -> breach!
    )
    assert nominal_check["breached"] is False
    assert degraded_check["breached"] is True

    # 4. Railway wet downhill braking with GPS fallback
    rail_res = evaluate_rail_braking(
        speed_kmh=None,
        gps_speed_kmh=108.0,
        brake_disc_temp_c=420.0,
        track_grade_pct=-2.1,
        weather_adhesion_factor=0.62,
        wear_factor=0.14,
        signal_block_dist_m=1100.0,
        safety_margin_pct=0.35,
    )
    assert rail_res["source"] == "gps_groundspeed_fallback"
    assert rail_res["breached"] is True


def test_local_and_restricted_sandboxes_produce_identical_proof() -> None:
    payload = {
        "domain": "railway",
        "safety_margin_pct": 0.35,
        "sensor_degraded": True,
        "vib_series_g": [3.9, 4.1, 4.4, 6.2, 4.0],
        "bearing_temp_c": 96.0,
        "iso_alarm_rms_g": 4.5,
        "max_bearing_temp_c": 110.0,
        "speed_kmh": None,
        "gps_speed_kmh": 106.0,
        "brake_disc_temp_c": 415.0,
        "track_grade_pct": -2.1,
        "weather_adhesion_factor": 0.62,
        "wear_factor": 0.14,
        "signal_block_dist_m": 1100.0,
    }
    local_res = LocalIsolatedSandbox().run_physics(payload)
    restricted_res = RestrictedSandbox().run_physics(payload)

    assert local_res.passed is False
    assert local_res.safety_margin_pct == 35.0
    assert local_res.checks == restricted_res.checks
    assert local_res.breached_checks == restricted_res.breached_checks


def test_vercel_supabase_database_url_resolution(monkeypatch) -> None:
    from backend.app.config import Settings, normalize_database_url

    # Vercel + Supabase integration often sets POSTGRES_URL with ?supa=... / ?pgbouncer=true
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setenv(
        "POSTGRES_URL",
        "postgres://postgres.abc:secret@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x&pgbouncer=true",
    )

    s = Settings(database_url="")
    assert s.is_ephemeral_vercel_sqlite is False
    assert (
        s.resolved_database_url
        == "postgresql+psycopg://postgres.abc:secret@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?sslmode=require"
    )

    # Custom integration prefix (e.g. STORAGE_POSTGRES_URL)
    monkeypatch.delenv("POSTGRES_URL", raising=False)
    monkeypatch.setenv(
        "STORAGE_POSTGRES_URL",
        "postgresql://user:pass@aws-0-us-east-1.pooler.supabase.com:6543/postgres",
    )
    s2 = Settings(database_url="")
    assert s2.is_ephemeral_vercel_sqlite is False
    assert s2.resolved_database_url.endswith("sslmode=require")

    # Empty on Vercel still detects ephemeral sqlite fallback cleanly
    url, ephemeral = normalize_database_url("", True)
    assert url == "sqlite:////tmp/sachet.db"
    assert ephemeral is True
