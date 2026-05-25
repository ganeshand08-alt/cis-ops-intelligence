"""
routers/estimate.py — FTE estimation endpoint.
Accepts the frontend's form payload: activity_ids, cloud_estate (slug keys like 'ec2'),
ticket_volumes, automation_pct.
"""

from __future__ import annotations

from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import func

from database import get_db
from services.estimation import compute_fte_estimate

try:
    from models import (
        Account, AccountActivityScope, Activity,
        CloudEstate, CloudResourceType, TicketData, AutomationROI,
        EstimationCoefficient, Automation, TicketType,
    )
except ImportError:
    Account = AccountActivityScope = Activity = None  # type: ignore
    CloudEstate = CloudResourceType = TicketData = None  # type: ignore
    AutomationROI = EstimationCoefficient = Automation = TicketType = None  # type: ignore

router = APIRouter()


# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------

class EstimateRequest(BaseModel):
    account_name:   Optional[str]        = None
    primary_cloud:  Optional[str]        = "AWS"
    contract_type:  Optional[str]        = "Full Ops"
    # cloud_estate: {slug (str) or resource_type_id (int): quantity}
    # Frontend sends slug keys e.g. {'ec2': 5, 'azure_vms': 3}
    cloud_estate:   Optional[Dict[str, int]] = None
    # activity_ids: list of activity IDs that are in scope
    activity_ids:   Optional[List[int]]  = None
    # ticket_volumes: {ticket_type_name: monthly_volume}
    ticket_volumes: Optional[Dict[str, float]] = None
    automation_pct: Optional[float]      = 0.0
    use_benchmarks: Optional[bool]       = True


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _load_coefficients(db: Session) -> dict:
    rows = db.query(EstimationCoefficient).all()
    return {row.key: row.value for row in rows}


def _activity_counts_from_ids(db: Session, activity_ids: List[int]) -> dict[str, int]:
    """Given a list of activity IDs, return {l1, l2, l3, sme} counts."""
    if not activity_ids:
        return {"l1": 0, "l2": 0, "l3": 0, "sme": 0}
    rows = (
        db.query(Activity.complexity, func.count(Activity.id))
        .filter(Activity.id.in_(activity_ids))
        .group_by(Activity.complexity)
        .all()
    )
    mapping = {"L1": "l1", "L2": "l2", "L3": "l3", "SME": "sme"}
    counts = {"l1": 0, "l2": 0, "l3": 0, "sme": 0}
    for complexity, count in rows:
        key = mapping.get(complexity)
        if key:
            counts[key] = int(count)
    return counts


def _activity_counts_from_db(db: Session, account_id: int) -> dict[str, int]:
    rows = (
        db.query(Activity.complexity, func.count(Activity.id))
        .join(AccountActivityScope, AccountActivityScope.activity_id == Activity.id)
        .filter(
            AccountActivityScope.account_id == account_id,
            AccountActivityScope.in_scope == True,
        )
        .group_by(Activity.complexity)
        .all()
    )
    mapping = {"L1": "l1", "L2": "l2", "L3": "l3", "SME": "sme"}
    return {mapping[r[0]]: r[1] for r in rows if r[0] in mapping}


def _cloud_estate_from_payload(db: Session, cloud_estate_raw: Dict[str, int]) -> dict[str, int]:
    """
    Convert cloud_estate payload → {slug: quantity} dict for the estimation engine.

    The frontend sends slug string keys ('ec2', 'azure_vms', …).
    If all keys are numeric strings (legacy integer ID format), resolve via DB lookup.
    Either way, only entries with quantity > 0 are returned.
    """
    if not cloud_estate_raw:
        return {}

    # Detect whether keys are integer IDs or slug strings
    all_numeric = all(k.isdigit() for k in cloud_estate_raw.keys())

    if all_numeric:
        # Legacy: resolve integer IDs → resource type name via DB
        id_list = [int(k) for k in cloud_estate_raw.keys()]
        rows = db.query(CloudResourceType).filter(CloudResourceType.id.in_(id_list)).all()
        name_map = {str(r.id): r.name for r in rows}
        return {
            name_map[str(k)]: v
            for k, v in cloud_estate_raw.items()
            if str(k) in name_map and v > 0
        }

    # Default: keys are already slugs — pass through directly
    return {k: v for k, v in cloud_estate_raw.items() if v and v > 0}


def _cloud_estate_from_db(db: Session, account_id: int) -> dict[str, int]:
    rows = (
        db.query(CloudEstate)
        .filter(CloudEstate.account_id == account_id)
        .all()
    )
    return {row.resource_type.name: row.quantity for row in rows if row.resource_type}


