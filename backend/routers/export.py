"""
routers/export.py — Excel export endpoint for CIS Ops Intelligence.

Mount point: /api/export
Endpoint  : GET /excel

Generates a multi-sheet workbook that mirrors the import format so the
file can be re-imported without modification.
"""

from __future__ import annotations

import io
import logging
from collections import defaultdict
from datetime import date
from typing import Optional

import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from database import get_db
from models import (
    Account,
    Activity,
    ActivityCategory,
    AccountActivityScope,
    Resource,
    CloudResourceType,
    CloudEstate,
    Automation,
    AutomationType,
    TicketType,
    TicketData,
)

logger = logging.getLogger(__name__)

router = APIRouter()

# ---------------------------------------------------------------------------
# Styling constants
# ---------------------------------------------------------------------------

_HEADER_BG = "0B2545"          # navy fill
_HEADER_FONT_COLOR = "FFFFFF"  # white text
_MAX_COL_WIDTH = 60


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _apply_header_style(ws, row: int = 1) -> None:
    """Bold navy header on the given row; freeze pane below it."""
    fill = PatternFill("solid", fgColor=_HEADER_BG)
    font = Font(bold=True, color=_HEADER_FONT_COLOR)
    align = Alignment(vertical="center", wrap_text=False)

    for cell in ws[row]:
        cell.fill = fill
        cell.font = font
        cell.alignment = align

    ws.freeze_panes = ws.cell(row=row + 1, column=1)


def _auto_width(ws) -> None:
    """Estimate column widths from content; cap at _MAX_COL_WIDTH."""
    for col_cells in ws.columns:
        max_len = 0
        col_letter = get_column_letter(col_cells[0].column)
        for cell in col_cells:
            try:
                cell_len = len(str(cell.value)) if cell.value is not None else 0
                if cell_len > max_len:
                    max_len = cell_len
            except Exception:
                pass
        # Add a small padding
        adjusted = min(max_len + 2, _MAX_COL_WIDTH)
        ws.column_dimensions[col_letter].width = max(adjusted, 8)


def _parse_account_ids(raw: Optional[str]) -> Optional[list[int]]:
    """Return list of ints from a comma-separated string, or None if empty."""
    if not raw or not raw.strip():
        return None
    ids = []
    for part in raw.split(","):
        part = part.strip()
        if part.isdigit():
            ids.append(int(part))
    return ids if ids else None


# ---------------------------------------------------------------------------
# Sheet builders
# ---------------------------------------------------------------------------

def _build_summary(wb: openpyxl.Workbook, accounts: list[Account]) -> None:
    """Sheet 1 — Summary: one row per account."""
    ws = wb.create_sheet("Summary")
    headers = [
        "Account Name", "Status", "Cloud Primary", "Industry",
        "Region", "Contract Value", "Total FTE", "Active Resources", "Notes",
    ]
    ws.append(headers)
    _apply_header_style(ws, row=1)

    for acct in accounts:
        # Compute FTE and active resource count from loaded relationships
        total_fte = sum(
            r.allocation_fte for r in acct.resources if not r.is_customer_side
        )
        active_resources = sum(1 for r in acct.resources if not r.is_customer_side)

        ws.append([
            acct.name,
            acct.status,
            acct.cloud_primary,
            None,           # Industry — not in model yet
            None,           # Region — not in model yet
            None,           # Contract Value — not in model yet
            round(total_fte, 2),
            active_resources,
            acct.notes,
        ])

    _auto_width(ws)


def _build_activity_matrix(
    wb: openpyxl.Workbook,
    accounts: list[Account],
    activities: list[Activity],
    scope_set: set[tuple[int, int]],
) -> None:
    """Sheet 2 — Activity Matrix: activities × accounts."""
    ws = wb.create_sheet("Activity Matrix")
    account_names = [a.name for a in accounts]

    # Header row
    ws.append(["Activity", "Category", "Complexity"] + account_names)
    _apply_header_style(ws, row=1)

    for act in activities:
        cat_name = act.category.name if act.category else ""
        row = [act.name, cat_name, act.complexity]
        for acct in accounts:
            row.append("✓" if (acct.id, act.id) in scope_set else "")
        ws.append(row)

    _auto_width(ws)


