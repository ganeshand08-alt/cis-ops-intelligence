"""
routers/cloud_estate.py — Cloud resource estate per account.
"""

from __future__ import annotations

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session, joinedload

from database import get_db

try:
    from models import CloudEstate, CloudResourceType, Account
except ImportError:
    CloudEstate = CloudResourceType = Account = None  # type: ignore

router = APIRouter()

# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------

class CloudResourceTypeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    cloud_layer: str
    sort_order: int


class CloudEstateEntry(BaseModel):
    resource_type_id: int
    resource_type_name: str
    cloud_layer: str
    quantity: int


class CloudEstateUpdate(BaseModel):
    quantity: int


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("/types", response_model=List[CloudResourceTypeOut])
def list_resource_types(db: Session = Depends(get_db)):
    """List all cloud resource types."""
    return db.query(CloudResourceType).order_by(CloudResourceType.sort_order).all()


@router.get("/{account_id}", response_model=List[CloudEstateEntry])
def get_cloud_estate(account_id: int, db: Session = Depends(get_db)):
    """All resource types + quantities for account. Returns 0 for types with no data."""
    acct = db.get(Account, account_id)
    if not acct:
        raise HTTPException(status_code=404, detail="Account not found")

    all_types = db.query(CloudResourceType).order_by(CloudResourceType.sort_order).all()
    estate_rows = (
        db.query(CloudEstate)
        .filter(CloudEstate.account_id == account_id)
        .all()
    )
    qty_map = {row.resource_type_id: row.quantity for row in estate_rows}

    return [
        CloudEstateEntry(
            resource_type_id=rt.id,
            resource_type_name=rt.name,
            cloud_layer=rt.cloud_layer,
            quantity=qty_map.get(rt.id, 0),
        )
        for rt in all_types
    ]


@router.patch("/{account_id}/{resource_type_id}", response_model=CloudEstateEntry)
def upsert_cloud_estate(
    account_id: int,
    resource_type_id: int,
    payload: CloudEstateUpdate,
    db: Session = Depends(get_db),
):
    """Upsert a cloud estate entry for the given account + resource type."""
    acct = db.get(Account, account_id)
    if not acct:
        raise HTTPException(status_code=404, detail="Account not found")

    rt = db.get(CloudResourceType, resource_type_id)
    if not rt:
        raise HTTPException(status_code=404, detail="Resource type not found")

    entry = (
        db.query(CloudEstate)
        .filter(
            CloudEstate.account_id == account_id,
            CloudEstate.resource_type_id == resource_type_id,
        )
        .first()
    )
    if entry:
        entry.quantity = payload.quantity
    else:
        entry = CloudEstate(
            account_id=account_id,
            resource_type_id=resource_type_id,
            quantity=payload.quantity,
        )
        db.add(entry)

    db.commit()
    db.refresh(entry)

    return CloudEstateEntry(
        resource_type_id=rt.id,
        resource_type_name=rt.name,
        cloud_layer=rt.cloud_layer,
        quantity=entry.quantity,
    )
