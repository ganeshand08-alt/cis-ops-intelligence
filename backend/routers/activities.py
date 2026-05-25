"""
routers/activities.py — Activities list, category summary, and account scope upsert.
"""

from __future__ import annotations

from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func

from database import get_db

try:
    from models import Activity, ActivityCategory, AccountActivityScope
except ImportError:
    Activity = ActivityCategory = AccountActivityScope = None  # type: ignore

router = APIRouter()

# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------

class ActivityCategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    sort_order: int
    activity_count: int


class AccountScopeEntry(BaseModel):
    account_id: int
    in_scope: bool


class ActivityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category_id: int
    category_name: Optional[str] = None
    name: str
    complexity: str
    description: Optional[str] = None
    estimated_hrs_per_month: Optional[float] = None
    sort_order: int
    # Per-account scope array — always returned so frontend shows all scope dots
    account_scopes: List[AccountScopeEntry] = []
    # Single-account shortcut — populated when account_id filter is applied
    in_scope: Optional[bool] = None


class ActivityScopeUpdate(BaseModel):
    account_id: int
    in_scope: bool


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("", response_model=List[ActivityOut])
def list_activities(
    account_id: Optional[int] = Query(None),
    category: Optional[str] = Query(None),
    complexity: Optional[str] = Query(None),
    in_scope: Optional[bool] = Query(None),
    db: Session = Depends(get_db),
):
    """
    List activities. Always includes account_scopes[] for every account.
    Sets in_scope when account_id filter applied (backward compat).
    """
    q = db.query(Activity).options(joinedload(Activity.category))

    if category:
        q = q.join(ActivityCategory).filter(ActivityCategory.name == category)
    if complexity:
        q = q.filter(Activity.complexity == complexity)

    activities = q.order_by(Activity.sort_order).all()

    # Load ALL scope rows in one query, group by activity_id -> {account_id: in_scope}
    all_scope_rows = db.query(AccountActivityScope).all()
    scope_by_activity: dict = {}
    for row in all_scope_rows:
        scope_by_activity.setdefault(row.activity_id, {})[row.account_id] = row.in_scope

    # Build single-account lookup for filtering/in_scope field
    single_scope_map: dict = {}
    if account_id is not None:
        for act_id, scopes in scope_by_activity.items():
            if account_id in scopes:
                single_scope_map[act_id] = scopes[account_id]

    result = []
    for act in activities:
        act_in_scope = single_scope_map.get(act.id) if account_id is not None else None

        if in_scope is not None and account_id is not None and act_in_scope != in_scope:
            continue

        scopes_for_act = scope_by_activity.get(act.id, {})
        account_scopes = [
            AccountScopeEntry(account_id=acc_id, in_scope=val)
            for acc_id, val in scopes_for_act.items()
        ]

        result.append(
            ActivityOut(
                id=act.id,
                category_id=act.category_id,
                category_name=act.category.name if act.category else None,
                name=act.name,
                complexity=act.complexity,
                description=act.description,
                estimated_hrs_per_month=act.estimated_hrs_per_month,
                sort_order=act.sort_order,
                account_scopes=account_scopes,
                in_scope=act_in_scope,
            )
        )

    return result


@router.patch("/{activity_id}/scope")
def update_activity_scope(
    activity_id: int,
    payload: ActivityScopeUpdate,
    db: Session = Depends(get_db),
):
    """Upsert account_activity_scope row."""
    act = db.get(Activity, activity_id)
    if not act:
        raise HTTPException(status_code=404, detail="Activity not found")

    scope = (
        db.query(AccountActivityScope)
        .filter(
            AccountActivityScope.account_id == payload.account_id,
            AccountActivityScope.activity_id == activity_id,
        )
        .first()
    )
    if scope:
        scope.in_scope = payload.in_scope
    else:
        scope = AccountActivityScope(
            account_id=payload.account_id,
            activity_id=activity_id,
            in_scope=payload.in_scope,
        )
        db.add(scope)

    db.commit()
    return {"activity_id": activity_id, "account_id": payload.account_id, "in_scope": payload.in_scope}


@router.get("/categories", response_model=List[ActivityCategoryOut])
def list_categories(db: Session = Depends(get_db)):
    """List all 16 activity categories with activity counts."""
    cats = db.query(ActivityCategory).order_by(ActivityCategory.sort_order).all()
    result = []
    for cat in cats:
        count = (
            db.query(func.count(Activity.id))
            .filter(Activity.category_id == cat.id)
            .scalar()
        )
        result.append(
            ActivityCategoryOut(
                id=cat.id,
                name=cat.name,
                sort_order=cat.sort_order,
                activity_count=int(count),
            )
        )
    return result