def _build_resource_roster(
    wb: openpyxl.Workbook,
    resources: list[Resource],
) -> None:
    """Sheet 3 — Resource Roster: one row per resource."""
    ws = wb.create_sheet("Resource Roster")
    headers = [
        "Name", "Band", "Allocation FTE", "Primary Skill",
        "Secondary Skill", "Track", "Tenure (Years)",
        "Is Customer Side", "Account",
    ]
    ws.append(headers)
    _apply_header_style(ws, row=1)

    for res in resources:
        acct_name = res.account.name if res.account else ""
        ws.append([
            res.name,
            res.band,
            res.allocation_fte,
            res.primary_skill,
            res.secondary_skill or "",
            res.track or "",
            res.tenure_years if res.tenure_years is not None else "",
            "Yes" if res.is_customer_side else "No",
            acct_name,
        ])

    _auto_width(ws)


def _build_cloud_estate(
    wb: openpyxl.Workbook,
    estate_rows: list[CloudEstate],
) -> None:
    """Sheet 4 — Cloud Estate: one row per (account, resource_type) where qty > 0."""
    ws = wb.create_sheet("Cloud Estate")
    headers = ["Account", "Resource Type", "Cloud", "Quantity"]
    ws.append(headers)
    _apply_header_style(ws, row=1)

    for entry in estate_rows:
        acct_name = entry.account.name if entry.account else ""
        rt_name = entry.resource_type.name if entry.resource_type else ""
        cloud = entry.resource_type.cloud_layer if entry.resource_type else ""
        ws.append([acct_name, rt_name, cloud, entry.quantity])

    _auto_width(ws)


def _build_automation_catalogue(
    wb: openpyxl.Workbook,
    automations: list[Automation],
    accounts: list[Account],
) -> None:
    """Sheet 5 — Automation Catalogue: one row per automation."""
    ws = wb.create_sheet("Automation Catalogue")
    headers = ["Name", "Domain", "Tool/Tech", "Status", "Type", "Applicable Accounts"]
    ws.append(headers)
    _apply_header_style(ws, row=1)

    # Build a map of account_id -> name for the full account list
    account_name_map = {a.id: a.name for a in accounts}

    for auto in automations:
        type_name = auto.automation_type.name if auto.automation_type else ""

        # Collect account names where this automation applies.
        # The model links automations to accounts via origin_account_id and
        # activity_links → account_activity_scope. For the export we surface
        # the union of:
        #   1. The origin account (if set)
        #   2. Accounts that have at least one linked activity in-scope
        applicable_ids: set[int] = set()
        if auto.origin_account_id and auto.origin_account_id in account_name_map:
            applicable_ids.add(auto.origin_account_id)
        for link in auto.activity_links:
            for scope in link.activity.account_scope:
                if scope.in_scope and scope.account_id in account_name_map:
                    applicable_ids.add(scope.account_id)

        applicable_names = ", ".join(
            sorted(account_name_map[aid] for aid in applicable_ids if aid in account_name_map)
        )

        ws.append([
            auto.name,
            auto.domain or "",
            auto.tool_tech or "",
            auto.status,
            type_name,
            applicable_names,
        ])

    _auto_width(ws)


# ---------------------------------------------------------------------------
# Data loader
# ---------------------------------------------------------------------------

