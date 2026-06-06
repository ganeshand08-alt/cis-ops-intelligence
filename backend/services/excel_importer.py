"""
services/excel_importer.py — Multi-sheet Excel import pipeline for CIS Ops Intelligence.

Handles the workbook format:
  Sheet 0 — Summary
  Sheet 1 — Activity Matrix
  Sheet 2 — Resource Roster
  Sheet 3 — Cloud Estate
  Sheet 4 — Automation Catalogue
  Sheet 5 — Ticket Data (optional)
"""

from __future__ import annotations

import re
import uuid
import json
import logging
from typing import Any, Optional
from io import BytesIO

import openpyxl
from openpyxl.worksheet.worksheet import Worksheet

logger = logging.getLogger(__name__)

# In-memory store for staged (pre-confirm) imports
_STAGED: dict[str, dict] = {}

TICK_VALUES = {"✓", "✔", "x", "X", "TRUE", "True", "true", True, 1, "1", "yes", "Yes", "YES"}

HEADER_NOISE = {
    'vol/mo', 'effort(hrs)', 'effort', 'vol', 'practice avg',
    'practice avg vol/mo', 'practice avg effort(hrs)',
    'total', 'layer', 'resource type', 'coverage count',
}

def is_valid_account_name(name: str) -> bool:
    """Return True only for real account name strings (not column headers)."""
    if not name or len(str(name).strip()) < 2:
        return False
    return str(name).strip().lower() not in HEADER_NOISE


def normalize_account_name(name: str) -> str:
    """Normalize account name to canonical title-case form.

    Handles ALL-CAPS variants (APTIA -> Aptia) while preserving short
    all-caps names that are acronyms (HPS stays HPS).
    """
    s = str(name).strip()
    # If string is all-caps and longer than 3 chars, title-case it
    if s.isupper() and len(s) > 3:
        return s.title()
    return s

# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def _is_simple_account_format(wb) -> bool:
    """Return True if the workbook uses the simple per-account template format."""
    return "Account Info" in wb.sheetnames


def _is_simple_ticket_format(wb) -> bool:
    """Return True if the workbook uses the simple per-account ticket format.

    Simple format: first sheet, row 1 col A contains 'account' (case-insensitive).
    """
    ws = wb.worksheets[0] if wb.worksheets else None
    if not ws:
        return False
    cell_a1 = _str(_cell(ws, 1, 1)).lower().strip()
    return "account" in cell_a1


def stage_import(file_bytes: bytes, filename: str) -> dict:
    """
    Parse the workbook and store parsed data in memory keyed by import_id.
    Auto-detects simple per-account format vs. the full multi-sheet format.
    Returns a preview dict (no DB writes).
    """
    import_id = str(uuid.uuid4())
    wb = openpyxl.load_workbook(BytesIO(file_bytes), data_only=True)

    parsed = {
        "import_id": import_id,
        "filename": filename,
        "accounts": [],
        "activities": [],
        "resources": [],
        "cloud_estate": [],
        "automations": [],
        "ticket_data": [],
        "warnings": [],
    }

    sheet_names = wb.sheetnames
    logger.info("Workbook sheets: %s", sheet_names)

    if _is_simple_account_format(wb):
        # ---- Simple per-account template (4 named sheets) ----
        parsed["warnings"].append("Detected simple per-account template format.")
        try:
            _parse_account_simple(wb, parsed)
        except Exception as e:
            parsed["warnings"].append(f"Simple account parse error: {e}")
    else:
        # ---- Full multi-sheet overview format ----
        try:
            _parse_summary(wb, parsed, sheet_names)
        except Exception as e:
            parsed["warnings"].append(f"Sheet 0 (Summary) parse error: {e}")

        try:
            _parse_activity_matrix(wb, parsed, sheet_names)
        except Exception as e:
            parsed["warnings"].append(f"Sheet 1 (Activity Matrix) parse error: {e}")

        try:
            _parse_resource_roster(wb, parsed, sheet_names)
        except Exception as e:
            parsed["warnings"].append(f"Sheet 2 (Resource Roster) parse error: {e}")

        try:
            _parse_cloud_estate(wb, parsed, sheet_names)
        except Exception as e:
            parsed["warnings"].append(f"Sheet 3 (Cloud Estate) parse error: {e}")

        try:
            _parse_automations(wb, parsed, sheet_names)
        except Exception as e:
            parsed["warnings"].append(f"Sheet 4 (Automation Catalogue) parse error: {e}")

        if len(sheet_names) >= 6:
            try:
                _parse_ticket_data(wb, parsed, sheet_names)
            except Exception as e:
                parsed["warnings"].append(f"Sheet 5 (Ticket Data) parse error: {e}")
        else:
            parsed["warnings"].append("Sheet 5 (Ticket Data) not found — ticket data not imported.")

    # Build preview
    account_names_found = list({a["name"] for a in parsed["accounts"] if a.get("name")})
    # Merge account names from activity/resource/estate/ticket (may have extras)
    for r in parsed["resources"]:
        n = r.get("account_name")
        if n and n not in account_names_found:
            account_names_found.append(n)

    preview = {
        "import_id": import_id,
        "accounts_found": account_names_found,
        "activities_total": len(parsed["activities"]),
        "resources_total": len(parsed["resources"]),
        "cloud_estate_rows": len(parsed["cloud_estate"]),
        "automations_total": len(parsed["automations"]),
        "ticket_data_rows": len(parsed["ticket_data"]),
        "warnings": parsed["warnings"],
        "can_commit": True,
    }

    _STAGED[import_id] = parsed
    return preview


