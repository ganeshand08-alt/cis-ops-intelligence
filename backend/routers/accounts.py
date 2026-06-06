"""
routers/accounts.py — Account CRUD + summary KPI endpoint.
"""

from __future__ import annotations

from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session
from sqlalchemy import func

from database import get_db

try:
    from models import Account, Resource, AccountActivityScope, CloudEstate, Automation
except ImportError:
    Account = Resource = AccountActivityScope = CloudEstate = Automation = None  # type: ignore

router = APIRouter()

# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------

class AccountCreate(BaseModel):
    name: str
    status: Optional[str] = "Active"
    cloud_primary: Optional[str] = "AWS"
    contract_type: Optional[str] = "Full Ops"
    notes: Optional[str] = None
    support_model: Optional[str] = None
    noc_in_scope: Optional[bool] = None
    has_project_activities: Optional[bool] = None
    team_model: Optional[str] = None
    monthly_revenue: Optional[float] = None
    end_user_entities: Optional[int] = None
    aws_account_count: Optional[int] = None
    azure_account_count: Optional[int] = None


class AccountUpdate(BaseModel):
    name: Optional[str] = None
    status: Optional[str] = None
    cloud_primary: Optional[str] = None
    contract_type: Optional[str] = None
    notes: Optional[str] = None
    support_model: Optional[str] = None
    noc_in_scope: Optional[bool] = None
    has_project_activities: Optional[bool] = None
    team_model: Optional[str] = None
    monthly_revenue: Optional[float] = None
    end_user_entities: Optional[int] = None
    aws_account_count: Optional[int] = None
    azure_account_count: Optional[int] = None


class AccountOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    status: str
    cloud_primary: str
    contract_type: str
    notes: Optional[str] = None
    # Computed summary fields (None when not yet calculated)
    fte_count: Optional[float] = None
    activities: Optional[int] = None
    automations: Optional[int] = None
    cloud_resources: Optional[int] = None
    # Support model fields
    support_model: Optional[str] = None
    noc_in_scope: Optional[bool] = None
    has_project_activities: Optional[bool] = None
    team_model: Optional[str] = None
    monthly_revenue: Optional[float] = None
    end_user_entities: Optional[int] = None
    aws_account_count: Optional[int] = None
    azure_account_count: Optional[int] = None
    # Fields not yet in model — reserved for future
    industry: Optional[str] = None
    region: Optional[str] = None
    contract_value: Optional[float] = None


class AccountSummary(BaseModel):
    id: int
    name: str
    status: str
    cloud_primary: str
    contract_type: Optional[str] = None
    allocated_fte: float
    activities_in_scope: int
    total_cloud_resources: int
    live_automations: int
    support_model: Optional[str] = None
    noc_in_scope: Optional[bool] = None
    has_project_activities: Optional[bool] = None
    team_model: Optional[str] = None
    monthly_revenue: Optional[float] = None
    end_user_entities: Optional[int] = None
    aws_account_count: Optional[int] = None
    azure_account_count: Optional[int] = None


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _enrich_accounts(accounts: list, db: Session) -> list[AccountOut]:
    """Attach computed summary fields to a list of Account ORM objects."""
    if not accounts:
        return []

    account_ids = [a.id for a in accounts]

    # FTE per account (exclude customer-side resources)
    fte_rows = (
        db.query(Resource.account_id, func.sum(Resource.allocation_fte))
        .filter(Resource.account_id.in_(account_ids), Resource.is_customer_side == False)
        .group_by(Resource.account_id)
        .all()
    )
    fte_map = {row[0]: float(row[1]) for row in fte_rows}

    # Activities in scope per account
    scope_rows = (
        db.query(AccountActivityScope.account_id, func.count(AccountActivityScope.activity_id))
        .filter(
            AccountActivityScope.account_id.in_(account_ids),
            AccountActivityScope.in_scope == True,
        )
        .group_by(AccountActivityScope.account_id)
        .all()
    )
    scope_map = {row[0]: int(row[1]) for row in scope_rows}

    # Live automations per account
    auto_rows = (
        db.query(Automation.origin_account_id, func.count(Automation.id))
        .filter(
            Automation.origin_account_id.in_(account_ids),
            Automation.status == "Live",
        )
        .group_by(Automation.origin_account_id)
        .all()
    )
    auto_map = {row[0]: int(row[1]) for row in auto_rows}

    # Total cloud resources per account
    cloud_rows = (
        db.query(CloudEstate.account_id, func.sum(CloudEstate.quantity))
        .filter(CloudEstate.account_id.in_(account_ids))
        .group_by(CloudEstate.account_id)
        .all()
    )
    cloud_map = {row[0]: int(row[1]) for row in cloud_rows}

    result = []
    for acct in accounts:
        result.append(AccountOut(
            id=acct.id,
            name=acct.name,
            status=acct.status,
            cloud_primary=acct.cloud_primary,
            contract_type=acct.contract_type,
            notes=acct.notes,
            fte_count=fte_map.get(acct.id, 0.0),
            activities=scope_map.get(acct.id, 0),
            automations=auto_map.get(acct.id, 0),
            cloud_resources=cloud_map.get(acct.id, 0),
            support_model=acct.support_model,
            noc_in_scope=acct.noc_in_scope,
            has_project_activities=acct.has_project_activities,
            team_model=acct.team_model,
            monthly_revenue=acct.monthly_revenue,
            end_user_entities=acct.end_user_entities,
            aws_account_count=acct.aws_account_count,
            azure_account_count=acct.azure_account_count,
            industry=None,
            region=None,
            contract_value=None,
        ))
    return result


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("", response_model=List[AccountOut])
def list_accounts(db: Session = Depends(get_db)):
    """List all active accounts with computed summary fields."""
    accounts = db.query(Account).filter(Account.status != "Inactive").all()
    return _enrich_accounts(accounts, db)


