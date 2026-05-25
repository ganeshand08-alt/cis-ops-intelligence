"""
routers/automations.py — Automation CRUD, activity linking, and ROI management.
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
        AutomationROI, Activity,
    )
except ImportError:
    Automation = AutomationType = AutomationActivityLink = AutomationROI = Activity = None  # type: ignore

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
    automation_type_id: int
    description: Optional[str] = None


class AutomationUpdate(BaseModel):
    name: Optional[str] = None
    domain: Optional[str] = None
    origin_account_id: Optional[int] = None
    tool_tech: Optional[str] = None
    status: Optional[str] = None
    automation_type_id: Optional[int] = None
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
    tool_tech: Optional[str] = None
    status: str
    automation_type_id: int
    description: Optional[str] = None
    linked_activities: List[LinkedActivityOut] = []
    roi: Optional[ROIOut] = None


class LinkActivityPayload(BaseModel):
    activity_id: int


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
    )
    if type:
        q = q.join(AutomationType).filter(AutomationType.name == type)
    if status:
        q = q.filter(Automation.status == status)
    if account_id is not None:
        q = q.filter(Automation.origin_account_id == account_id)

    automations = q.all()

    result = []
    for auto in automations:
        linked = [
            LinkedActivityOut(
                id=link.activity.id,
                name=link.activity.name,
                complexity=link.activity.complexity,
                category_id=link.activity.category_id,
            )
            for link in auto.activity_links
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
        result.append(
            AutomationOut(
                id=auto.id,
                name=auto.name,
                domain=auto.domain,
                origin_account_id=auto.origin_account_id,
                tool_tech=auto.tool_tech,
                status=auto.status,
                automation_type_id=auto.automation_type_id,
                description=auto.description,
                linked_activities=linked,
                roi=roi_out,
            )
        )
    return result


@router.post("", response_model=AutomationOut, status_code=status.HTTP_201_CREATED)
def create_automation(payload: AutomationCreate, db: Session = Depends(get_db)):
    auto = Automation(**payload.model_dump())
    db.add(auto)
    db.commit()
    db.refresh(auto)
    return AutomationOut(
        id=auto.id,
        name=auto.name,
        domain=auto.domain,
        origin_account_id=auto.origin_account_id,
        tool_tech=auto.tool_tech,
        status=auto.status,
        automation_type_id=auto.automation_type_id,
        description=auto.description,
        linked_activities=[],
        roi=None,
    )


@router.patch("/{automation_id}", response_model=AutomationOut)
def update_automation(
    automation_id: int, payload: AutomationUpdate, db: Session = Depends(get_db)
):
    auto = db.get(Automation, automation_id)
    if not auto:
        raise HTTPException(status_code=404, detail="Automation not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(auto, field, value)
    db.commit()
    db.refresh(auto)
    return AutomationOut(
        id=auto.id,
        name=auto.name,
        domain=auto.domain,
        origin_account_id=auto.origin_account_id,
        tool_tech=auto.tool_tech,
        status=auto.status,
        automation_type_id=auto.automation_type_id,
        description=auto.description,
        linked_activities=[],
        roi=None,
    )


@router.delete("/{automation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_automation(automation_id: int, db: Session = Depends(get_db)):
    auto = db.get(Automation, automation_id)
    if not auto:
        raise HTTPException(status_code=404, detail="Automation not found")
    db.delete(auto)
    db.commit()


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


@router.get("/types", response_model=List[AutomationTypeOut])
def list_automation_types(db: Session = Depends(get_db)):
    return db.query(AutomationType).all()