def commit_import(import_id: str, db) -> dict:
    """
    Write all staged data to the database. Returns a summary of rows written.
    """
    if import_id not in _STAGED:
        raise KeyError(f"No staged import found for id '{import_id}'")

    parsed = _STAGED[import_id]

    try:
        from models import (
            Account, ActivityCategory, Activity, AccountActivityScope,
            Resource, CloudResourceType, CloudEstate,
            AutomationType, Automation,
            TicketType, TicketData, DataImport,
        )
    except ImportError as e:
        raise RuntimeError(f"Model import failed: {e}")

    stats = {
        "accounts_created": 0,
        "accounts_updated": 0,
        "activities_created": 0,
        "activities_updated": 0,
        "scope_rows_upserted": 0,
        "resources_created": 0,
        "resources_updated": 0,
        "cloud_estate_upserted": 0,
        "automations_created": 0,
        "automations_updated": 0,
        "ticket_rows_upserted": 0,
        "warnings": list(parsed["warnings"]),
    }

    # ------------------------------------------------------------------ #
    # 1. Accounts
    # ------------------------------------------------------------------ #
    account_id_map: dict[str, int] = {}

    for acct_data in parsed["accounts"]:
        name = acct_data.get("name", "").strip()
        if not name:
            continue
        existing = db.query(Account).filter(Account.name == name).first()
        if existing:
            # Update fields that are present
            for field in ("status", "cloud_primary", "contract_type", "notes"):
                val = acct_data.get(field)
                if val is not None:
                    setattr(existing, field, val)
            db.flush()
            account_id_map[name] = existing.id
            stats["accounts_updated"] += 1
        else:
            new_acct = Account(
                name=name,
                status=_valid_enum(acct_data.get("status"), ["Active", "Inactive", "Prospect"], "Active"),
                cloud_primary=_valid_enum(acct_data.get("cloud_primary"), ["AWS", "Azure", "Both"], "AWS"),
                contract_type=_valid_enum(acct_data.get("contract_type"), ["Full Ops", "Build + Ops", "Monitoring Only"], "Full Ops"),
                notes=acct_data.get("notes"),
            )
            db.add(new_acct)
            db.flush()
            account_id_map[name] = new_acct.id
            stats["accounts_created"] += 1

    # Ensure any account names found in other sheets are also in DB
    all_acct_names = {a["name"] for a in parsed["accounts"] if a.get("name")}
    for r in parsed["resources"]:
        all_acct_names.add(r.get("account_name", ""))
    for ce in parsed["cloud_estate"]:
        all_acct_names.add(ce.get("account_name", ""))
    for td in parsed["ticket_data"]:
        all_acct_names.add(td.get("account_name", ""))

    for name in all_acct_names:
        if not name or name in account_id_map:
            continue
        if not is_valid_account_name(name):
            continue
        existing = db.query(Account).filter(Account.name == name).first()
        if existing:
            account_id_map[name] = existing.id
        else:
            new_acct = Account(
                name=name, status="Active", cloud_primary="AWS",
                contract_type="Full Ops",
            )
            db.add(new_acct)
            db.flush()
            account_id_map[name] = new_acct.id
            stats["accounts_created"] += 1

    # ------------------------------------------------------------------ #
    # 2. Activities + scope
    # ------------------------------------------------------------------ #
    category_id_map: dict[str, int] = {}
    activity_id_map: dict[str, int] = {}  # keyed by name

    for act_data in parsed["activities"]:
        cat_name = act_data.get("category", "General")
        if not cat_name:
            cat_name = "General"

        # Get or create category
        if cat_name not in category_id_map:
            cat = db.query(ActivityCategory).filter(ActivityCategory.name == cat_name).first()
            if not cat:
                cat = ActivityCategory(name=cat_name, sort_order=len(category_id_map))
                db.add(cat)
                db.flush()
            category_id_map[cat_name] = cat.id

        cat_id = category_id_map[cat_name]
        act_name = act_data.get("name", "").strip()
        if not act_name:
            continue

        complexity = _valid_enum(act_data.get("complexity"), ["L1", "L2", "L3", "SME"], "L2")

        # Upsert activity by name
        act = db.query(Activity).filter(Activity.name == act_name).first()
        if act:
            act.category_id = cat_id
            act.complexity = complexity
            db.flush()
            stats["activities_updated"] += 1
        else:
            act = Activity(
                category_id=cat_id,
                name=act_name,
                complexity=complexity,
                sort_order=act_data.get("sort_order", 0),
            )
            db.add(act)
            db.flush()
            stats["activities_created"] += 1

        activity_id_map[act_name] = act.id

        # Upsert scope rows
        for acct_name, in_scope in act_data.get("scope_by_account", {}).items():
            acct_id = account_id_map.get(acct_name)
            if not acct_id:
                continue
            scope = (
                db.query(AccountActivityScope)
                .filter(
                    AccountActivityScope.account_id == acct_id,
                    AccountActivityScope.activity_id == act.id,
                )
                .first()
            )
            if scope:
                scope.in_scope = bool(in_scope)
            else:
                scope = AccountActivityScope(
                    account_id=acct_id,
                    activity_id=act.id,
                    in_scope=bool(in_scope),
                )
                db.add(scope)
            stats["scope_rows_upserted"] += 1

    # ------------------------------------------------------------------ #
    # 3. Resources
    # ------------------------------------------------------------------ #
    for res_data in parsed["resources"]:
        acct_name = res_data.get("account_name", "").strip()
        acct_id = account_id_map.get(acct_name)
        if not acct_id:
            stats["warnings"].append(f"Resource '{res_data.get('name')}': account '{acct_name}' not found — skipped.")
            continue

        res_name = res_data.get("name", "").strip()
        if not res_name:
            continue

        existing = (
            db.query(Resource)
            .filter(Resource.account_id == acct_id, Resource.name == res_name)
            .first()
        )
        if existing:
            for field in ("band", "tenure_years", "allocation_fte", "primary_skill",
                          "secondary_skill", "track", "is_customer_side"):
                val = res_data.get(field)
                if val is not None:
                    setattr(existing, field, val)
            stats["resources_updated"] += 1
        else:
            r = Resource(
                account_id=acct_id,
                name=res_name,
                band=res_data.get("band", "Unknown"),
                tenure_years=res_data.get("tenure_years"),
                allocation_fte=float(res_data.get("allocation_fte", 1.0)),
                primary_skill=res_data.get("primary_skill", ""),
                secondary_skill=res_data.get("secondary_skill"),
                track=res_data.get("track"),
                is_customer_side=bool(res_data.get("is_customer_side", False)),
            )
            db.add(r)
            stats["resources_created"] += 1

    # ------------------------------------------------------------------ #
    # 4. Cloud Estate
    # ------------------------------------------------------------------ #
    for ce_data in parsed["cloud_estate"]:
        acct_name = ce_data.get("account_name", "").strip()
        acct_id = account_id_map.get(acct_name)
        if not acct_id:
            continue

        rt_name = ce_data.get("resource_type", "").strip()
        if not rt_name:
            continue

        cloud_layer = _valid_enum(ce_data.get("cloud_layer"), ["AWS", "Azure", "GCP"], "AWS")
        rt = db.query(CloudResourceType).filter(CloudResourceType.name == rt_name).first()
        if not rt:
            rt = CloudResourceType(
                name=rt_name,
                cloud_layer=cloud_layer,
                sort_order=ce_data.get("sort_order", 0),
            )
            db.add(rt)
            db.flush()

        entry = (
            db.query(CloudEstate)
            .filter(
                CloudEstate.account_id == acct_id,
                CloudEstate.resource_type_id == rt.id,
            )
            .first()
        )
        qty = int(ce_data.get("quantity", 0) or 0)
        if entry:
            entry.quantity = qty
        else:
            entry = CloudEstate(
                account_id=acct_id,
                resource_type_id=rt.id,
                quantity=qty,
            )
            db.add(entry)
        stats["cloud_estate_upserted"] += 1

    # ------------------------------------------------------------------ #
    # 5. Automations
    # ------------------------------------------------------------------ #
    type_id_map: dict[str, int] = {}
    for auto_data in parsed["automations"]:
        type_name = auto_data.get("type_name", "AI")
        if type_name not in type_id_map:
            at = db.query(AutomationType).filter(AutomationType.name == type_name).first()
            if not at:
                at = AutomationType(name=type_name, color="#7C3AED")
                db.add(at)
                db.flush()
            type_id_map[type_name] = at.id

        auto_name = auto_data.get("name", "").strip()
        if not auto_name:
            continue

        origin_id = account_id_map.get(auto_data.get("origin_account", ""))
        existing = db.query(Automation).filter(Automation.name == auto_name).first()
        if existing:
            existing.domain = auto_data.get("domain") or existing.domain
            existing.tool_tech = auto_data.get("tool_tech") or existing.tool_tech
            existing.status = _valid_enum(auto_data.get("status"), ["Live", "In Build", "Planned", "Retired"], existing.status)
            existing.automation_type_id = type_id_map[type_name]
            existing.description = auto_data.get("description") or existing.description
            if origin_id:
                existing.origin_account_id = origin_id
            stats["automations_updated"] += 1
        else:
            auto = Automation(
                name=auto_name,
                domain=auto_data.get("domain"),
                origin_account_id=origin_id,
                tool_tech=auto_data.get("tool_tech"),
                status=_valid_enum(auto_data.get("status"), ["Live", "In Build", "Planned", "Retired"], "Planned"),
                automation_type_id=type_id_map[type_name],
                description=auto_data.get("description"),
            )
            db.add(auto)
            stats["automations_created"] += 1

    # ------------------------------------------------------------------ #
    # 6. Ticket Data
    # ------------------------------------------------------------------ #
    for td_data in parsed["ticket_data"]:
        acct_name = td_data.get("account_name", "").strip()
        acct_id = account_id_map.get(acct_name)
        if not acct_id:
            continue

        tt_name = td_data.get("ticket_type_name", "").strip()
        if not tt_name:
            continue

        tt = db.query(TicketType).filter(TicketType.name == tt_name).first()
        if not tt:
            tt = TicketType(
                name=tt_name,
                category=_valid_enum(td_data.get("category"), ["Incident", "Change", "Service Request", "Problem", "Other"], "Other"),
                sort_order=td_data.get("sort_order", 0),
            )
            db.add(tt)
            db.flush()

        existing = (
            db.query(TicketData)
            .filter(
                TicketData.account_id == acct_id,
                TicketData.ticket_type_id == tt.id,
            )
            .first()
        )
        if existing:
            existing.volume_per_month = float(td_data.get("volume_per_month", 0) or 0)
            existing.effort_hrs = float(td_data.get("effort_hrs", 0) or 0)
        else:
            db.add(TicketData(
                account_id=acct_id,
                ticket_type_id=tt.id,
                volume_per_month=float(td_data.get("volume_per_month", 0) or 0),
                effort_hrs=float(td_data.get("effort_hrs", 0) or 0),
            ))
        stats["ticket_rows_upserted"] += 1

    # ------------------------------------------------------------------ #
    # 7. Log import
    # ------------------------------------------------------------------ #
    log = DataImport(
        filename=parsed["filename"],
        sheet_count=6 if parsed["ticket_data"] else 5,
        accounts_affected=json.dumps(list(account_id_map.keys())),
        rows_imported=(
            stats["activities_created"] + stats["activities_updated"] +
            stats["resources_created"] + stats["resources_updated"] +
            stats["cloud_estate_upserted"] + stats["automations_created"] +
            stats["automations_updated"] + stats["ticket_rows_upserted"]
        ),
        status="success" if not stats["warnings"] else "partial",
        notes="; ".join(stats["warnings"]) if stats["warnings"] else None,
    )
    db.add(log)

    db.commit()

    # Remove from staging
    del _STAGED[import_id]

    stats["import_id"] = import_id
    stats["accounts_in_db"] = list(account_id_map.keys())
    return stats


