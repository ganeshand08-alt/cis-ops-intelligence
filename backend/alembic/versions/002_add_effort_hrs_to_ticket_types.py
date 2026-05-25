"""002 — Add effort_hrs to ticket_types

Revision ID: 002
Revises: 001
Create Date: 2026-05-25
"""

from alembic import op
import sqlalchemy as sa

revision = "002"
down_revision = "001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "ticket_types",
        sa.Column("effort_hrs", sa.Float(), nullable=False, server_default="1.0"),
    )


def downgrade() -> None:
    op.drop_column("ticket_types", "effort_hrs")
