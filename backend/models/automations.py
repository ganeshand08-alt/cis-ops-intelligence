"""
models/automations.py — Automation types, automations, activity links, and ROI.
"""

from datetime import date, datetime
from typing import Optional, List, TYPE_CHECKING
from sqlalchemy import String, Text, Boolean, ForeignKey, Enum, Float, Date
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.ext.hybrid import hybrid_property

from .base import Base, TimestampMixin

if TYPE_CHECKING:
    from .accounts import Account
    from .activities import Activity


class AutomationType(Base):
    __tablename__ = "automation_types"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(
        Enum("AI", "Infracode", "ClientMade", name="automation_type_name_enum"),
        nullable=False,
        unique=True,
    )
    color: Mapped[str] = mapped_column(String(7), nullable=False)   # hex e.g. #7C3AED
    icon: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)

    automations: Mapped[List["Automation"]] = relationship(
        "Automation", back_populates="automation_type"
    )

    def __repr__(self) -> str:
        return f"<AutomationType id={self.id} name={self.name}>"


class Automation(Base, TimestampMixin):
    __tablename__ = "automations"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(300), nullable=False)
    domain: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    origin_account_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True
    )
    tool_tech: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    status: Mapped[str] = mapped_column(
        Enum("Live", "In Build", "Planned", "Retired", name="automation_status_enum"),
        nullable=False,
        default="Planned",
    )
    automation_type_id: Mapped[int] = mapped_column(
        ForeignKey("automation_types.id", ondelete="CASCADE"), nullable=False
    )
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    origin_account: Mapped[Optional["Account"]] = relationship(
        "Account", back_populates="automations_originated", foreign_keys=[origin_account_id]
    )
    automation_type: Mapped["AutomationType"] = relationship(
        "AutomationType", back_populates="automations"
    )
    activity_links: Mapped[List["AutomationActivityLink"]] = relationship(
        "AutomationActivityLink", back_populates="automation", cascade="all, delete-orphan"
    )
    roi: Mapped[Optional["AutomationROI"]] = relationship(
        "AutomationROI", back_populates="automation", uselist=False, cascade="all, delete-orphan"
    )
    account_links: Mapped[List["AutomationAccountLink"]] = relationship(
        "AutomationAccountLink", back_populates="automation", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Automation id={self.id} name={self.name!r} status={self.status}>"


class AutomationActivityLink(Base):
    __tablename__ = "automation_activity_links"

    automation_id: Mapped[int] = mapped_column(
        ForeignKey("automations.id", ondelete="CASCADE"), primary_key=True
    )
    activity_id: Mapped[int] = mapped_column(
        ForeignKey("activities.id", ondelete="CASCADE"), primary_key=True
    )

    automation: Mapped["Automation"] = relationship(
        "Automation", back_populates="activity_links"
    )
    activity: Mapped["Activity"] = relationship(
        "Activity", back_populates="automation_links"
    )

    def __repr__(self) -> str:
        return (
            f"<AutomationActivityLink automation_id={self.automation_id} "
            f"activity_id={self.activity_id}>"
        )


class AutomationAccountLink(Base):
    __tablename__ = "automation_account_links"

    automation_id: Mapped[int] = mapped_column(
        ForeignKey("automations.id", ondelete="CASCADE"), primary_key=True
    )
    account_id: Mapped[int] = mapped_column(
        ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True
    )

    automation: Mapped["Automation"] = relationship(
        "Automation", back_populates="account_links"
    )
    account: Mapped["Account"] = relationship(
        "Account", viewonly=True
    )

    def __repr__(self) -> str:
        return (
            f"<AutomationAccountLink automation_id={self.automation_id} "
            f"account_id={self.account_id}>"
        )


class AutomationROI(Base):
    __tablename__ = "automation_roi"

    automation_id: Mapped[int] = mapped_column(
        ForeignKey("automations.id", ondelete="CASCADE"), primary_key=True
    )
    hours_saved_monthly: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    cost_saved_monthly_usd: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    error_reduction_pct: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    quality_improvement: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    last_reviewed: Mapped[Optional[date]] = mapped_column(Date, nullable=True)

    automation: Mapped["Automation"] = relationship("Automation", back_populates="roi")

    @hybrid_property
    def fte_equivalent_saved(self) -> float:
        """Derived: hours saved per month / 160 working hours per month."""
        return self.hours_saved_monthly / 160.0

    def __repr__(self) -> str:
        return (
            f"<AutomationROI automation_id={self.automation_id} "
            f"hours_saved_monthly={self.hours_saved_monthly}>"
        )
