"""006 — Add support model fields to accounts table

Revision ID: 006
Revises: 005
"""
import sqlalchemy as sa
from alembic import op

revision = "006"
down_revision = "005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("accounts") as batch_op:
        batch_op.add_column(sa.Column("support_model", sa.String(10), nullable=True))
        batch_op.add_column(sa.Column("noc_in_scope", sa.Boolean(), nullable=True))
        batch_op.add_column(sa.Column("has_project_activities", sa.Boolean(), nullable=True))
        batch_op.add_column(sa.Column("team_model", sa.String(20), nullable=True))
        batch_op.add_column(sa.Column("monthly_revenue", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("end_user_entities", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("aws_account_count", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("azure_account_count", sa.Integer(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("accounts") as batch_op:
        batch_op.drop_column("azure_account_count")
        batch_op.drop_column("aws_account_count")
        batch_op.drop_column("end_user_entities")
        batch_op.drop_column("monthly_revenue")
        batch_op.drop_column("team_model")
        batch_op.drop_column("has_project_activities")
        batch_op.drop_column("noc_in_scope")
        batch_op.drop_column("support_model")
