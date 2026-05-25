"""
models/imports.py — Data import log table.
"""

from datetime import datetime
from typing import Optional
from sqlalchemy import String, Text, Integer, Enum, DateTime, func
from sqlalchemy.orm import Mapped, mapped_column

from .base import Base


class DataImport(Base):
    __tablename__ = "data_imports"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    filename: Mapped[str] = mapped_column(String(500), nullable=False)
    imported_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    sheet_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    accounts_affected: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # JSON array
    rows_imported: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(
        Enum("success", "partial", "failed", name="import_status_enum"),
        nullable=False,
        default="success",
    )
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    def __repr__(self) -> str:
        return (
            f"<DataImport id={self.id} filename={self.filename!r} "
            f"status={self.status} imported_at={self.imported_at}>"
        )
