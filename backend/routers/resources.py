"""
routers/resources.py — Resource (team member) CRUD.
"""

from __future__ import annotations

from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, computed_field
from sqlalchemy.orm import Session

from database import get_db

try:
    from models import Resource
except ImportError:
    Resource = None  # type: ignore

router = APIRouter()

# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------

class ResourceCreate(BaseModel):
    account_id: int
    name: str
    band: str
    tenure_years: Optional[float] = None
    allocation_fte: float = 1.0
    primary_skill: str
    secondary_skill: Optional[str] = None
    track: Optional[str] = None
    is_customer_side: bool = False


class ResourceUpdate(BaseModel):
    name: Optional[str] = None
    band: Optional[str] = None
    tenure_years: Optional[float] = None
    allocation_fte: Optional[float] = None
    primary_skill: Optional[str] = None
    secondary_skill: Optional[str] = None
    track: Optional[str] = None
    is_customer_side: Optional[bool] = None


class ResourceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    account_id: int
    name: str
    band: str
    tenure_years: Optional[float] = None
    allocation_fte: float
    primary_skill: str
    secondary_skill: Optional[str] = None
    track: Optional[str] = None
    is_customer_side: bool

    @computed_field
    @property
    def included_in_fte(self) -> bool:
        return not self.is_customer_side


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("", response_model=List[ResourceOut])
def list_resources(
    account_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    q = db.query(Resource)
    if account_id is not None:
        q = q.filter(Resource.account_id == account_id)
    return q.order_by(Resource.name).all()


@router.post("", response_model=ResourceOut, status_code=status.HTTP_201_CREATED)
def create_resource(payload: ResourceCreate, db: Session = Depends(get_db)):
    res = Resource(**payload.model_dump())
    db.add(res)
    db.commit()
    db.refresh(res)
    return res


@router.patch("/{resource_id}", response_model=ResourceOut)
def update_resource(resource_id: int, payload: ResourceUpdate, db: Session = Depends(get_db)):
    res = db.get(Resource, resource_id)
    if not res:
        raise HTTPException(status_code=404, detail="Resource not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(res, field, value)
    db.commit()
    db.refresh(res)
    return res


@router.delete("/{resource_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_resource(resource_id: int, db: Session = Depends(get_db)):
    res = db.get(Resource, resource_id)
    if not res:
        raise HTTPException(status_code=404, detail="Resource not found")
    db.delete(res)
    db.commit()
