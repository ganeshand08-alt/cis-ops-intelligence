"""
models/cloud_estate.py — Cloud resource type catalogue and per-account estate counts.
"""

from datetime import datetime
from typing import Optional, List, TYPE_CHECKING
from sqlalchemy import String, Integer, ForeignKey, Enum, DateTime, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base

if TYPE_CHECKING:
    from .accounts import Account


class CloudResourceType(Base):
    __tablename__ = "cloud_resource_types"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)
    cloud_layer: Mapped[str] = mapped_column(
        Enum("AWS", "Azure", "GCP", name="cloud_layer_enum"), nullable=False
    )
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    estate_entries: Mapped[List["CloudEstate"]] = relationship(
        "CloudEstate", back_populates="resource_type", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<CloudResourceType id={self.id} name={self.name!r} cloud={self.cloud_layer}>"


class CloudEstate(Base):
    __tablename__ = "cloud_estate"

    account_id: Mapped[int] = mapped_column(
        ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True
    )
    resource_type_id: Mapped[int] = mapped_column(
        ForeignKey("cloud_resource_types.id", ondelete="CASCADE"), primary_key=True
    )
    quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    account: Mapped["Account"] = relationship("Account", back_populates="cloud_estate")
    resource_type: Mapped["CloudResourceType"] = relationship(
        "CloudResourceType", back_populates="estate_entries"
    )

    def __repr__(self) -> str:
        return (
            f"<CloudEstate account_id={self.account_id} "
            f"resource_type_id={self.resource_type_id} quantity={self.quantity}>"
        )
