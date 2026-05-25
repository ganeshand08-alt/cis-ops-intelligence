"""
models/resources.py — Resources (team members) per account.
"""

from typing import Optional, TYPE_CHECKING
from sqlalchemy import String, Boolean, Float, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base, TimestampMixin

if TYPE_CHECKING:
    from .accounts import Account


class Resource(Base, TimestampMixin):
    __tablename__ = "resources"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    account_id: Mapped[int] = mapped_column(
        ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    band: Mapped[str] = mapped_column(String(50), nullable=False)
    tenure_years: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    allocation_fte: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    primary_skill: Mapped[str] = mapped_column(String(200), nullable=False)
    secondary_skill: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    track: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    is_customer_side: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    account: Mapped["Account"] = relationship("Account", back_populates="resources")

    def __repr__(self) -> str:
        return (
            f"<Resource id={self.id} name={self.name!r} "
            f"band={self.band} account_id={self.account_id}>"
        )