def get_staged(import_id: str) -> Optional[dict]:
    return _STAGED.get(import_id)


def list_staged_ids() -> list[str]:
    return list(_STAGED.keys())


# ---------------------------------------------------------------------------
# Sheet parsers
# ---------------------------------------------------------------------------

def _cell(ws: Worksheet, row: int, col: int) -> Any:
    """Safe cell value fetch (1-indexed)."""
    try:
        return ws.cell(row=row, column=col).value
    except Exception:
        return None


def _str(val: Any) -> str:
    if val is None:
        return ""
    return str(val).strip()


def _valid_enum(value: Any, choices: list[str], default: str) -> str:
    v = _str(value)
    if v in choices:
        return v
    # Case-insensitive match
    for c in choices:
        if c.lower() == v.lower():
            return c
    return default


def _is_tick(val: Any) -> bool:
    if val is None:
        return False
    if val in TICK_VALUES:
        return True
    if isinstance(val, str):
        stripped = val.strip()
        return stripped in TICK_VALUES or stripped in {"✓", "✔"}
    return False


def _get_sheet(wb, sheet_names: list[str], index: int, aliases: list[str]) -> Optional[Worksheet]:
    """Get sheet by index or by name alias."""
    if index < len(sheet_names):
        return wb[sheet_names[index]]
    for alias in aliases:
        for name in sheet_names:
            if alias.lower() in name.lower():
                return wb[name]
    return None


