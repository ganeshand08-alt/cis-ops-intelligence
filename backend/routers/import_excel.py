"""
routers/import_excel.py — Excel import endpoints.

POST /api/import/excel               — upload & parse (preview, no DB write)
POST /api/import/excel/{id}/confirm  — commit a staged import to the database
GET  /api/import/history             — list all data_imports rows
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from database import get_db
from models import DataImport
from services import excel_importer

router = APIRouter()


# ---------------------------------------------------------------------------
# Pydantic schemas
# ---------------------------------------------------------------------------

class PreviewOut(BaseModel):
    import_id: str
    accounts_found: List[str]
    activities_total: int
    resources_total: int
    cloud_estate_rows: int
    automations_total: int
    ticket_data_rows: int
    warnings: List[str]
    can_commit: bool


class CommitOut(BaseModel):
    import_id: str
    accounts_created: int
    accounts_updated: int
    activities_created: int
    activities_updated: int
    scope_rows_upserted: int
    resources_created: int
    resources_updated: int
    cloud_estate_upserted: int
    automations_created: int
    automations_updated: int
    ticket_rows_upserted: int
    accounts_in_db: List[str]
    warnings: List[str]


class DataImportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    filename: str
    imported_at: Any
    sheet_count: int
    accounts_affected: Optional[str] = None
    rows_imported: int
    status: str
    notes: Optional[str] = None


class AccountSimplePreviewOut(BaseModel):
    """Preview returned by POST /account (simple per-account template)."""
    import_id: str
    accounts_found: List[str]
    activities_total: int
    resources_total: int
    cloud_estate_rows: int
    ticket_data_rows: int
    warnings: List[str]
    can_commit: bool


class TicketPreviewOut(BaseModel):
    """Preview returned by POST /ticket-data (no DB writes yet)."""
    import_id: str
    type: str
    accounts_found: List[str]
    ticket_data_rows: int
    warnings: List[str]
    can_commit: bool


class TicketCommitOut(BaseModel):
    """Result returned by POST /ticket-data/{id}/confirm."""
    import_id: str
    ticket_rows_upserted: int
    warnings: List[str]


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.post("/excel", response_model=PreviewOut, status_code=status.HTTP_200_OK)
async def upload_excel(file: UploadFile = File(...)):
    """
    Parse an uploaded Excel workbook and return a preview.
    Nothing is written to the database at this point.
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
        preview = excel_importer.stage_import(file_bytes, file.filename)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Failed to parse workbook: {exc}") from exc

    return preview


@router.post("/excel/{import_id}/confirm", response_model=CommitOut, status_code=status.HTTP_200_OK)
def confirm_import(import_id: str, db: Session = Depends(get_db)):
    """
    Commit a previously staged import to the database.
    The import_id must have been returned by POST /excel.
    """
    staged = excel_importer.get_staged(import_id)
    if staged is None:
        raise HTTPException(
            status_code=404,
            detail=f"No staged import found for id '{import_id}'. "
                   "Either it was already committed or the server restarted.",
        )

    try:
        stats = excel_importer.commit_import(import_id, db)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Import commit failed: {exc}") from exc

    return stats


@router.get("/history", response_model=List[DataImportOut])
def import_history(db: Session = Depends(get_db)):
    """Return all import log rows, newest first."""
    return db.query(DataImport).order_by(DataImport.imported_at.desc()).all()


# ---------------------------------------------------------------------------
# Per-account simple import  (Account_<name>.xlsx template)
# ---------------------------------------------------------------------------

@router.post("/account", response_model=AccountSimplePreviewOut, status_code=status.HTTP_200_OK)
async def upload_account_simple(file: UploadFile = File(...)):
    """
    Parse a simple per-account Excel file (generated by GET /api/export/template/account).
    Returns a preview — nothing written to DB yet.
    """
    if not file.filename or not file.filename.lower().endswith((".xlsx", ".xls", ".xlsm")):
        raise HTTPException(status_code=400, detail="Only Excel files (.xlsx / .xls / .xlsm) are accepted.")

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    try:
        preview = excel_importer.stage_import(file_bytes, file.filename)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Failed to parse account file: {exc}") from exc

    if not preview.get("accounts_found"):
        raise HTTPException(
            status_code=422,
            detail="No account name detected. Make sure you used the template from Settings → Import → Download Template.",
        )

    return {
        "import_id": preview["import_id"],
        "accounts_found": preview["accounts_found"],
        "activities_total": preview["activities_total"],
        "resources_total": preview["resources_total"],
        "cloud_estate_rows": preview["cloud_estate_rows"],
        "ticket_data_rows": preview["ticket_data_rows"],
        "warnings": preview["warnings"],
        "can_commit": preview["can_commit"],
    }


@router.post("/account/{import_id}/confirm", response_model=CommitOut, status_code=status.HTTP_200_OK)
def confirm_account_simple(import_id: str, db: Session = Depends(get_db)):
    """Commit a staged per-account import."""
    staged = excel_importer.get_staged(import_id)
    if staged is None:
        raise HTTPException(
            status_code=404,
            detail=f"No staged import found for id '{import_id}'. "
                   "Either it was already committed or the server restarted.",
        )

    try:
        stats = excel_importer.commit_import(import_id, db)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Import commit failed: {exc}") from exc

    return stats


# ---------------------------------------------------------------------------
# Ticket-data-only import
# ---------------------------------------------------------------------------

@router.post("/ticket-data", response_model=TicketPreviewOut, status_code=status.HTTP_200_OK)
async def upload_ticket_data(file: UploadFile = File(...)):
    """
    Parse a ticket-data Excel file and return a preview.
    Accepts CIS_Ticket_Data_Template.xlsx format.
    Nothing is written to the database at this point.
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
        preview = excel_importer.stage_ticket_import(file_bytes, file.filename)
    except Exception as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Failed to parse ticket data workbook: {exc}",
        ) from exc

    return preview


@router.post(
    "/ticket-data/{import_id}/confirm",
    response_model=TicketCommitOut,
    status_code=status.HTTP_200_OK,
)
def confirm_ticket_import(import_id: str, db: Session = Depends(get_db)):
    """
    Commit a previously staged ticket-data import to the database.
    The import_id must have been returned by POST /ticket-data.
    """
    staged = excel_importer.get_staged(import_id)
    if staged is None:
        raise HTTPException(
            status_code=404,
            detail=f"No staged import found for id '{import_id}'. "
                   "Either it was already committed or the server restarted.",
        )

    try:
        stats = excel_importer.commit_ticket_import(import_id, db)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Ticket import commit failed: {exc}",
        ) from exc

    return stats