def _load_export_data(db: Session, account_ids: Optional[list[int]]):
    """Fetch all data required for the export in one pass."""

    # Accounts
    q = db.query(Account)
    if account_ids:
        q = q.filter(Account.id.in_(account_ids))
    accounts: list[Account] = q.order_by(Account.name).all()

    filtered_ids = [a.id for a in accounts]

    # Activities ordered by category sort_order, then activity sort_order
    activities: list[Activity] = (
        db.query(Activity)
        .join(ActivityCategory, Activity.category_id == ActivityCategory.id)
        .order_by(ActivityCategory.sort_order, Activity.sort_order, Activity.id)
        .all()
    )

    # Scope rows — only for the filtered accounts, all activities
    scope_rows = (
        db.query(AccountActivityScope)
        .filter(
            AccountActivityScope.account_id.in_(filtered_ids),
            AccountActivityScope.in_scope == True,
        )
        .all()
    )
    scope_set: set[tuple[int, int]] = {
        (s.account_id, s.activity_id) for s in scope_rows
    }

    # Resources — sorted by account name, then resource name
    resources: list[Resource] = (
        db.query(Resource)
        .join(Account, Resource.account_id == Account.id)
        .filter(Resource.account_id.in_(filtered_ids))
        .order_by(Account.name, Resource.name)
        .all()
    )

    # Cloud estate — quantity > 0, sorted by account name then resource type name
    estate_rows: list[CloudEstate] = (
        db.query(CloudEstate)
        .join(Account, CloudEstate.account_id == Account.id)
        .join(CloudResourceType, CloudEstate.resource_type_id == CloudResourceType.id)
        .filter(
            CloudEstate.account_id.in_(filtered_ids),
            CloudEstate.quantity > 0,
        )
        .order_by(Account.name, CloudResourceType.name)
        .all()
    )

    # Automations — all, ordered by name
    automations: list[Automation] = (
        db.query(Automation)
        .order_by(Automation.name)
        .all()
    )

    return accounts, activities, scope_set, resources, estate_rows, automations


# ---------------------------------------------------------------------------
# Endpoint
# ---------------------------------------------------------------------------