def _parse_summary(wb, parsed: dict, sheet_names: list[str]) -> None:
    """Sheet 0: Extract account names and high-level metadata.

    Account names live in row 4 (cols 2, 6) and row 12 (cols 2, 6).
    Rows below those contain metric labels — do NOT pick those up as accounts.
    """
    ws = _get_sheet(wb, sheet_names, 0, ["summary", "overview"])
    if not ws:
        parsed["warnings"].append("Sheet 0 (Summary) not found.")
        return

    accounts_seen: set[str] = set()

    METRIC_LABELS = {
        'allocated fte', 'activities in scope', 'cloud resources',
        'resources / fte', 'automations live | replicable',
        'automations live', 'replicable',
    }

    # Account names are in the "title" rows (4 and 12), specific columns
    account_name_rows = [4, 12]
    account_name_cols = [2, 3, 4, 5, 6, 7, 8]

    for r in account_name_rows:
        for c in account_name_cols:
            val = _str(_cell(ws, r, c))
            if not val:
                continue
            if val.lower() in METRIC_LABELS:
                continue
            if not is_valid_account_name(val):
                continue
            if val.lower().startswith("account"):
                continue
            if "/" in val or "|" in val:
                continue
            canonical = normalize_account_name(val)
            if canonical in accounts_seen:
                continue
            accounts_seen.add(canonical)
            parsed["accounts"].append({
                "name": canonical,
                "status": "Active",
                "cloud_primary": "AWS",
                "contract_type": "Full Ops",
                "notes": None,
            })

    # Also scan rows 28-32 col C for status
    for r in range(28, 35):
        val = _str(_cell(ws, r, 3))
        if val in ("Active", "Inactive", "Prospect") and parsed["accounts"]:
            parsed["accounts"][0]["status"] = val


