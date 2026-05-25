"""
models/tickets.py — Ticket type catalogue and per-account ticket volume/effort data.
"""

from typing import List, TYPE_CHECKING
from sqlalchemy import String, Integer, ForeignKey, Enum, Float
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base

if TYPE_CHECKING:
    from .accounts import Account


class TicketType(Base):
    __tablename__ = "ticket_types"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(300), unique=True, nullable=False)
    category: Mapped[str] = mapped_column(
        Enum(
            "Incident",
            "Change",
            "Service Request",
            "Problem",
            "Other",
            name="ticket_category_enum",
        ),
        nullable=False,
    )
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    effort_hrs: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)

    ticket_data: Mapped[List["TicketData"]] = relationship(
        "TicketData", back_populates="ticket_type", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<TicketType id={self.id} name={self.name!r} category={self.category}>"


class TicketData(Base):
    __tablename__ = "ticket_data"

    account_id: Mapped[int] = mapped_column(
        ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True
    )
    ticket_type_id: Mapped[int] = mapped_column(
        ForeignKey("ticket_types.id", ondelete="CASCADE"), primary_key=True
    )
    volume_per_month: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    effort_hrs: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)

    account: Mapped["Account"] = relationship("Account", back_populates="ticket_data")
    ticket_type: Mapped["TicketType"] = relationship(
        "TicketType", back_populates="ticket_data"
    )

    def __repr__(self) -> str:
        return (
            f"<TicketData account_id={self.account_id} "
            f"ticket_type_id={self.ticket_type_id} volume={self.volume_per_month}>"
        )