@router.get("/excel")
def export_excel(
    account_ids: Optional[str] = Query(
        default=None,
        description="Comma-separated account IDs to export. Omit for all accounts.",
    ),
    db: Session = Depends(get_db),
):
    """
    Export CIS Operations data as a multi-sheet Excel workbook.

    Query params:
      - account_ids: optional comma-separated list of account IDs (e.g. 1,2,3)

    Returns an .xlsx file with 5 sheets mirroring the import format.
    """
    parsed_ids = _parse_account_ids(account_ids)

    accounts, activities, scope_set, resources, estate_rows, automations = (
        _load_export_data(db, parsed_ids)
    )

    if not accounts:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="No accounts found for the given filter.")

    # Build workbook — remove the default empty sheet
    wb = openpyxl.Workbook()
    default_sheet = wb.active
    if default_sheet is not None:
        wb.remove(default_sheet)

    _build_summary(wb, accounts)
    _build_activity_matrix(wb, accounts, activities, scope_set)
    _build_resource_roster(wb, resources)
    _build_cloud_estate(wb, estate_rows)
    _build_automation_catalogue(wb, automations, accounts)

    # Serialise to bytes
    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)

    today = date.today().strftime("%Y-%m-%d")
    filename = f"CIS_Operations_Export_{today}.xlsx"
    content_type = (
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )

    logger.info(
        "Excel export: %d accounts, %d activities, %d resources, "
        "%d cloud rows, %d automations → %s",
        len(accounts), len(activities), len(resources),
        len(estate_rows), len(automations), filename,
    )

    return StreamingResponse(
        buffer,
        media_type=content_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ---------------------------------------------------------------------------
# Template helpers
# ---------------------------------------------------------------------------

_HINT_COLOR = "888888"
_XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _hint(ws, row: int, col: int, text: str) -> None:
    cell = ws.cell(row=row, column=col, value=text)
    cell.font = Font(color=_HINT_COLOR, italic=True)


def _stream_wb(wb: openpyxl.Workbook, filename: str) -> StreamingResponse:
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type=_XLSX_MIME,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _safe_name(name: str) -> str:
    return name.replace(" ", "_").replace("/", "-") if name else "Template"


# ---------------------------------------------------------------------------
# GET /api/export/template/tickets
# ---------------------------------------------------------------------------

@router.get("/template/tickets")
def download_ticket_template(
    account_id: Optional[int] = Query(default=None, description="Pre-fill with existing data for this account"),
    db: Session = Depends(get_db),
):
    """
    Download a simple per-account ticket data template.

    Format:
      Row 1 : Account Name | <account_name>
      Row 3 : Ticket Type | Category | Volume / Month | Effort (hrs)
      Row 4+: data rows (pre-filled if account_id given, else example rows)
    """
    account_name = ""
    existing: dict[str, dict] = {}

    if account_id:
        acct = db.query(Account).filter(Account.id == account_id).first()
        if acct:
            account_name = acct.name
            rows = (
                db.query(TicketData)
                .filter(TicketData.account_id == account_id)
                .join(TicketType, TicketData.ticket_type_id == TicketType.id)
                .order_by(TicketType.sort_order, TicketType.name)
                .all()
            )
            for row in rows:
                tt = row.ticket_type
                if tt:
                    existing[tt.name] = {
                        "category": tt.category,
                        "volume": row.volume_per_month,
                        "effort": row.effort_hrs,
                    }

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Ticket Data"

    # Row 1: account label
    ws.cell(row=1, column=1, value="Account Name").font = Font(bold=True)
    ws.cell(row=1, column=2, value=account_name)

    # Row 3: column headers
    for i, h in enumerate(["Ticket Type", "Category", "Volume / Month", "Effort (hrs)"], 1):
        c = ws.cell(row=3, column=i, value=h)
        c.fill = PatternFill("solid", fgColor=_HEADER_BG)
        c.font = Font(bold=True, color=_HEADER_FONT_COLOR)
        c.alignment = Alignment(vertical="center")
    ws.freeze_panes = "A4"

    row_idx = 4
    if existing:
        for tt_name, vals in existing.items():
            ws.cell(row=row_idx, column=1, value=tt_name)
            ws.cell(row=row_idx, column=2, value=vals["category"])
            ws.cell(row=row_idx, column=3, value=vals["volume"])
            ws.cell(row=row_idx, column=4, value=vals["effort"])
            row_idx += 1
    else:
        # Use all known ticket types if any, else show examples
        all_tts = db.query(TicketType).order_by(TicketType.sort_order, TicketType.name).all()
        if all_tts:
            for tt in all_tts:
                ws.cell(row=row_idx, column=1, value=tt.name)
                ws.cell(row=row_idx, column=2, value=tt.category)
                ws.cell(row=row_idx, column=3, value=0)
                ws.cell(row=row_idx, column=4, value=1.0)
                row_idx += 1
        else:
            for ex in [
                ("Incident — P1", "Incident", 0, 2.0),
                ("Incident — P2", "Incident", 0, 1.5),
                ("Incident — P3", "Incident", 0, 1.0),
                ("Change Request", "Change", 0, 1.0),
                ("Service Request", "Service Request", 0, 0.5),
            ]:
                ws.cell(row=row_idx, column=1, value=ex[0])
                ws.cell(row=row_idx, column=2, value=ex[1])
                ws.cell(row=row_idx, column=3, value=ex[2])
                ws.cell(row=row_idx, column=4, value=ex[3])
                row_idx += 1

    _auto_width(ws)

    filename = f"Ticket_Data_{_safe_name(account_name) or 'Template'}.xlsx"
    return _stream_wb(wb, filename)


# ---------------------------------------------------------------------------
# GET /api/export/template/account
# ---------------------------------------------------------------------------

@router.get("/template/account")
def download_account_template(
    account_id: Optional[int] = Query(default=None, description="Pre-fill with existing data for this account"),
    db: Session = Depends(get_db),
):
    """
    Download a simple per-account operations template with 4 sheets:
      1. Account Info  — account name, status, cloud, contract type
      2. Cloud Estate  — resource type, cloud, quantity
      3. Resources     — team member roster
      4. Activity Scope — all activities with in-scope Yes/No column

    Pre-fills all sheets when account_id is supplied.
    """
    account: Optional[Account] = None
    if account_id:
        account = db.query(Account).filter(Account.id == account_id).first()

    wb = openpyxl.Workbook()
    default_ws = wb.active
    if default_ws is not None:
        wb.remove(default_ws)

    _tpl_account_info(wb, account)
    _tpl_cloud_estate(wb, account, db)
    _tpl_resources(wb, account)
    _tpl_activity_scope(wb, account, db)

    safe = _safe_name(account.name if account else "New_Account")
    return _stream_wb(wb, f"Account_{safe}.xlsx")


def _tpl_account_info(wb: openpyxl.Workbook, account: Optional[Account]) -> None:
    ws = wb.create_sheet("Account Info")
    headers = ["Account Name", "Status", "Cloud Primary", "Contract Type", "Notes"]
    ws.append(headers)
    _apply_header_style(ws, row=1)

    if account:
        ws.append([account.name, account.status, account.cloud_primary,
                   account.contract_type, account.notes or ""])
    else:
        ws.append(["Enter Account Name", "Active", "AWS", "Full Ops", ""])

    # Hint rows
    _hint(ws, 4, 1, "Status options: Active, Inactive, Prospect")
    _hint(ws, 5, 1, "Cloud Primary options: AWS, Azure, Both")
    _hint(ws, 6, 1, "Contract Type options: Full Ops, Build + Ops, Monitoring Only")
    _auto_width(ws)


def _tpl_cloud_estate(wb: openpyxl.Workbook, account: Optional[Account], db) -> None:
    ws = wb.create_sheet("Cloud Estate")
    ws.append(["Resource Type", "Cloud", "Quantity"])
    _apply_header_style(ws, row=1)

    if account:
        rows = (
            db.query(CloudEstate)
            .join(CloudResourceType, CloudEstate.resource_type_id == CloudResourceType.id)
            .filter(CloudEstate.account_id == account.id)
            .order_by(CloudResourceType.cloud_layer, CloudResourceType.name)
            .all()
        )
        for row in rows:
            rt = row.resource_type
            ws.append([rt.name if rt else "", rt.cloud_layer if rt else "", row.quantity])
    else:
        for ex in [("EC2", "AWS", 0), ("ECS", "AWS", 0), ("RDS", "AWS", 0),
                   ("S3", "AWS", 0), ("Azure VM", "Azure", 0), ("Azure SQL", "Azure", 0)]:
            ws.append(list(ex))

    _hint(ws, ws.max_row + 2, 1, "Cloud options: AWS, Azure, GCP")
    _auto_width(ws)


def _tpl_resources(wb: openpyxl.Workbook, account: Optional[Account]) -> None:
    ws = wb.create_sheet("Resources")
    ws.append(["Name", "Band", "Allocation FTE", "Primary Skill",
               "Secondary Skill", "Track", "Tenure (Years)", "Is Customer Side"])
    _apply_header_style(ws, row=1)

    if account:
        for res in account.resources:
            ws.append([
                res.name, res.band, res.allocation_fte,
                res.primary_skill or "", res.secondary_skill or "",
                res.track or "",
                res.tenure_years if res.tenure_years is not None else "",
                "Yes" if res.is_customer_side else "No",
            ])
    else:
        ws.append(["John Smith", "B2", 1.0, "Cloud Operations", "", "Operations", 3, "No"])

    _hint(ws, ws.max_row + 2, 1, "Band options: A1, A2, A3, B1, B2, B3")
    _hint(ws, ws.max_row + 1, 1, "Is Customer Side: Yes or No")
    _auto_width(ws)


def _tpl_activity_scope(wb: openpyxl.Workbook, account: Optional[Account], db) -> None:
    ws = wb.create_sheet("Activity Scope")
    ws.append(["Activity Name", "Category", "Complexity", "In Scope (Yes/No)"])
    _apply_header_style(ws, row=1)

    activities = (
        db.query(Activity)
        .join(ActivityCategory, Activity.category_id == ActivityCategory.id)
        .order_by(ActivityCategory.sort_order, Activity.sort_order, Activity.id)
        .all()
    )

    scope_set: set[int] = set()
    if account:
        scope_rows = (
            db.query(AccountActivityScope)
            .filter(
                AccountActivityScope.account_id == account.id,
                AccountActivityScope.in_scope == True,
            )
            .all()
        )
        scope_set = {s.activity_id for s in scope_rows}

    for act in activities:
        in_scope = "Yes" if act.id in scope_set else "No"
        cat_name = act.category.name if act.category else ""
        ws.append([act.name, cat_name, act.complexity, in_scope])

    if not activities:
        ws.append(["Patch Management", "Security", "L2", "Yes"])

    _hint(ws, ws.max_row + 2, 1, "Complexity options: L1, L2, L3, SME")
    _hint(ws, ws.max_row + 1, 1, "In Scope: Yes or No")
    _auto_width(ws)
