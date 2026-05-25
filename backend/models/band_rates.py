"""
models/band_rates.py — Band rate lookup table (UST internal grades → monthly USD).
"""

from typing import Optional
from sqlalchemy import String, Float, Text, DateTime, func
from sqlalchemy.orm import Mapped, mapped_column

from .base import Base


class BandRate(Base):
    __tablename__ = "band_rates"

    band: Mapped[str] = mapped_column(String(20), primary_key=True)
    monthly_rate_usd: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    currency: Mapped[str] = mapped_column(String(10), nullable=False, default="USD")
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    updated_at: Mapped[DateTime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    def __repr__(self) -> str:
        return f"<BandRate band={self.band!r} monthly_rate_usd={self.monthly_rate_usd}>"
