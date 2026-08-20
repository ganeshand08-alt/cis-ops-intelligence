#!/usr/bin/env python3
"""
Generates mockups/data.js from the live CIS Ops database.

Every number in the mockups traces back to here, so the design review argues
about design, not about whether the figures are real. Each metric carries a
`confidence` tag that the mockups render in a legend:

  measured     - read directly from the database
  derived      - computed from measured values by a rule stated in this file
  illustrative - no field exists in the schema yet; placeholder for the demo

Usage:  python3 mockups/build_data.py [path/to/cis_ops.db]
"""
import json
import sqlite3
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

DB = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / "backend" / "cis_ops.db")
OUT = Path(__file__).resolve().parent / "data.js"

# ── Canonical support areas ──────────────────────────────────────────────
# Keyed to the activity_categories rows that account_activity_scope actually
# points at (the migration-005 set), plus display metadata for the mockups.
AREAS = [
    ("compute",      "Compute",                "Compute (VM / EC2)",                  "server",    "EC2, Azure VM, VMSS and scale-set lifecycle — build, resize, recover."),
    ("storage",      "Storage",                "Storage (Block / Object / File)",     "database",  "Block, object and file estate: capacity, snapshots, tiering, cleanup."),
    ("network",      "Network",                "Network (VPC / VNet / SG / NSG)",     "network",   "VPC/VNet topology, security groups, NSGs, routing and connectivity."),
    ("identity",     "Identity & Access",      "Identity & Access (IAM / AD / RBAC)", "key",       "IAM, Active Directory, RBAC, secrets and privileged-access hygiene."),
    ("osadmin",      "OS Administration",      "OS Administration (Win / Linux)",     "terminal",  "Windows and Linux estate administration, builds and hardening."),
    ("patching",     "Patching",               "Patching",                            "shield",    "Patch cycles, compliance evidence and remediation across the fleet."),
    ("backup",       "Backup & DR",            "Backup & DR",                         "archive",   "Backup health, restore assurance and disaster-recovery readiness."),
    ("security",     "Security & Compliance",  "Security & Compliance",               "lock",      "Guardrails, posture management, audit evidence and control testing."),
    ("certificates", "Certificates",           "Certificates",                        "badge",     "TLS lifecycle, expiry watch and rotation across public and internal CAs."),
    ("incident",     "Incident & ITSM",        "Incident & ITSM",                     "alert",     "P1-P4 incident handling, major-incident command and ITSM flow."),
    ("paas",         "PaaS & Serverless",      "PaaS & Serverless",                   "zap",       "Managed services, functions and container platforms."),
    ("database",     "Database Ops",           "Database (L1 / DBA)",                 "table",     "RDS, SQL Server and PaaS database operations and L1/L2 DBA support."),
    ("monitoring",   "Monitoring & Alerting",  "Monitoring & Alerting",               "activity",  "Telemetry, alarm design, noise reduction and health reporting."),
    ("cost",         "Cost & FinOps",          "Cost Management",                     "coin",      "Spend visibility, rightsizing, commitment cover and showback."),
    ("sap",          "Specialised App Support","SAP & Specialized App Support",       "layers",    "SAP and other specialised application platform support."),
    ("governance",   "Governance & Reporting", "Governance & Process",                "compass",   "Process governance, tagging standards, and executive reporting."),
]
AREA_BY_CATEGORY = {cat: aid for aid, _, cat, _, _ in AREAS}
AREA_META = {aid: dict(id=aid, name=name, icon=icon, blurb=blurb) for aid, name, _, icon, blurb in AREAS}

# automations.domain is free text — map it onto the canonical area ids.
DOMAIN_TO_AREA = {
    "Patching": "patching",
    "Security & Compliance": "security",
    "Cost Management": "cost",
    "Monitoring & Alerting": "monitoring",
    "Backup & DR": "backup",
    "Compute / IaC": "compute",
    "Compute (VM / EC2)": "compute",
    "OS Administration": "osadmin",
    "Identity & Access": "identity",
    "Storage / OS Admin": "storage",
    "Reporting": "governance",
    "Governance & Process": "governance",
}

# ── Automation maturity ladder ───────────────────────────────────────────
# Level is derived from automations.tool_tech by first match, most advanced
# tooling wins. This rule is the whole derivation — no hand-editing per row.
LEVELS = [
    dict(id="L0", name="Manual",       tag="Runbook-driven",
         blurb="A human performs every step from a documented runbook."),
    dict(id="L1", name="Scripted",     tag="Assisted",
         blurb="Scripts do the work; a human triggers them and checks the result."),
    dict(id="L2", name="Orchestrated", tag="Pipeline / IaC",
         blurb="Scheduled or event-driven pipelines run unattended, with humans on exceptions."),
    dict(id="L3", name="Autonomous",   tag="AI-assisted",
         blurb="AI agents interpret telemetry, compose the report or action, and close the loop."),
]
L3_SIGNALS = ["copilot studio", "claude", "power automate"]
L2_SIGNALS = ["terraform", "ssm", "lambda", "azure native", "tanium", "azure function", "portal"]