def _parse_activity_matrix(wb, parsed: dict, sheet_names: list[str]) -> None:
    """Sheet 1: Activity Matrix."""
    ws = _get_sheet(wb, sheet_names, 1, ["activity", "matrix"])
    if not ws:
        parsed["warnings"].append("Sheet 1 (Activity Matrix) not found.")
        return

    max_col = ws.max_column or 20
    max_row = ws.max_row or 200

    # Row 4 = header row
    header_row = 4
    headers = {}
    account_cols: dict[int, str] = {}

    for c in range(1, max_col + 1):
        val = _str(_cell(ws, header_row, c))
        if not val:
            continue
        col_lower = val.lower()
        if col_lower in ("id", "#"):
            headers["id"] = c
        elif "category" in col_lower:
            headers["category"] = c
        elif "activity" in col_lower or "name" in col_lower:
            headers["name"] = c
        elif "complexity" in col_lower or "level" in col_lower:
            headers["complexity"] = c
        elif c > 4:
            # Assume it's an account column
            account_cols[c] = normalize_account_name(val)

    # Fallback column positions if headers not found
    if "id" not in headers:
        headers["id"] = 1
    if "category" not in headers:
        headers["category"] = 2
    if "name" not in headers:
        headers["name"] = 3
    if "complexity" not in headers:
        headers["complexity"] = 4

    sort_idx = 0
    for r in range(header_row + 1, max_row + 1):
        name_val = _str(_cell(ws, r, headers["name"]))
        if not name_val:
            continue

        cat_val = _str(_cell(ws, r, headers["category"])) or "General"
        complexity_raw = _str(_cell(ws, r, headers["complexity"]))
        complexity = _valid_enum(complexity_raw, ["L1", "L2", "L3", "SME"], "L2")

        scope_by_account: dict[str, bool] = {}
        for col, acct_name in account_cols.items():
            tick = _cell(ws, r, col)
            scope_by_account[acct_name] = _is_tick(tick)

        parsed["activities"].append({
            "name": name_val,
            "category": cat_val,
            "complexity": complexity,
            "scope_by_account": scope_by_account,
            "sort_order": sort_idx,
        })
        sort_idx += 1


def _parse_resource_roster(wb, parsed: dict, sheet_names: list[str]) -> None:
    """Sheet 2: Resource Roster."""
    ws = _get_sheet(wb, sheet_names, 2, ["resource", "roster", "team"])
    if not ws:
        parsed["warnings"].append("Sheet 2 (Resource Roster) not found.")
        return

    max_col = ws.max_column or 15
    max_row = ws.max_row or 200

    # Row 5 = header row
    header_row = 5
    headers: dict[str, int] = {}
    for c in range(1, max_col + 1):
        val = _str(_cell(ws, header_row, c)).lower()
        if not val:
            continue
        if "name" in val and "account" not in val and "primary" not in val and "secondary" not in val:
            headers.setdefault("name", c)
        elif "account" in val:
            headers["account"] = c
        elif "band" in val or "grade" in val or "level" in val:
            headers.setdefault("band", c)
        elif "tenure" in val or "year" in val:
            headers.setdefault("tenure", c)
        elif "allocation" in val or "fte" in val:
            headers.setdefault("allocation", c)
        elif "primary" in val and ("skill" in val or "role" in val):
            headers.setdefault("primary_skill", c)
        elif "secondary" in val:
            headers.setdefault("secondary_skill", c)
        elif "track" in val:
            headers.setdefault("track", c)
        elif "customer" in val or "client" in val:
            headers.setdefault("customer_side", c)

    for r in range(header_row + 1, max_row + 1):
        name_val = _str(_cell(ws, r, headers.get("name", 2)))
        if not name_val:
            continue

        account_name = normalize_account_name(_str(_cell(ws, r, headers.get("account", 3))))

        def _float(col_key: str, default=None):
            col = headers.get(col_key)
            if col is None:
                return default
            val = _cell(ws, r, col)
            if val is None:
                return default
            try:
                return float(val)
            except (TypeError, ValueError):
                return default

        is_cust = False
        cust_col = headers.get("customer_side")
        if cust_col:
            is_cust = _is_tick(_cell(ws, r, cust_col))

        parsed["resources"].append({
            "name": name_val,
            "account_name": account_name,
            "band": _str(_cell(ws, r, headers.get("band", 4))) or "Unknown",
            "tenure_years": _float("tenure"),
            "allocation_fte": _float("allocation", 1.0),
            "primary_skill": _str(_cell(ws, r, headers.get("primary_skill", 5))) or "",
            "secondary_skill": _str(_cell(ws, r, headers.get("secondary_skill", 6))) or None,
            "track": _str(_cell(ws, r, headers.get("track", 7))) or None,
            "is_customer_side": is_cust,
        })


def _parse_cloud_estate(wb, parsed: dict, sheet_names: list[str]) -> None:
    """Sheet 3: Cloud Estate."""
    ws = _get_sheet(wb, sheet_names, 3, ["cloud", "estate", "infrastructure"])
    if not ws:
        parsed["warnings"].append("Sheet 3 (Cloud Estate) not found.")
        return

    max_col = ws.max_column or 15
    max_row = ws.max_row or 50

    # Row 4 = header row
    header_row = 4
    layer_col = 1
    resource_type_col = 2
    account_cols: dict[int, str] = {}

    for c in range(3, max_col + 1):
        val = _str(_cell(ws, header_row, c))
        if val and is_valid_account_name(val) and 'total' not in val.lower():
            account_cols[c] = normalize_account_name(val)

    sort_idx = 0
    current_layer = "AWS"
    for r in range(header_row + 2, max_row + 1):
        layer_val = _str(_cell(ws, r, layer_col))
        rt_val = _str(_cell(ws, r, resource_type_col))

        if layer_val:
            # May be a section header row
            if layer_val.upper() in ("AWS", "AZURE", "GCP"):
                current_layer = layer_val.upper()
        if not rt_val:
            continue

        for col, acct_name in account_cols.items():
            qty_raw = _cell(ws, r, col)
            try:
                qty = int(float(qty_raw)) if qty_raw is not None else 0
            except (TypeError, ValueError):
                qty = 0

            parsed["cloud_estate"].append({
                "account_name": acct_name,
                "resource_type": rt_val,
                "cloud_layer": current_layer,
                "quantity": qty,
                "sort_order": sort_idx,
            })
        sort_idx += 1


