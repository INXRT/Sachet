"""Immutable Human Gate Audit Log routes."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.app.db.database import get_db
from backend.app.db.models import AuditLog


router = APIRouter(tags=["audit"])


@router.get("/audit")
def list_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    """Return permanent Human-in-the-Loop sign-off and downstream action logs."""
    rows = (
        db.query(AuditLog)
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": a.id,
            "card_id": a.card_id,
            "run_id": a.run_id,
            "vehicle_code": a.vehicle_code,
            "decision": a.decision,
            "user_id": a.user_id,
            "rationale": a.rationale,
            "downstream_action_json": a.downstream_action_json,
            "created_at": a.created_at.isoformat(),
        }
        for a in rows
    ]