@router.post("", response_model=AccountOut, status_code=status.HTTP_201_CREATED)
def create_account(payload: AccountCreate, db: Session = Depends(get_db)):
    existing = db.query(Account).filter(Account.name == payload.name).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"Account '{payload.name}' already exists")
    acct = Account(**payload.model_dump())
    db.add(acct)
    db.commit()
    db.refresh(acct)
    return _enrich_accounts([acct], db)[0]


@router.get("/{account_id}", response_model=AccountOut)
def get_account(account_id: int, db: Session = Depends(get_db)):
    acct = db.get(Account, account_id)
    if not acct:
        raise HTTPException(status_code=404, detail="Account not found")
    return _enrich_accounts([acct], db)[0]


@router.patch("/{account_id}", response_model=AccountOut)
def update_account(account_id: int, payload: AccountUpdate, db: Session = Depends(get_db)):
    acct = db.get(Account, account_id)
    if not acct:
        raise HTTPException(status_code=404, detail="Account not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(acct, field, value)
    db.commit()
    db.refresh(acct)
    return _enrich_accounts([acct], db)[0]


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(account_id: int, db: Session = Depends(get_db)):
    """Soft delete — set status to Inactive."""
    acct = db.get(Account, account_id)
    if not acct:
        raise HTTPException(status_code=404, detail="Account not found")
    acct.status = "Inactive"
    db.commit()


@router.get("/{account_id}/summary", response_model=AccountSummary)
def account_summary(account_id: int, db: Session = Depends(get_db)):
    acct = db.get(Account, account_id)
    if not acct:
        raise HTTPException(status_code=404, detail="Account not found")

    allocated_fte = (
        db.query(func.coalesce(func.sum(Resource.allocation_fte), 0.0))
        .filter(Resource.account_id == account_id, Resource.is_customer_side == False)
        .scalar()
    )
    activities_in_scope = (
        db.query(func.count(AccountActivityScope.activity_id))
        .filter(
            AccountActivityScope.account_id == account_id,
            AccountActivityScope.in_scope == True,
        )
        .scalar()
    )
    total_cloud = (
        db.query(func.coalesce(func.sum(CloudEstate.quantity), 0))
        .filter(CloudEstate.account_id == account_id)
        .scalar()
    )
    live_automations = (
        db.query(func.count(Automation.id))
        .filter(
            Automation.origin_account_id == account_id,
            Automation.status == "Live",
        )
        .scalar()
    )

    return AccountSummary(
        id=acct.id,
        name=acct.name,
        status=acct.status,
        cloud_primary=acct.cloud_primary,
        contract_type=acct.contract_type,
        allocated_fte=float(allocated_fte),
        activities_in_scope=int(activities_in_scope),
        total_cloud_resources=int(total_cloud),
        live_automations=int(live_automations),
        support_model=acct.support_model,
        noc_in_scope=acct.noc_in_scope,
        has_project_activities=acct.has_project_activities,
        team_model=acct.team_model,
        monthly_revenue=acct.monthly_revenue,
        end_user_entities=acct.end_user_entities,
        aws_account_count=acct.aws_account_count,
        azure_account_count=acct.azure_account_count,
    )
