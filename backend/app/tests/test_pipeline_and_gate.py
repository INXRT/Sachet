"""End-to-end integration tests for the 4-stage pipeline, resilience, and Human Gate."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

import backend.app.main as main_mod
from backend.app.config import get_settings
from backend.app.db.database import Base, get_db
from backend.app.db.models import AuditLog, OperatorCard, PipelineRun
from backend.app.db.seed import ensure_seeded
from backend.app.services.dispatcher import dispatch_gated_action


@pytest.fixture()
def test_client(tmp_path, monkeypatch):
    """Provide an isolated SQLite test DB and FastAPI TestClient."""
    db_file = tmp_path / "test_sachet.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("SACHET_LLM_MODE", "offline")
    monkeypatch.setenv("SACHET_SANDBOX_MODE", "local")
    monkeypatch.setenv("SACHET_API_RETRY_BASE_SECONDS", "0.01")
    monkeypatch.setenv("CRON_SECRET", "test-cron-secret")
    get_settings.cache_clear()

    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    TestingSession = sessionmaker(
        bind=engine, autoflush=False, autocommit=False, expire_on_commit=False
    )
    Base.metadata.create_all(bind=engine)
    with TestingSession() as db:
        ensure_seeded(db)

    def _override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setattr(main_mod, "_initialized", True)
    app = main_mod.create_app()
    app.dependency_overrides[get_db] = _override_get_db

    with TestClient(app) as client:
        yield client, TestingSession

    get_settings.cache_clear()


def test_vt_ax9_pipeline_pauses_at_human_gate_and_requires_signoff(test_client) -> None:
    client, TestingSession = test_client

    resp = client.post("/api/py/pipeline/run-preset/vt-ax9", json={})
    assert resp.status_code == 200
    data = resp.json()
    run = data["run"]
    card = data["card"]

    assert run["vehicle_code"] == "VT-AX9"
    assert run["total_rows"] == 10500
    assert run["noise_filtered_pct"] >= 98.5
    assert run["duration_ms"] < 120_000  # < 2 min SLA
    assert run["status"] == "AWAITING_HUMAN_GATE"
    assert card["gate_status"] == "PENDING_SIGNOFF"
    assert card["risk_level"] in {"HIGH", "CRITICAL"}
    assert card["recommended_action"] == "HOLD_AOG"
    assert card["safety_margin_pct"] == 15.0

    # Strict Gate invariant: Zero AuditLog rows exist before human signoff, and dispatcher refuses
    with TestingSession() as db:
        assert db.query(AuditLog).count() == 0
        orm_card = db.query(OperatorCard).filter(OperatorCard.id == card["id"]).first()
        fake_audit = AuditLog(
            card_id=orm_card.id,
            run_id=orm_card.run_id,
            vehicle_code=orm_card.vehicle_code,
            decision="APPROVE_HOLD",
            user_id="NOPE",
            rationale="Premature",
        )
        with pytest.raises(PermissionError):
            dispatch_gated_action(orm_card, fake_audit)

    # Approve Hold via Human Gate
    signoff_resp = client.post(
        f"/api/py/cards/{card['id']}/signoff",
        json={
            "decision": "APPROVE_HOLD",
            "user_id": "ENG-D.VERMA",
            "rationale": "EGT drift +1.85C/day & hydraulic decay confirmed by sandbox proof.",
        },
    )
    assert signoff_resp.status_code == 200
    signed = signoff_resp.json()
    assert signed["card"]["gate_status"] == "HOLD_APPROVED"
    assert signed["audit_log"]["downstream_action_json"]["dispatched"] is True
    assert "ERP-WO-AOG-" in signed["audit_log"]["downstream_action_json"]["erp_work_order_id"]

    # Double sign-off is strictly rejected
    dup = client.post(
        f"/api/py/cards/{card['id']}/signoff",
        json={
            "decision": "OVERRIDE_WITH_JUSTIFICATION",
            "user_id": "ENG-D.VERMA",
            "rationale": "Attempt duplicate change.",
        },
    )
    assert dup.status_code == 409


def test_failure_modes_dropout_broken_csv_and_api_backoff(test_client) -> None:
    client, _ = test_client

    resp = client.post(
        "/api/py/pipeline/run-preset/vt-k42",
        json={"simulate_api_timeout": True},
    )
    assert resp.status_code == 200
    data = resp.json()
    run = data["run"]
    card = data["card"]

    # Failure Mode 1: Sensor dropout -> GPS fallback & 15% -> 35% margin
    assert card["gps_fallback_active"] is True
    assert card["safety_margin_pct"] == 35.0
    assert card["sensor_health_status"] == "DEGRADED"

    # Failure Mode 2: Broken CSV rows quarantined without crash + lowered confidence
    assert run["quarantined_rows"] >= 10
    assert card["requires_mandatory_inspection"] is True
    assert card["confidence_score"] <= 0.75

    # Failure Mode 3: 3x exponential backoff -> cached fallback + alert banners
    stage2 = run["stage_snapshots_json"]["EPISODIC_MEMORY"]
    assert stage2["api_degraded"] is True
    assert all(t["attempts"] == 3 for t in stage2["api_retry_trace"])
    assert all(len(t["retry_delays_s"]) == 2 for t in stage2["api_retry_trace"])

    banner_codes = {b["code"] for b in card["alert_banners_json"]}
    assert {"WEATHER_API_TIMEOUT", "CREW_API_TIMEOUT", "SENSOR_DEGRADED", "CSV_QUARANTINE"} <= banner_codes


def test_railway_braking_overload_and_serviced_quirk_suppression(test_client) -> None:
    client, _ = test_client

    # Railway braking overrun + bearing fatigue -> SPEED_LIMIT hold
    r1 = client.post("/api/py/pipeline/run-preset/wap7-30412", json={})
    assert r1.status_code == 200
    c1 = r1.json()["card"]
    assert c1["risk_level"] == "CRITICAL"
    assert c1["recommended_action"] == "SPEED_LIMIT"
    assert "railway_braking_distance" in c1["physics_proof_json"]["breached_checks"]

    # Serviced sensor quirk -> false alarm mitigated, LOW risk, passes physics
    r2 = client.post("/api/py/pipeline/run-preset/wag9-41088", json={})
    assert r2.status_code == 200
    c2 = r2.json()["card"]
    assert c2["risk_level"] == "LOW"
    assert c2["recommended_action"] == "MONITOR"
    assert c2["physics_proof_json"]["passed"] is True
    assert c2["drift_evidence_json"]["matched_serviced_quirk"] is True

    # Override sign-off clears without dispatching hold
    ov = client.post(
        f"/api/py/cards/{c2['id']}/signoff",
        json={
            "decision": "OVERRIDE_WITH_JUSTIFICATION",
            "user_id": "SSE-M.RAO",
            "rationale": "Matches signed-off Axle-2 transducer seating quirk TKT-WAG9-519; cleared for freight service.",
        },
    )
    assert ov.status_code == 200
    assert ov.json()["card"]["gate_status"] == "OVERRIDDEN"
    assert ov.json()["audit_log"]["downstream_action_json"]["dispatched"] is False


def test_vercel_cron_auth_and_shift_batch(test_client) -> None:
    client, TestingSession = test_client

    unauth = client.get("/api/py/cron/shift-batch")
    assert unauth.status_code == 401

    auth = client.get(
        "/api/py/cron/shift-batch",
        headers={"Authorization": "Bearer test-cron-secret"},
    )
    assert auth.status_code == 200
    payload = auth.json()
    assert payload["trigger"] == "vercel_cron"
    assert payload["processed"] == 2

    with TestingSession() as db:
        assert db.query(PipelineRun).count() == 2
        assert db.query(OperatorCard).filter(OperatorCard.gate_status == "PENDING_SIGNOFF").count() == 2


def test_csv_upload_vehicle_memory_audit_and_payload_limit(test_client) -> None:
    client, _ = test_client

    health = client.get("/api/py/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    # Reject > 4.5 MB Vercel payload ceiling cleanly
    oversized = b"a" * 4_600_000
    too_big = client.post(
        "/api/py/pipeline/upload",
        files={"file": ("huge.csv", oversized, "text/csv")},
        data={"vehicle_code": "VT-TEST", "domain": "aviation"},
    )
    assert too_big.status_code == 413

    # Upload valid custom CSV + inspect vehicle memory & audit routes
    csv_body = (
        "timestamp,vehicle_code,domain,egt_c,hydraulic_psi,bearing_vib_g,speed_kmh,gps_speed_kmh,crew_note\n"
        "2026-12-12T10:00:00Z,VT-NEW-77,aviation,790,2980,1.2,800,801,Routine cruise\n"
        "2026-12-12T10:00:03Z,VT-NEW-77,aviation,935,2050,1.5,520,522,Climb thermal spike\n"
    ).encode("utf-8")
    up = client.post(
        "/api/py/pipeline/upload",
        files={"file": ("vt_new_77.csv", csv_body, "text/csv")},
        data={"vehicle_code": "VT-NEW-77", "domain": "aviation"},
    )
    assert up.status_code == 200
    card_id = up.json()["card"]["id"]

    mem = client.get("/api/py/vehicles/VT-NEW-77/memory")
    assert mem.status_code == 200
    assert mem.json()["vehicle"]["vehicle_code"] == "VT-NEW-77"
    assert len(mem.json()["telemetry_windows"]) == 1

    signoff = client.post(
        f"/api/py/cards/{card_id}/signoff",
        json={
            "decision": "APPROVE_HOLD",
            "user_id": "AME-T.SINGH",
            "rationale": "Verified climb thermal spike exceeds 15% safety margin.",
        },
    )
    assert signoff.status_code == 200

    audits = client.get("/api/py/audit")
    assert audits.status_code == 200
    assert len(audits.json()) == 1
    assert audits.json()[0]["vehicle_code"] == "VT-NEW-77"


def test_sse_streaming_preset_emits_all_four_stages_and_gate(tmp_path, monkeypatch) -> None:
    """Verify the SSE stream=True path used by the Next.js frontend."""
    import backend.app.api.routes_pipeline as routes_pipe
    from sqlalchemy import create_engine as sa_create_engine
    from sqlalchemy.orm import sessionmaker as sa_sessionmaker

    db_file = tmp_path / "sse_sachet.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("SACHET_LLM_MODE", "offline")
    monkeypatch.setenv("SACHET_SANDBOX_MODE", "local")
    get_settings.cache_clear()

    eng = sa_create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    SSESession = sa_sessionmaker(bind=eng, autoflush=False, autocommit=False, expire_on_commit=False)
    Base.metadata.create_all(bind=eng)
    with SSESession() as db:
        ensure_seeded(db)

    monkeypatch.setattr(routes_pipe, "SessionLocal", SSESession)
    monkeypatch.setattr(main_mod, "_initialized", True)
    app = main_mod.create_app()

    with TestClient(app) as client:
        with client.stream(
            "POST",
            "/api/py/pipeline/run-preset/vt-ax9",
            json={"stream": True},
        ) as resp:
            assert resp.status_code == 200
            body = "".join(resp.iter_text())

    assert "event: run_started" in body
    assert '"stage": "NOISE_COMPACTOR"' in body
    assert '"stage": "EPISODIC_MEMORY"' in body
    assert '"stage": "PHYSICS_CHECKER"' in body
    assert "event: awaiting_human_gate" in body
    get_settings.cache_clear()
