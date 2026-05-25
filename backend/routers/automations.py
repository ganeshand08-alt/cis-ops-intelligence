"""
routers/automations.py — Automation CRUD, activity linking, ROI, and account tagging.
"""

from __future__ import annotations

from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session, joinedload

from database import get_db

try:
    from models import (
        Automation, AutomationType, AutomationActivityLink,
        AutomationAccountLink, AutomationROI, Activity, Account,
    )
except ImportError:
    Automation = AutomationType = AutomationActivityLink = AutomationAccountLink = \
        AutomationROI = Activity = Account = None  # type: ignore

router = APIRouter()

# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------

class AutomationCreate(BaseModel):
    name: str
    domain: Optional[str] = None
    origin_account_id: Optional[int] = None
    tool_tech: Optional[str] = None
    status: Optional[str] = "Planned"
    automation_type: str = "Infracode"   # human-readable name: AI | Infracode | ClientMade
    description: Optional[str] = None


class AutomationUpdate(BaseModel):
    name: Optional[str] = None
    domain: Optional[str] = None
    origin_account_id: Optional[int] = None
    tool_tech: Optional[str] = None
    status: Optional[str] = None
    automation_type: Optional[str] = None
    description: Optional[str] = None


class ROIUpsert(BaseModel):
    hours_saved_monthly: float
    cost_saved_monthly_usd: Optional[float] = None
    error_reduction_pct: Optional[float] = None
    quality_improvement: Optional[str] = None
    notes: Optional[str] = None


class ROIOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    automation_id: int
    hours_saved_monthly: float
    cost_saved_monthly_usd: Optional[float] = None
    error_reduction_pct: Optional[float] = None
    quality_improvement: Optional[str] = None
    notes: Optional[str] = None
    fte_equivalent_saved: float


class AutomationTypeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    color: str
    icon: Optional[str] = None


class LinkedActivityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    complexity: str
    category_id: int


class AutomationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    domain: Optional[str] = None
    origin_account_id: Optional[int] = None
    origin_account_name: Optional[str] = None
    tool_tech: Optional[str] = None
    status: str
    automation_type: str                        # name string, not ID
    description: Optional[str] = None
    linked_activities: List[LinkedActivityOut] = []
    roi: Optional[ROIOut] = None
    applicable_account_ids: List[int] = []
    applicable_account_names: List[str] = []


class LinkActivityPayload(BaseModel):
    activity_id: int


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _resolve_type_id(db: Session, type_name: str) -> int:
    """Resolve automation type name to ID; raises 400 if not found."""
    at = db.query(AutomationType).filter(AutomationType.name == type_name).first()
    if not at:
        valid = [r[0] for r in db.query(AutomationType.name).all()]
        raise HTTPException(
            status_code=400,
            detail=f"Unknown automation_type '{type_name}'. Valid: {valid}",
        )
    return at.id


def _build_out(auto: Automation) -> AutomationOut:
    """Convert ORM Automation (with relationships loaded) to AutomationOut."""
    linked = [
        LinkedActivityOut(
            id=link.activity.id,
            name=link.activity.name,
            complexity=link.activity.complexity,
            category_id=link.activity.category_id,
        )
        for link in (auto.activity_links or [])
        if link.activity
    ]
    roi_out = None
    if auto.roi:
        roi_out = ROIOut(
            automation_id=auto.roi.automation_id,
            hours_saved_monthly=auto.roi.hours_saved_monthly,
            cost_saved_monthly_usd=auto.roi.cost_saved_monthly_usd,
            error_reduction_pct=auto.roi.error_reduction_pct,
            quality_improvement=auto.roi.quality_improvement,
            notes=auto.roi.notes,
            fte_equivalent_saved=auto.roi.hours_saved_monthly / 160.0,
        )
    origin_name = auto.origin_account.name if auto.origin_account else None
    applicable_ids = [lnk.account_id for lnk in (auto.account_links or [])]
    applicable_names = [
        lnk.account.name for lnk in (auto.account_links or [])
        if hasattr(lnk, "account") and lnk.account
    ]
    return AutomationOut(
        id=auto.id,
        name=auto.name,
        domain=auto.domain,
        origin_account_id=auto.origin_account_id,
        origin_account_name=origin_name,
        tool_tech=auto.tool_tech,
        status=auto.status,
        automation_type=auto.automation_type.name if auto.automation_type else "Infracode",
        description=auto.description,
        linked_activities=linked,
        roi=roi_out,
        applicable_account_ids=applicable_ids,
        applicable_account_names=applicable_names,
    )