def _parse_automations(wb, parsed: dict, sheet_names: list[str]) -> None:
    """Sheet 4: Automation Catalogue."""
    ws = _get_sheet(wb, sheet_names, 4, ["automation", "catalogue", "catalog"])
    if not ws:
        parsed["warnings"].append("Sheet 4 (Automation Catalogue) not found.")
        return

    max_col = ws.max_column or 12
    max_row = ws.max_row or 100

    header_row = 4
    headers: dict[str, int] = {}
    for c in range(1, max_col + 1):
        val = _str(_cell(ws, header_row, c)).lower()
        if not val:
            continue
        if "name" in val and "type" not in val and "account" not in val:
            headers.setdefault("name", c)
        elif "domain" in val or "area" in val:
            headers.setdefault("domain", c)
        elif "account" in val or "origin" in val:
            headers.setdefault("origin_account", c)
        elif "tool" in val or "tech" in val:
            headers.setdefault("tool_tech", c)
        elif "status" in val:
            headers.setdefault("status", c)
        elif "type" in val:
            headers.setdefault("type", c)
        elif "description" in val or "desc" in val or "notes" in val:
            headers.setdefault("description", c)

    for r in range(header_row + 1, max_row + 1):
        name_val = _str(_cell(ws, r, headers.get("name", 2)))
        if not name_val:
            continue

        type_raw = _str(_cell(ws, r, headers.get("type", 3)))
        type_name = _valid_enum(type_raw, ["AI", "Infracode", "ClientMade"], "AI")
        status_raw = _str(_cell(ws, r, headers.get("status", 5)))

        parsed["automations"].append({
            "name": name_val,
            "domain": _str(_cell(ws, r, headers.get("domain", 2))) or None,
            "origin_account": _str(_cell(ws, r, headers.get("origin_account", 4))) or None,
            "tool_tech": _str(_cell(ws, r, headers.get("tool_tech", 6))) or None,
            "status": _valid_enum(status_raw, ["Live", "In Build", "Planned", "Retired"], "Planned"),
            "type_name": type_name,
            "description": _str(_cell(ws, r, headers.get("description", 7))) or None,
        })


# ---------------------------------------------------------------------------
# Ticket-data-only import (separate upload from the main overview file)
# ---------------------------------------------------------------------------

def stage_ticket_import(file_bytes: bytes, filename: str) -> dict:
    """
    Parse a ticket-data-only Excel file and stage it for confirmation.

    Accepts two formats:
      - Simple (new): Row 1 col A = "Account Name", row 3 = column headers
      - Wide (legacy): Row 4 header: Ticket Type | AccountName — Vol/Mo | AccountName — Effort(hrs) | …
    Returns a preview dict (no DB writes).
    """
    import_id = str(uuid.uuid4())
    wb = openpyxl.load_workbook(BytesIO(file_bytes), data_only=True)
    sheet_names = wb.sheetnames

    parsed: dict = {
        "import_id": import_id,
        "filename": filename,
        "ticket_data": [],
        "warnings": [],
    }

    try:
        if _is_simple_ticket_format(wb):
            parsed["warnings"].append("Detected simple per-account ticket format.")
            _parse_ticket_simple(wb, parsed)
        else:
            _parse_ticket_data(wb, parsed, sheet_names)
    except Exception as e:
        parsed["warnings"].append(f"Ticket data parse error: {e}")

    account_names = sorted({
        td["account_name"]
        for td in parsed["ticket_data"]
        if td.get("account_name")
    })

    preview = {
        "import_id": import_id,
        "type": "ticket_data",
        "accounts_found": account_names,
        "ticket_data_rows": len(parsed["ticket_data"]),
        "warnings": parsed["warnings"],
        "can_commit": len(parsed["ticket_data"]) > 0,
    }

    _STAGED[import_id] = {"type": "ticket_data", **parsed}
    return preview


