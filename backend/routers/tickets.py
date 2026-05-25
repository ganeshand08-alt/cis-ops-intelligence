"""
routers/tickets.py — Ticket volume and effort data per account.
"""

from __future__ import annotations

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session
from sqlalchemy import func

from database import get_db

try:
    from models import TicketType, TicketData, Account
except ImportError:
    TicketType = TicketData = Account = None  # type: ignore

router = APIRouter()

HOURS_PER_FTE_MONTH = 160.0

# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------

class TicketRow(BaseModel):
    ticket_type_id: int
    name: str
    category: str
    volume_per_month: float
    effort_hrs: float
    fte_equivalent: float


class TicketUpsertItem(BaseModel):
    ticket_type_id: int
    volume_per_month: float
    effort_hrs: float


class TicketSummaryRow(BaseModel):
    account_id: int
    account_name: str
    avg_volume_per_month: float
    avg_effort_hrs: float
    total_fte: float


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("/summary", response_model=List[TicketSummaryRow])
def ticket_summary(db: Session = Depends(get_db)):
    """Practice-level summary: avg vol, avg effort, FTE per account."""
    accounts = db.query(Account).filter(Account.status != "Inactive").all()
    result = []
    for acct in accounts:
        rows = db.query(TicketData).filter(TicketData.account_id == acct.id).all()
        if not rows:
            result.append(
                TicketSummaryRow(
                    account_id=acct.id,
                    account_name=acct.name,
                    avg_volume_per_month=0.0,
                    avg_effort_hrs=0.0,
                    total_fte=0.0,
                )
            )
            continue

        total_vol = sum(r.volume_per_month for r in rows)
        total_effort_hrs = sum(r.volume_per_month * r.effort_hrs for r in rows)
        avg_vol = total_vol / len(rows)
        avg_effort = sum(r.effort_hrs for r in rows) / len(rows)
        total_fte = total_effort_hrs / HOURS_PER_FTE_MONTH

        result.append(
            TicketSummaryRow(
                account_id=acct.id,
                account_name=acct.name,
                avg_volume_per_month=round(avg_vol, 2),
                avg_effort_hrs=round(avg_effort, 3),
                total_fte=round(total_fte, 3),
            )
        )
    return result


@router.get("/{account_id}", response_model=List[TicketRow])
def get_tickets(account_id: int, db: Session = Depends(get_db)):
    """All ticket types with this account's volume + effort (0 if no data)."""
    acct = db.get(Account, account_id)
    if not acct:
        raise HTTPException(status_code=404, detail="Account not found")

    all_types = db.query(TicketType).order_by(TicketType.sort_order).all()
    data_rows = db.query(TicketData).filter(TicketData.account_id == account_id).all()
    data_map = {row.ticket_type_id: row for row in data_rows}

    result = []
    for tt in all_types:
        row = data_map.get(tt.id)
        vol = row.volume_per_month if row else 0.0
        effort = row.effort_hrs if row else 0.0
        fte = (vol * effort) / HOURS_PER_FTE_MONTH
        result.append(
            TicketRow(
                ticket_type_id=tt.id,
                name=tt.name,
                category=tt.category,
                volume_per_month=vol,
                effort_hrs=effort,
                fte_equivalent=round(fte, 4),
            )
        )
    return result


@router.put("/{account_id}")
def bulk_upsert_tickets(
    account_id: int,
    payload: List[TicketUpsertItem],
    db: Session = Depends(get_db),
):
    """Bulk upsert all ticket data for account."""
    acct = db.get(Account, account_id)
    if not acct:
        raise HTTPException(status_code=404, detail="Account not found")

    for item in payload:
        existing = (
            db.query(TicketData)
            .filter(
                TicketData.account_id == account_id,
                TicketData.ticket_type_id == item.ticket_type_id,
            )
            .first()
        )
        if existing:
            existing.volume_per_month = item.volume_per_month
            existing.effort_hrs = item.effort_hrs
        else:
            td = TicketData(
                account_id=account_id,
                ticket_type_id=item.ticket_type_id,
                volume_per_month=item.volume_per_month,
                effort_hrs=item.effort_hrs,
            )
            db.add(td)

    db.commit()
    return {"account_id": account_id, "upserted": len(payload)}