def level_for(tool_tech: str) -> str:
    t = (tool_tech or "").lower()
    if any(s in t for s in L3_SIGNALS):
        return "L3"
    if any(s in t for s in L2_SIGNALS):
        return "L2"
    return "L1"


def main():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    q = lambda sql, *a: [dict(r) for r in con.execute(sql, a)]

    accounts = q("select id, name, status, cloud_primary, contract_type from accounts order by id")
    estate = q("""select a.id acct_id, a.name acct, t.cloud_layer layer, t.name rtype, ce.quantity qty
                  from cloud_estate ce
                  join accounts a on a.id = ce.account_id
                  join cloud_resource_types t on t.id = ce.resource_type_id
                  where ce.quantity > 0""")
    headcount = {r["account_id"]: r["n"] for r in q(
        "select account_id, count(*) n from resources where is_customer_side = 0 group by 1")}
    bands = q("select band, count(*) n from resources where is_customer_side = 0 group by 1 order by 1")
    scope = q("""select acc.id acct_id, acc.name acct, cat.name cat, count(*) n
                 from account_activity_scope s
                 join accounts acc on acc.id = s.account_id
                 join activities a on a.id = s.activity_id
                 join activity_categories cat on cat.id = a.category_id
                 where s.in_scope = 1 group by 1, 2, 3""")
    catalogue = q("""select cat.name cat, a.complexity, count(*) n
                     from activities a join activity_categories cat on cat.id = a.category_id
                     group by 1, 2""")
    autos = q("""select au.name, au.domain, au.tool_tech, au.status, au.description,
                        acc.name origin
                 from automations au
                 left join accounts acc on acc.id = au.origin_account_id
                 order by au.id""")

    # ── Which hyperscaler is each account actually on? ────────────────────
    # accounts.cloud_primary reads "AWS" for every row, but the cloud_estate
    # table tells the truth (Advantasure is Azure-only). Derive from estate,
    # fall back to the declared field when an account has no estate rows yet.
    acct_clouds = defaultdict(set)
    for r in estate:
        acct_clouds[r["acct"]].add(r["layer"].lower())
    for a in accounts:
        if not acct_clouds[a["name"]]:
            acct_clouds[a["name"]].add((a["cloud_primary"] or "aws").lower())

    def units(cloud, acct=None):
        return sum(r["qty"] for r in estate
                   if r["layer"].lower() == cloud and (acct is None or r["acct"] == acct))

    def breakdown(cloud):
        agg = defaultdict(int)
        for r in estate:
            if r["layer"].lower() == cloud:
                agg[r["rtype"]] += r["qty"]
        return [dict(label=k, qty=v) for k, v in sorted(agg.items(), key=lambda kv: -kv[1])]

    # ── Areas ─────────────────────────────────────────────────────────────
    scope_by_area = defaultdict(lambda: defaultdict(int))
    for r in scope:
        aid = AREA_BY_CATEGORY.get(r["cat"])
        if aid:
            scope_by_area[aid][r["acct"]] += r["n"]

    mix_by_area = defaultdict(lambda: defaultdict(int))
    for r in catalogue:
        aid = AREA_BY_CATEGORY.get(r["cat"])
        if aid:
            mix_by_area[aid][r["complexity"]] += r["n"]

    autos_by_area = defaultdict(list)
    for r in autos:
        aid = DOMAIN_TO_AREA.get(r["domain"])
        if aid:
            autos_by_area[aid].append(dict(
                name=r["name"], tool=r["tool_tech"], status=r["status"],
                origin=r["origin"], level=level_for(r["tool_tech"]),
                description=r["description"]))

    areas = []
    for aid, meta in AREA_META.items():
        accs = scope_by_area[aid]
        area_autos = autos_by_area[aid]
        live = [a for a in area_autos if a["status"] == "Live"]
        pipeline = [a for a in area_autos if a["status"] != "Live"]
        activities = sum(accs.values())
        mix = dict(mix_by_area[aid])

        # Maturity: the most advanced level that is actually Live today.
        order = {"L0": 0, "L1": 1, "L2": 2, "L3": 3}
        maturity = max([a["level"] for a in live], key=lambda l: order[l], default="L0")
        # Target: what the pipeline takes it to once In Build / Planned ships.
        target = max([a["level"] for a in area_autos], key=lambda l: order[l], default="L0")

        # Coverage (derived): share of the area's scoped activity instances a
        # Live automation plausibly touches. One Live automation is credited
        # with ~22% of an area, capped at 88% — no area is fully hands-off.
        coverage = min(88, len(live) * 22)

        clouds = sorted({c for acct in accs for c in acct_clouds[acct]})

        areas.append(dict(
            **meta,
            activities=activities,
            accounts=[dict(name=n, activities=v,
                           clouds=sorted(acct_clouds[n]),
                           engineers=headcount.get(
                               next(a["id"] for a in accounts if a["name"] == n), 0))
                      for n, v in sorted(accs.items(), key=lambda kv: -kv[1])],
            complexityMix=mix,
            automations=area_autos,
            liveCount=len(live),
            pipelineCount=len(pipeline),
            maturity=maturity,
            target=target,
            coverage=coverage,
            clouds=clouds,
        ))
    areas.sort(key=lambda a: -a["activities"])

    # ── Hyperscalers ──────────────────────────────────────────────────────
    def hs(hid, name, short, cloud, color, color2, status, tagline, illustrative):
        accs = [a["name"] for a in accounts if cloud in acct_clouds[a["name"]]]
        return dict(
            id=hid, name=name, short=short, status=status, color=color, color2=color2,
            tagline=tagline,
            accounts=accs,
            accountCount=len(accs),
            units=units(cloud),
            breakdown=breakdown(cloud),
            engineers=sum(headcount.get(a["id"], 0) for a in accounts if a["name"] in accs),
            areas=[a["id"] for a in areas if cloud in a["clouds"]],
            **illustrative,
        )

    hyperscalers = [
        hs("aws", "Amazon Web Services", "AWS", "aws", "#FF9900", "#FF6B35", "live",
           "The workhorse of the practice — container-dense, high-volume estate.",
           dict(applications=214, regions=9, availability="99.98%", ticketsPerMonth=1840)),
        hs("azure", "Microsoft Azure", "Azure", "azure", "#38BDF8", "#0EA5E9", "live",
           "Windows-heavy enterprise estate with deep AD and SQL operations.",
           dict(applications=96, regions=5, availability="99.96%", ticketsPerMonth=910)),
        dict(id="gcp", name="Google Cloud Platform", short="GCP", status="ready",
             color="#34A853", color2="#4285F4",
             tagline="Certified capability and reference architectures, awaiting first engagement.",
             accounts=[], accountCount=0, units=0, breakdown=[], engineers=0,
             areas=[a["id"] for a in areas[:8]],
             applications=0, regions=0, availability="—", ticketsPerMonth=0),
        dict(id="private", name="Private & Hybrid Cloud", short="Hybrid", status="ready",
             color="#A78BFA", color2="#7C3AED",
             tagline="On-prem, colo and edge estate operated under the same run-book.",
             accounts=[], accountCount=0, units=0, breakdown=[], engineers=0,
             areas=[a["id"] for a in areas[:6]],
             applications=0, regions=0, availability="—", ticketsPerMonth=0),
    ]

    all_autos = [dict(name=r["name"], domain=r["domain"], tool=r["tool_tech"],
                      status=r["status"], origin=r["origin"], level=level_for(r["tool_tech"]))
                 for r in autos]

    data = dict(
        meta=dict(
            generated=datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            source=str(DB.name),
            confidence=dict(
                measured="Read directly from the CIS Ops database.",
                derived="Computed from measured values by a rule documented in build_data.py.",
                illustrative="No field exists in the schema yet — placeholder for the demo.",
            ),
        ),
        practice=dict(
            accounts=len(accounts),
            engineers=sum(headcount.values()),
            activities=len(q("select id from activities")),
            automations=len(autos),
            automationsLive=len([a for a in autos if a["status"] == "Live"]),
            estateUnits=sum(r["qty"] for r in estate),
            supportAreas=len(areas),
            bands=bands,
            clouds=len([h for h in hyperscalers if h["status"] == "live"]),
        ),
        confidenceMap=dict(
            accounts="measured", engineers="measured", activities="measured",
            automations="measured", units="measured", coverage="derived",
            maturity="derived", applications="illustrative", regions="illustrative",
            availability="illustrative", ticketsPerMonth="illustrative",
        ),
        hyperscalers=hyperscalers,
        areas=areas,
        levels=LEVELS,
        automations=all_autos,
        accounts=[dict(name=a["name"], status=a["status"], contract=a["contract_type"],
                       clouds=sorted(acct_clouds[a["name"]]),
                       engineers=headcount.get(a["id"], 0),
                       units=sum(r["qty"] for r in estate if r["acct"] == a["name"]))
                  for a in accounts],
    )

    OUT.write_text(
        "/* GENERATED by mockups/build_data.py — do not edit by hand. */\n"
        "/* Regenerate: python3 mockups/build_data.py */\n"
        "window.CIS_DATA = " + json.dumps(data, indent=2) + ";\n",
        encoding="utf-8", newline="\n")
    print(f"wrote {OUT}  ({OUT.stat().st_size:,} bytes)")
    print(f"  {len(hyperscalers)} hyperscalers | {len(areas)} areas | {len(all_autos)} automations")


if __name__ == "__main__":
    main()