def commit_ticket_import(import_id: str, db) -> dict:
    """Write staged ticket data to the database."""
    if import_id not in _STAGED:
        raise KeyError(f"No staged import found for id '{import_id}'")

    parsed = _STAGED[import_id]

    try:
        from models import Account, TicketType, TicketData, DataImport
    except ImportError as e:
        raise RuntimeError(f"Model import failed: {e}")

    stats: dict = {
        "import_id": import_id,
        "ticket_rows_upserted": 0,
        "warnings": list(parsed.get("warnings", [])),
    }

    # Build account name → id map from existing DB rows
    all_accounts = db.query(Account).all()
    account_id_map: dict[str, int] = {a.name: a.id for a in all_accounts}

    for td_data in parsed.get("ticket_data", []):
        acct_name = td_data.get("account_name", "").strip()
        acct_id = account_id_map.get(acct_name)
        if not acct_id:
            stats["warnings"].append(
                f"Account '{acct_name}' not found in DB — skipped. "
                "Import the main operations file first."
            )
            continue

        tt_name = td_data.get("ticket_type_name", "").strip()
        if not tt_name:
            continue

        tt = db.query(TicketType).filter(TicketType.name == tt_name).first()
        if not tt:
            tt = TicketType(
                name=tt_name,
                category=_valid_enum(
                    td_data.get("category"),
                    ["Incident", "Change", "Service Request", "Problem", "Other"],
                    "Other",
                ),
                sort_order=td_data.get("sort_order", 0),
            )
            db.add(tt)
            db.flush()

        existing = (
            db.query(TicketData)
            .filter(
                TicketData.account_id == acct_id,
                TicketData.ticket_type_id == tt.id,
            )
            .first()
        )
        if existing:
            existing.volume_per_month = float(td_data.get("volume_per_month", 0) or 0)
            existing.effort_hrs = float(td_data.get("effort_hrs", 0) or 0)
        else:
            db.add(
                TicketData(
                    account_id=acct_id,
                    ticket_type_id=tt.id,
                    volume_per_month=float(td_data.get("volume_per_month", 0) or 0),
                    effort_hrs=float(td_data.get("effort_hrs", 0) or 0),
                )
            )
        stats["ticket_rows_upserted"] += 1

    # Log the import
    affected = sorted({
        td.get("account_name", "")
        for td in parsed.get("ticket_data", [])
        if td.get("account_name")
    })
    log = DataImport(
        filename=parsed["filename"],
        sheet_count=1,
        accounts_affected=json.dumps(affected),
        rows_imported=stats["ticket_rows_upserted"],
        status="success" if not stats["warnings"] else "partial",
        notes="; ".join(stats["warnings"]) if stats["warnings"] else None,
    )
    db.add(log)
    db.commit()

    del _STAGED[import_id]
    return stats


def _parse_ticket_data(wb, parsed: dict, sheet_names: list[str]) -> None:
    """Sheet 5: Ticket Data.

    Row 4 header format: ['Ticket Type', 'AccountName — Vol/Mo', 'AccountName — Effort(hrs)', ...]
    We parse account names from the "AccountName — Vol/Mo" pattern, pair Vol/Mo with Effort(hrs),
    and skip 'Practice Avg' summary columns.
    """
    ws = _get_sheet(wb, sheet_names, 5, ["ticket", "volume", "service"])
    if not ws:
        parsed["warnings"].append("Sheet 5 (Ticket Data) not found.")
        return

    max_col = ws.max_column or 20
    max_row = ws.max_row or 30

    header_row = 4
    ticket_type_col = 1

    # Parse header row to detect account Vol/Mo + Effort(hrs) column pairs
    # Pattern: "{AccountName} — Vol/Mo" and "{AccountName} — Effort(hrs)"
    # or "{AccountName} - Vol/Mo" (dash variant)
    vol_cols: dict[str, int] = {}   # account_name -> col index
    effort_cols: dict[str, int] = {}  # account_name -> col index

    for c in range(2, max_col + 1):
        raw_header = _str(_cell(ws, header_row, c))
        if not raw_header:
            continue

        # Match patterns like "Aptia — Vol/Mo" or "HPS - Effort(hrs)"
        m = re.match(r'^(.+?)\s*[—\-–]\s*(Vol/Mo|Effort\(hrs\)|Effort \(hrs\))$', raw_header, re.IGNORECASE)
        if m:
            acct_name = normalize_account_name(m.group(1).strip())
            col_type = m.group(2).strip().lower()

            # Skip practice avg and other summary columns
            if not is_valid_account_name(acct_name):
                continue
            if 'practice' in acct_name.lower() or 'avg' in acct_name.lower():
                continue

            if 'vol' in col_type:
                vol_cols[acct_name] = c
            elif 'effort' in col_type:
                effort_cols[acct_name] = c
        else:
            # Fallback: if it's a plain column not matching the pattern and is valid,
            # treat it as a Vol/Mo column (for simpler sheet layouts)
            if is_valid_account_name(raw_header) and 'practice' not in raw_header.lower():
                vol_cols[raw_header] = c

    if not vol_cols:
        parsed["warnings"].append("Sheet 5 (Ticket Data): no account columns detected in header row 4.")
        return

    sort_idx = 0
    for r in range(header_row + 1, max_row + 1):
        tt_name = _str(_cell(ws, r, ticket_type_col))
        if not tt_name:
            continue

        for acct_name, vol_col in vol_cols.items():
            vol_raw = _cell(ws, r, vol_col)
            try:
                volume = float(vol_raw) if vol_raw is not None else 0.0
            except (TypeError, ValueError):
                volume = 0.0

            effort_col = effort_cols.get(acct_name)
            if effort_col:
                effort_raw = _cell(ws, r, effort_col)
                try:
                    effort = float(effort_raw) if effort_raw is not None else 1.0
                except (TypeError, ValueError):
                    effort = 1.0
            else:
                effort = 1.0

            parsed["ticket_data"].append({
                "account_name": acct_name,
                "ticket_type_name": tt_name,
                "category": "Other",
                "volume_per_month": volume,
                "effort_hrs": effort,
                "sort_order": sort_idx,
            })
        sort_idx += 1


# ---------------------------------------------------------------------------
# Simple per-account format parsers (generated by /api/export/template/*)
# ---------------------------------------------------------------------------

