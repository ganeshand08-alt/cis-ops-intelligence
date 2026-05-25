"""
models/activities.py — Activity categories, activities, and account scope.
"""

from typing import Optional, List, TYPE_CHECKING
from sqlalchemy import String, Text, Boolean, Integer, ForeignKey, Enum, Float
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base

if TYPE_CHECKING:
    from .accounts import Account
    from .automations import AutomationActivityLink


class ActivityCategory(Base):
    __tablename__ = "activity_categories"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    activities: Mapped[List["Activity"]] = relationship(
        "Activity", back_populates="category", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<ActivityCategory id={self.id} name={self.name!r}>"


class Activity(Base):
    __tablename__ = "activities"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    category_id: Mapped[int] = mapped_column(
        ForeignKey("activity_categories.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(300), nullable=False)
    complexity: Mapped[str] = mapped_column(
        Enum("L1", "L2", "L3", "SME", name="complexity_enum"), nullable=False
    )
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    estimated_hrs_per_month: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    category: Mapped["ActivityCategory"] = relationship(
        "ActivityCategory", back_populates="activities"
    )
    account_scope: Mapped[List["AccountActivityScope"]] = relationship(
        "AccountActivityScope", back_populates="activity", cascade="all, delete-orphan"
    )
    automation_links: Mapped[List["AutomationActivityLink"]] = relationship(
        "AutomationActivityLink", back_populates="activity", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Activity id={self.id} name={self.name!r} complexity={self.complexity}>"


class AccountActivityScope(Base):
    __tablename__ = "account_activity_scope"

    account_id: Mapped[int] = mapped_column(
        ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True
    )
    activity_id: Mapped[int] = mapped_column(
        ForeignKey("activities.id", ondelete="CASCADE"), primary_key=True
    )
    in_scope: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    account: Mapped["Account"] = relationship("Account", back_populates="activity_scope")
    activity: Mapped["Activity"] = relationship("Activity", back_populates="account_scope")

    def __repr__(self) -> str:
        return (
            f"<AccountActivityScope account_id={self.account_id} "
            f"activity_id={self.activity_id} in_scope={self.in_scope}>"
        )
