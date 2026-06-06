"""005 — Replace ticket types with P1-P4 priority structure

Revision ID: 005
Revises: 004
"""
import sqlalchemy as sa
from alembic import op

revision = "005"
down_revision = "004"
branch_labels = None
depends_on = None

NEW_TICKET_TYPES = [
    # (name, category, sort_order, effort_hrs)
    ("Incident - P1",             "Incident",        10,  4.0),
    ("Incident - P2",             "Incident",        20,  2.0),
    ("Incident - P3",             "Incident",        30,  1.0),
    ("Incident - P4",             "Incident",        40,  0.5),
    ("Service Request",           "Service Request", 50,  0.5),
    ("Change Request",            "Change",          60,  1.0),
    ("Problem",                   "Problem",         70,  3.0),
    ("Access / IAM",              "Other",           80,  0.5),
    ("Patching",                  "Other",           90,  1.0),
    ("Monitoring Alert",          "Other",          100,  0.25),
    ("Security Event",            "Other",          110,  2.0),
    ("Backup / Recovery",         "Other",          120,  0.5),
    ("Network / Connectivity",    "Other",          130,  1.0),
    ("Capacity / Performance",    "Other",          140,  1.5),
    ("Onboarding / Offboarding",  "Other",          150,  2.0),
]


def upgrade() -> None:
    conn = op.get_bind()
    conn.execute(sa.text("DELETE FROM ticket_data"))
    conn.execute(sa.text("DELETE FROM ticket_types"))
    for name, category, sort_order, effort_hrs in NEW_TICKET_TYPES:
        conn.execute(
            sa.text(
                "INSERT INTO ticket_types (name, category, sort_order, effort_hrs) "
                "VALUES (:name, :category, :sort_order, :effort_hrs)"
            ),
            {"name": name, "category": category, "sort_order": sort_order, "effort_hrs": effort_hrs},
        )


def downgrade() -> None:
    pass