def _load_automation(db: Session, automation_id: int) -> AutomationOut:
    auto = (
        db.query(Automation)
        .options(
            joinedload(Automation.activity_links).joinedload(AutomationActivityLink.activity),
            joinedload(Automation.roi),
            joinedload(Automation.origin_account),
            joinedload(Automation.account_links).joinedload(AutomationAccountLink.account),
            joinedload(Automation.automation_type),
        )
        .filter(Automation.id == automation_id)
        .first()
    )
    if not auto:
        raise HTTPException(status_code=404, detail="Automation not found")
    return _build_out(auto)


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("", response_model=List[AutomationOut])
def list_automations(
    type: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    account_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    q = db.query(Automation).options(
        joinedload(Automation.activity_links).joinedload(AutomationActivityLink.activity),
        joinedload(Automation.roi),
        joinedload(Automation.origin_account),
        joinedload(Automation.account_links).joinedload(AutomationAccountLink.account),
        joinedload(Automation.automation_type),
    )
    if type:
        q = q.join(AutomationType).filter(AutomationType.name == type)
    if status:
        q = q.filter(Automation.status == status)
    if account_id is not None:
        from sqlalchemy import or_
        q = q.filter(
            or_(
                Automation.origin_account_id == account_id,
                Automation.id.in_(
                    db.query(AutomationAccountLink.automation_id)
                    .filter(AutomationAccountLink.account_id == account_id)
                ),
            )
        )

    automations = q.all()
    return [_build_out(a) for a in automations]


@router.post("", response_model=AutomationOut, status_code=status.HTTP_201_CREATED)
def create_automation(payload: AutomationCreate, db: Session = Depends(get_db)):
    type_id = _resolve_type_id(db, payload.automation_type)
    auto = Automation(
        name=payload.name,
        domain=payload.domain,
        origin_account_id=payload.origin_account_id,
        tool_tech=payload.tool_tech,
        status=payload.status or "Planned",
        automation_type_id=type_id,
        description=payload.description,
    )
    db.add(auto)
    db.commit()
    return _load_automation(db, auto.id)


@router.patch("/{automation_id}", response_model=AutomationOut)
def update_automation(
    automation_id: int, payload: AutomationUpdate, db: Session = Depends(get_db)
):
    auto = db.get(Automation, automation_id)
    if not auto:
        raise HTTPException(status_code=404, detail="Automation not found")

    updates = payload.model_dump(exclude_unset=True)
    if "automation_type" in updates:
        auto.automation_type_id = _resolve_type_id(db, updates.pop("automation_type"))
    for field, value in updates.items():
        setattr(auto, field, value)

    db.commit()
    return _load_automation(db, automation_id)


@router.delete("/{automation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_automation(automation_id: int, db: Session = Depends(get_db)):
    auto = db.get(Automation, automation_id)
    if not auto:
        raise HTTPException(status_code=404, detail="Automation not found")
    db.delete(auto)
    db.commit()


# ---------------------------------------------------------------------------
# Account tagging endpoints
# ---------------------------------------------------------------------------

@router.post("/{automation_id}/accounts/{account_id}", status_code=status.HTTP_201_CREATED)
def link_account(automation_id: int, account_id: int, db: Session = Depends(get_db)):
    if not db.get(Automation, automation_id):
        raise HTTPException(status_code=404, detail="Automation not found")
    if not db.get(Account, account_id):
        raise HTTPException(status_code=404, detail="Account not found")

    existing = (
        db.query(AutomationAccountLink)
        .filter(
            AutomationAccountLink.automation_id == automation_id,
            AutomationAccountLink.account_id == account_id,
        )
        .first()
    )
    if not existing:
        link = AutomationAccountLink(automation_id=automation_id, account_id=account_id)
        db.add(link)
        db.commit()

    return {"automation_id": automation_id, "account_id": account_id, "linked": True}


@router.delete("/{automation_id}/accounts/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
def unlink_account(automation_id: int, account_id: int, db: Session = Depends(get_db)):
    link = (
        db.query(AutomationAccountLink)
        .filter(
            AutomationAccountLink.automation_id == automation_id,
            AutomationAccountLink.account_id == account_id,
        )
        .first()
    )
    if not link:
        raise HTTPException(status_code=404, detail="Account link not found")
    db.delete(link)
    db.commit()


# ---------------------------------------------------------------------------
# Activity linking endpoints
# ---------------------------------------------------------------------------

@router.post("/{automation_id}/link-activity")
def link_activity(
    automation_id: int, payload: LinkActivityPayload, db: Session = Depends(get_db)
):
    auto = db.get(Automation, automation_id)
    if not auto:
        raise HTTPException(status_code=404, detail="Automation not found")
    act = db.get(Activity, payload.activity_id)
    if not act:
        raise HTTPException(status_code=404, detail="Activity not found")

    existing = (
        db.query(AutomationActivityLink)
        .filter(
            AutomationActivityLink.automation_id == automation_id,
            AutomationActivityLink.activity_id == payload.activity_id,
        )
        .first()
    )
    if not existing:
        link = AutomationActivityLink(
            automation_id=automation_id, activity_id=payload.activity_id
        )
        db.add(link)
        db.commit()

    return {"automation_id": automation_id, "activity_id": payload.activity_id, "linked": True}


@router.delete("/{automation_id}/link-activity/{activity_id}", status_code=status.HTTP_204_NO_CONTENT)
def unlink_activity(automation_id: int, activity_id: int, db: Session = Depends(get_db)):
    link = (
        db.query(AutomationActivityLink)
        .filter(
            AutomationActivityLink.automation_id == automation_id,
            AutomationActivityLink.activity_id == activity_id,
        )
        .first()
    )
    if not link:
        raise HTTPException(status_code=404, detail="Link not found")
    db.delete(link)
    db.commit()


# ---------------------------------------------------------------------------
# ROI endpoint
# ---------------------------------------------------------------------------

@router.put("/{automation_id}/roi", response_model=ROIOut)
def upsert_roi(automation_id: int, payload: ROIUpsert, db: Session = Depends(get_db)):
    auto = db.get(Automation, automation_id)
    if not auto:
        raise HTTPException(status_code=404, detail="Automation not found")

    roi = (
        db.query(AutomationROI)
        .filter(AutomationROI.automation_id == automation_id)
        .first()
    )
    if roi:
        for field, value in payload.model_dump(exclude_unset=True).items():
            setattr(roi, field, value)
    else:
        roi = AutomationROI(automation_id=automation_id, **payload.model_dump())
        db.add(roi)

    db.commit()
    db.refresh(roi)
    return ROIOut(
        automation_id=roi.automation_id,
        hours_saved_monthly=roi.hours_saved_monthly,
        cost_saved_monthly_usd=roi.cost_saved_monthly_usd,
        error_reduction_pct=roi.error_reduction_pct,
        quality_improvement=roi.quality_improvement,
        notes=roi.notes,
        fte_equivalent_saved=roi.hours_saved_monthly / 160.0,
    )


# ---------------------------------------------------------------------------
# Automation types lookup
# ---------------------------------------------------------------------------

@router.get("/types", response_model=List[AutomationTypeOut])
def list_automation_types(db: Session = Depends(get_db)):
    return db.query(AutomationType).all()
