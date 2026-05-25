"""
models/coefficients.py — Estimation coefficients and account feature snapshots.
"""

from datetime import date, datetime
from typing import Optional, TYPE_CHECKING
from sqlalchemy import String, Text, Boolean, Float, ForeignKey, Enum, Date, DateTime, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base, TimestampMixin

if TYPE_CHECKING:
    from .accounts import Account


class EstimationCoefficient(Base):
    __tablename__ = "estimation_coefficients"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    key: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    value: Mapped[float] = mapped_column(Float, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    category: Mapped[str] = mapped_column(
        Enum("complexity", "cloud", "overhead", "ticket", name="coeff_category_enum"),
        nullable=False,
    )
    editable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    def __repr__(self) -> str:
        return f"<EstimationCoefficient key={self.key!r} value={self.value} category={self.category}>"


class AccountFeatureSnapshot(Base, TimestampMixin):
    __tablename__ = "account_feature_snapshots"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    account_id: Mapped[int] = mapped_column(
        ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False
    )
    snapshot_date: Mapped[date] = mapped_column(Date, nullable=False)
    features_json: Mapped[str] = mapped_column(Text, nullable=False)  # JSON blob
    actual_fte: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    account: Mapped["Account"] = relationship(
        "Account", back_populates="feature_snapshots"
    )

    def __repr__(self) -> str:
        return (
            f"<AccountFeatureSnapshot id={self.id} account_id={self.account_id} "
            f"snapshot_date={self.snapshot_date}>"
        )
