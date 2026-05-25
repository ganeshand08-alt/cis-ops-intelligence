"""
routers/band_rates.py — Band rate CRUD + Excel import.

Mounted at /api/band-rates in main.py.

GET  /              — list all band rates
PATCH /{band}       — update monthly_rate_usd and/or notes for a band
POST /import-excel  — upload an Excel file and upsert band rates from it
"""

from __future__ import annotations

import io
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from database import get_db

try:
    from models.band_rates import BandRate
except ImportError:
    BandRate = None  # type: ignore

router = APIRouter()


# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------

class BandRateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    band: str
    monthly_rate_usd: float
    currency: str
    notes: Optional[str] = None


class BandRatePatch(BaseModel):
    monthly_rate_usd: Optional[float] = None
    notes: Optional[str] = None


class ImportResult(BaseModel):
    upserted: int
    warnings: List[str]


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("", response_model=List[BandRateOut])
def list_band_rates(db: Session = Depends(get_db)):
    """Return all band rates ordered by band name."""
    rows = db.query(BandRate).order_by(BandRate.band).all()
    return rows


@router.patch("/{band}", response_model=BandRateOut)
def update_band_rate(band: str, payload: BandRatePatch, db: Session = Depends(get_db)):
    """Update monthly_rate_usd and/or notes for the given band."""
    band_upper = band.upper()
    row = db.get(BandRate, band_upper)
    if row is None:
        raise HTTPException(
            status_code=404,
            detail=f"Band '{band_upper}' not found. "
                   "Use POST /import-excel or seed to create it first.",
        )
    if payload.monthly_rate_usd is not None:
        row.monthly_rate_usd = payload.monthly_rate_usd
    if payload.notes is not None:
        row.notes = payload.notes
    db.commit()
    db.refresh(row)
    return row


@router.post("/import-excel", response_model=ImportResult, status_code=status.HTTP_200_OK)
async def import_band_rates_excel(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """
    Accept an uploaded Excel file (.xlsx/.xls/.xlsm) with columns:
      Band | Monthly Rate (USD) | Currency (optional) | Notes (optional)

    Rows are upserted (insert or update) into band_rates.
    Band values are normalised to uppercase.
    Returns the count of rows upserted and any warnings.
    """
    if not file.filename or not file.filename.lower().endswith((".xlsx", ".xls", ".xlsm")):
        raise HTTPException(
            status_code=400,
            detail="Only Excel files (.xlsx / .xls / .xlsm) are accepted.",
        )

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    try:
        import openpyxl
    except ImportError as exc:
        raise HTTPException(
            status_code=500,
            detail="openpyxl is not installed. Add it to requirements.txt.",
        ) from exc

    try:
        wb = openpyxl.load_workbook(io.BytesIO(file_bytes), read_only=True, data_only=True)
    except Exception as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Failed to parse workbook: {exc}",
        ) from exc

    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    wb.close()

    if not rows:
        raise HTTPException(status_code=422, detail="Workbook is empty.")

    # Build header index (case-insensitive)
    header_row = [str(h).strip().lower() if h is not None else "" for h in rows[0]]

    COL_MAP: Dict[str, str] = {
        "band": "band",
        "monthly rate (usd)": "monthly_rate_usd",
        "monthly rate": "monthly_rate_usd",
        "monthly_rate_usd": "monthly_rate_usd",
        "currency": "currency",
        "notes": "notes",
    }

    col_index: Dict[str, int] = {}
    for idx, cell in enumerate(header_row):
        canonical = COL_MAP.get(cell)
        if canonical and canonical not in col_index:
            col_index[canonical] = idx

    if "band" not in col_index:
        raise HTTPException(
            status_code=422,
            detail="Excel file must have a 'Band' column header in the first row.",
        )
    if "monthly_rate_usd" not in col_index:
        raise HTTPException(
            status_code=422,
            detail="Excel file must have a 'Monthly Rate (USD)' column header in the first row.",
        )

    warnings: List[str] = []
    upserted = 0

    for row_num, data_row in enumerate(rows[1:], start=2):
        band_val = data_row[col_index["band"]] if col_index["band"] < len(data_row) else None
        rate_val = data_row[col_index["monthly_rate_usd"]] if col_index["monthly_rate_usd"] < len(data_row) else None

        if band_val is None or str(band_val).strip() == "":
            warnings.append(f"Row {row_num}: empty Band value — skipped.")
            continue

        band_str = str(band_val).strip().upper()

        if rate_val is None:
            warnings.append(f"Row {row_num}: Band '{band_str}' has no rate value — skipped.")
            continue

        try:
            rate_float = float(rate_val)
        except (ValueError, TypeError):
            warnings.append(
                f"Row {row_num}: Band '{band_str}' rate '{rate_val}' is not numeric — skipped."
            )
            continue

        currency_str = "USD"
        if "currency" in col_index:
            c = data_row[col_index["currency"]] if col_index["currency"] < len(data_row) else None
            if c is not None and str(c).strip():
                currency_str = str(c).strip().upper()

        notes_str: Optional[str] = None
        if "notes" in col_index:
            n = data_row[col_index["notes"]] if col_index["notes"] < len(data_row) else None
            if n is not None and str(n).strip():
                notes_str = str(n).strip()

        existing = db.get(BandRate, band_str)
        if existing is None:
            new_row = BandRate(
                band=band_str,
                monthly_rate_usd=rate_float,
                currency=currency_str,
                notes=notes_str,
            )
            db.add(new_row)
        else:
            existing.monthly_rate_usd = rate_float
            existing.currency = currency_str
            if notes_str is not None:
                existing.notes = notes_str

        upserted += 1

    db.commit()

    return ImportResult(upserted=upserted, warnings=warnings)