def _parse_ticket_simple(wb, parsed: dict) -> None:
    """Parse the simple per-account ticket template.

    Format:
      Row 1: Account Name | <account_name>
      Row 3: Ticket Type | Category | Volume / Month | Effort (hrs)
      Row 4+: data rows
    """
    ws = wb.worksheets[0]
    account_name = _str(_cell(ws, 1, 2)).strip()
    if not account_name:
        parsed["warnings"].append(
            "Simple ticket format: no account name found in row 1, column B. "
            "Make sure the file was downloaded from the template and not modified."
        )
        return

    max_row = ws.max_row or 200
    for r in range(4, max_row + 1):
        tt_name = _str(_cell(ws, r, 1))
        if not tt_name:
            continue
        # Skip hint/note rows
        if tt_name.lower().startswith(("band option", "status option", "cloud", "contract")):
            continue

        category_raw = _str(_cell(ws, r, 2)) or "Other"
        try:
            volume = float(_cell(ws, r, 3) or 0)
        except (TypeError, ValueError):
            volume = 0.0
        try:
            effort = float(_cell(ws, r, 4) or 1.0)
        except (TypeError, ValueError):
            effort = 1.0

        parsed["ticket_data"].append({
            "account_name": account_name,
            "ticket_type_name": tt_name,
            "category": _valid_enum(category_raw,
                                    ["Incident", "Change", "Service Request", "Problem", "Other"],
                                    "Other"),
            "volume_per_month": volume,
            "effort_hrs": effort,
            "sort_order": r - 4,
        })


def _parse_account_simple(wb, parsed: dict) -> None:
    """Parse the simple per-account operations template (4 named sheets).

    Sheets expected: Account Info, Cloud Estate, Resources, Activity Scope.
    """
    # ---- Sheet: Account Info ----
    ws_ai = wb["Account Info"]
    account_name = _str(_cell(ws_ai, 2, 1)).strip()
    if not account_name or account_name.lower().startswith("enter account"):
        parsed["warnings"].append(
            "Account Info sheet: no account name found in row 2, column A."
        )
        return

    parsed["accounts"].append({
        "name": account_name,
        "status": _valid_enum(_str(_cell(ws_ai, 2, 2)), ["Active", "Inactive", "Prospect"], "Active"),
        "cloud_primary": _valid_enum(_str(_cell(ws_ai, 2, 3)), ["AWS", "Azure", "Both"], "AWS"),
        "contract_type": _valid_enum(_str(_cell(ws_ai, 2, 4)),
                                     ["Full Ops", "Build + Ops", "Monitoring Only"], "Full Ops"),
        "notes": _str(_cell(ws_ai, 2, 5)) or None,
    })

    # ---- Sheet: Cloud Estate ----
    if "Cloud Estate" in wb.sheetnames:
        ws_ce = wb["Cloud Estate"]
        for r in range(2, (ws_ce.max_row or 100) + 1):
            rt_name = _str(_cell(ws_ce, r, 1))
            if not rt_name or rt_name.lower().startswith("cloud option"):
                continue
            cloud_raw = _str(_cell(ws_ce, r, 2)) or "AWS"
            try:
                qty = int(float(_cell(ws_ce, r, 3) or 0))
            except (TypeError, ValueError):
                qty = 0
            parsed["cloud_estate"].append({
                "account_name": account_name,
                "resource_type": rt_name,
                "cloud_layer": _valid_enum(cloud_raw, ["AWS", "Azure", "GCP"], "AWS"),
                "quantity": qty,
            })

    # ---- Sheet: Resources ----
    if "Resources" in wb.sheetnames:
        ws_r = wb["Resources"]
        for r in range(2, (ws_r.max_row or 100) + 1):
            name = _str(_cell(ws_r, r, 1))
            if not name or name.lower().startswith(("band option", "is customer")):
                continue
            try:
                fte = float(_cell(ws_r, r, 3) or 1.0)
            except (TypeError, ValueError):
                fte = 1.0
            try:
                tenure_val = _cell(ws_r, r, 7)
                tenure = float(tenure_val) if tenure_val is not None and str(tenure_val).strip() else None
            except (TypeError, ValueError):
                tenure = None
            parsed["resources"].append({
                "account_name": account_name,
                "name": name,
                "band": _str(_cell(ws_r, r, 2)) or "Unknown",
                "allocation_fte": fte,
                "primary_skill": _str(_cell(ws_r, r, 4)) or "",
                "secondary_skill": _str(_cell(ws_r, r, 5)) or None,
                "track": _str(_cell(ws_r, r, 6)) or None,
                "tenure_years": tenure,
                "is_customer_side": _is_tick(_cell(ws_r, r, 8)),
            })

    # ---- Sheet: Activity Scope ----
    if "Activity Scope" in wb.sheetnames:
        ws_a = wb["Activity Scope"]
        for r in range(2, (ws_a.max_row or 500) + 1):
            act_name = _str(_cell(ws_a, r, 1))
            if not act_name or act_name.lower().startswith(("complexity option", "in scope")):
                continue
            category = _str(_cell(ws_a, r, 2)) or "General"
            complexity_raw = _str(_cell(ws_a, r, 3)) or "L2"
            in_scope_raw = _str(_cell(ws_a, r, 4))
            in_scope = in_scope_raw.strip().lower() in ("yes", "1", "true", "✓", "✔") \
                if in_scope_raw else False

            existing = next((a for a in parsed["activities"] if a["name"] == act_name), None)
            if existing:
                existing["scope_by_account"][account_name] = in_scope
            else:
                parsed["activities"].append({
                    "name": act_name,
                    "category": category,
                    "complexity": _valid_enum(complexity_raw, ["L1", "L2", "L3", "SME"], "L2"),
                    "scope_by_account": {account_name: in_scope},
                    "sort_order": r - 2,
                })