def _ticket_data_from_volumes(db: Session, ticket_volumes: Dict[str, float]) -> dict:
    """Convert {ticket_type_name: monthly_volume} -> {volume_monthly, avg_effort_hrs}."""
    if not ticket_volumes:
        return {"volume_monthly": 0.0, "avg_effort_hrs": 0.0}
    total_vol = sum(v for v in ticket_volumes.values() if v > 0)
    if total_vol == 0:
        return {"volume_monthly": 0.0, "avg_effort_hrs": 0.0}
    # Look up effort_hrs from ticket_types table
    names = list(ticket_volumes.keys())
    type_rows = db.query(TicketType).filter(TicketType.name.in_(names)).all()
    effort_map = {r.name: r.effort_hrs for r in type_rows}
    weighted = sum(
        ticket_volumes.get(name, 0) * effort_map.get(name, 1.0)
        for name in names
    )
    avg_effort = weighted / total_vol if total_vol > 0 else 1.0
    return {"volume_monthly": total_vol, "avg_effort_hrs": avg_effort}


def _ticket_data_from_db(db: Session, account_id: int) -> dict:
    rows = db.query(TicketData).filter(TicketData.account_id == account_id).all()
    if not rows:
        return {"volume_monthly": 0.0, "avg_effort_hrs": 0.0}
    total_vol = sum(r.volume_per_month for r in rows)
    weighted_effort = sum(r.volume_per_month * r.effort_hrs for r in rows)
    avg_effort = weighted_effort / total_vol if total_vol > 0 else 0.0
    return {"volume_monthly": total_vol, "avg_effort_hrs": avg_effort}


def _automation_hrs_from_db(db: Session, account_id: int) -> float:
    rows = (
        db.query(AutomationROI)
        .join(Automation, Automation.id == AutomationROI.automation_id)
        .filter(
            Automation.origin_account_id == account_id,
            Automation.status == "Live",
        )
        .all()
    )
    return sum(r.hours_saved_monthly for r in rows)


# ---------------------------------------------------------------------------
# Endpoint — accepts GET (existing account) or POST (new account form)
# ---------------------------------------------------------------------------

@router.get("")
async def get_estimate_for_account(
    account_id: int = Query(...),
    db: Session = Depends(get_db),
):
    """Compute estimate for an existing account using DB data."""
    acct = db.get(Account, account_id)
    if not acct:
        raise HTTPException(status_code=404, detail="Account not found")

    coefficients    = _load_coefficients(db)
    activity_counts = _activity_counts_from_db(db, account_id)
    cloud_estate    = _cloud_estate_from_db(db, account_id)
    ticket_data     = _ticket_data_from_db(db, account_id)
    automation_hrs  = _automation_hrs_from_db(db, account_id)

    result = compute_fte_estimate(
        activity_counts=activity_counts,
        cloud_estate=cloud_estate,
        ticket_data=ticket_data,
        automation_hrs_saved=automation_hrs,
        coefficients=coefficients,
    )
    result["account_id"]   = account_id
    result["account_name"] = acct.name
    return result


@router.post("")
async def post_estimate(
    body: EstimateRequest,
    db: Session = Depends(get_db),
):
    """
    Compute estimate from the Contract Estimator form.
    Accepts activity_ids, cloud_estate by resource_type_id, ticket_volumes by name.
    """
    coefficients = _load_coefficients(db)

    # Activity counts from selected IDs
    activity_counts = _activity_counts_from_ids(db, body.activity_ids or [])

    # Cloud estate: frontend sends slug keys → pass through (or resolve IDs if numeric)
    cloud_estate = _cloud_estate_from_payload(db, body.cloud_estate or {})

    # Ticket data from named volumes
    ticket_data = _ticket_data_from_volumes(db, body.ticket_volumes or {})

    # Automation savings: use automation_pct to scale down activity hours
    # We express this as a fraction of total raw hours saved
    automation_pct = (body.automation_pct or 0.0) / 100.0

    result = compute_fte_estimate(
        activity_counts=activity_counts,
        cloud_estate=cloud_estate,
        ticket_data=ticket_data,
        automation_hrs_saved=0.0,   # no ROI rows for a new account
        coefficients=coefficients,
        automation_pct=automation_pct,  # fraction 0–1, applied inside engine
    )

    result["account_name"] = body.account_name or "New Account"
    result["contract_type"] = body.contract_type
    return result
