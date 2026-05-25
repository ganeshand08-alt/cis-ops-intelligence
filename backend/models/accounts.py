"""
models/accounts.py — Account master table.
"""

from typing import Optional, List, TYPE_CHECKING
from sqlalchemy import String, Text, Enum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base, TimestampMixin

if TYPE_CHECKING:
    from .resources import Resource
    from .cloud_estate import CloudEstate
    from .activities import AccountActivityScope
    from .tickets import TicketData
    from .automations import Automation
    from .coefficients import AccountFeatureSnapshot


class Account(Base, TimestampMixin):
    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)
    status: Mapped[str] = mapped_column(
        Enum("Active", "Inactive", "Prospect", name="account_status_enum"),
        nullable=False,
        default="Active",
    )
    cloud_primary: Mapped[str] = mapped_column(
        Enum("AWS", "Azure", "Both", name="cloud_primary_enum"),
        nullable=False,
    )
    contract_type: Mapped[str] = mapped_column(
        Enum("Full Ops", "Build + Ops", "Monitoring Only", name="contract_type_enum"),
        nullable=False,
    )
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Relationships
    resources: Mapped[List["Resource"]] = relationship(
        "Resource", back_populates="account", cascade="all, delete-orphan"
    )
    cloud_estate: Mapped[List["CloudEstate"]] = relationship(
        "CloudEstate", back_populates="account", cascade="all, delete-orphan"
    )
    activity_scope: Mapped[List["AccountActivityScope"]] = relationship(
        "AccountActivityScope", back_populates="account", cascade="all, delete-orphan"
    )
    ticket_data: Mapped[List["TicketData"]] = relationship(
        "TicketData", back_populates="account", cascade="all, delete-orphan"
    )
    automations_originated: Mapped[List["Automation"]] = relationship(
        "Automation", back_populates="origin_account", foreign_keys="Automation.origin_account_id"
    )
    feature_snapshots: Mapped[List["AccountFeatureSnapshot"]] = relationship(
        "AccountFeatureSnapshot", back_populates="account", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Account id={self.id} name={self.name!r} status={self.status}>"
