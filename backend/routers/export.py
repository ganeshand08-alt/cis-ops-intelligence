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
