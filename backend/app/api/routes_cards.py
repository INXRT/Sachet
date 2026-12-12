"""2-Minute Operator Card and mandatory Human-in-the-Loop Gate routes."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from backend.app.api.routes_pipeline import _serialize_card, _serialize_run
from backend.app.api.schemas import SignoffRequest
from backend.app.db.database import get_db
from backend.app.db.models import AuditLog, OperatorCard, PipelineRun
from backend.app.services.dispatcher import dispatch_gated_action


router = APIRouter(tags=["cards"])


@router.get("/cards")
def list_operator_cards(
    gate_status: str | None = Query(default=None),
    vehicle_code: str | None = Query(default=None),
    limit: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    """List generated 2-Minute Operator Cards ordered newest first."""
    q = db.query(OperatorCard)
    if gate_status:
        q = q.filter(OperatorCard.gate_status == gate_status)
    if vehicle_code:
        q = q.filter(OperatorCard.vehicle_code == vehicle_code)
    cards = q.order_by(OperatorCard.created_at.desc()).limit(limit).all()
    return [_serialize_card(c) for c in cards]


@router.get("/cards/{card_id}")
def get_operator_card(card_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Retrieve full 2-Minute Operator Card, parent pipeline run, and audit history."""
    card = db.query(OperatorCard).filter(OperatorCard.id == card_id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Operator Card not found.")
    run = db.query(PipelineRun).filter(PipelineRun.id == card.run_id).first()
    audits = (
        db.query(AuditLog)
        .filter(AuditLog.card_id == card.id)
        .order_by(AuditLog.created_at.desc())
        .all()
    )
    return {
        "card": _serialize_card(card),
        "run": _serialize_run(run) if run else None,
        "audit_logs": [
            {
                "id": a.id,
                "card_id": a.card_id,
                "decision": a.decision,
                "user_id": a.user_id,
                "rationale": a.rationale,
                "downstream_action_json": a.downstream_action_json,
                "created_at": a.created_at.isoformat(),
            }
            for a in audits
        ],
    }


@router.post("/cards/{card_id}/signoff")
def signoff_operator_card(
    card_id: str,
    body: SignoffRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Verify human safety sign-off, persist permanent AuditLog, and release/execute gated action."""
    card = db.query(OperatorCard).filter(OperatorCard.id == card_id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Operator Card not found.")

    if card.gate_status != "PENDING_SIGNOFF":
        raise HTTPException(
            status_code=409,
            detail=f"Operator Card already resolved with status {card.gate_status}.",
        )

    run = db.query(PipelineRun).filter(PipelineRun.id == card.run_id).first()

    if body.decision == "APPROVE_HOLD":
        card.gate_status = "HOLD_APPROVED"
    else:
        card.gate_status = "OVERRIDDEN"

    audit = AuditLog(
        card_id=card.id,
        run_id=card.run_id,
        vehicle_code=card.vehicle_code,
        decision=body.decision,
        user_id=body.user_id.strip(),
        rationale=body.rationale.strip(),
        downstream_action_json={},
    )
    db.add(audit)
    db.flush()

    if body.decision == "APPROVE_HOLD":
        downstream = dispatch_gated_action(card=card, audit=audit)
    else:
        downstream = {
            "dispatched": False,
            "action_type": "CLEARANCE_OVERRIDDEN",
            "directive": f"Hold overridden by {audit.user_id}; dispatch clearance released under supervisory rationale.",
            "authorized_by": audit.user_id,
            "authorized_at": audit.created_at.isoformat(),
        }

    audit.downstream_action_json = downstream
    if run:
        run.status = "COMPLETED"
        run.current_stage = "DONE"
    db.commit()
    db.refresh(card)
    db.refresh(audit)

    return {
        "card": _serialize_card(card),
        "audit_log": {
            "id": audit.id,
            "card_id": audit.card_id,
            "run_id": audit.run_id,
            "vehicle_code": audit.vehicle_code,
            "decision": audit.decision,
            "user_id": audit.user_id,
            "rationale": audit.rationale,
            "downstream_action_json": audit.downstream_action_json,
            "created_at": audit.created_at.isoformat(),
        },
    }
