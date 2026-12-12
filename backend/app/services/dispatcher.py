"""Strict Human-Gate guarded downstream action dispatcher (ERP / AOG / Speed Limit)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from backend.app.db.models import AuditLog, OperatorCard


def dispatch_gated_action(card: OperatorCard, audit: AuditLog) -> dict[str, Any]:
    """Execute downstream operational hold/ERP webhook ONLY after verified human sign-off."""
    if audit.card_id != card.id:
        raise PermissionError("AuditLog card_id mismatch; refusing downstream dispatch.")

    if audit.decision != "APPROVE_HOLD" or card.gate_status != "HOLD_APPROVED":
        raise PermissionError(
            "Human-in-the-Loop Gate violation: downstream holds require APPROVE_HOLD."
        )

    now_iso = datetime.now(timezone.utc).isoformat()
    action = card.recommended_action

    if action == "HOLD_AOG":
        directive = f"AOG Grounding & Departure Clearance Lockout issued for {card.vehicle_code}"
        erp_work_order = f"ERP-WO-AOG-{card.id[:8].upper()}"
    elif action == "SPEED_LIMIT":
        directive = (
            f"Regional Corridor Speed Restriction (50 km/h) & Unscheduled Bay Inspection issued for {card.vehicle_code}"
        )
        erp_work_order = f"ERP-WO-RAIL-{card.id[:8].upper()}"
    elif action == "BAY_INSPECTION":
        directive = f"Unscheduled Bay Inspection Hold scheduled for {card.vehicle_code}"
        erp_work_order = f"ERP-WO-BAY-{card.id[:8].upper()}"
    else:
        directive = f"Supervisory Operational Hold logged for {card.vehicle_code}"
        erp_work_order = f"ERP-WO-HOLD-{card.id[:8].upper()}"

    return {
        "dispatched": True,
        "action_type": action,
        "directive": directive,
        "erp_work_order_id": erp_work_order,
        "webhook_status": "202_ACCEPTED_SIMULATED",
        "authorized_by": audit.user_id,
        "authorized_at": now_iso,
    }
