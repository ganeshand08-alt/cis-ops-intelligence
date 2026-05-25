"""001_initial — Create all tables

Revision ID: 001
Revises: 
Create Date: 2026-05-24
"""

from alembic import op
import sqlalchemy as sa

revision = "001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ------------------------------------------------------------------ #
    # 1. activity_categories
    # ------------------------------------------------------------------ #
    op.create_table(
        "activity_categories",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("name", sa.String(200), unique=True, nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
    )

    # ------------------------------------------------------------------ #
    # 2. activities
    # ------------------------------------------------------------------ #
    op.create_table(
        "activities",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("category_id", sa.Integer(), sa.ForeignKey("activity_categories.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(300), nullable=False),
        sa.Column("complexity", sa.Enum("L1", "L2", "L3", "SME", name="complexity_enum"), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("estimated_hrs_per_month", sa.Float(), nullable=True),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
    )

    # ------------------------------------------------------------------ #
    # 3. accounts
    # ------------------------------------------------------------------ #
    op.create_table(
        "accounts",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("name", sa.String(200), unique=True, nullable=False),
        sa.Column("status", sa.Enum("Active", "Inactive", "Prospect", name="account_status_enum"), nullable=False, server_default="Active"),
        sa.Column("cloud_primary", sa.Enum("AWS", "Azure", "Both", name="cloud_primary_enum"), nullable=False),
        sa.Column("contract_type", sa.Enum("Full Ops", "Build + Ops", "Monitoring Only", name="contract_type_enum"), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    # ------------------------------------------------------------------ #
    # 4. account_activity_scope
    # ------------------------------------------------------------------ #
    op.create_table(
        "account_activity_scope",
        sa.Column("account_id", sa.Integer(), sa.ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("activity_id", sa.Integer(), sa.ForeignKey("activities.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("in_scope", sa.Boolean(), nullable=False, server_default="0"),
    )

    # ------------------------------------------------------------------ #
    # 5. resources
    # ------------------------------------------------------------------ #
    op.create_table(
        "resources",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("account_id", sa.Integer(), sa.ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("band", sa.String(50), nullable=False),
        sa.Column("tenure_years", sa.Float(), nullable=True),
        sa.Column("allocation_fte", sa.Float(), nullable=False, server_default="1.0"),
        sa.Column("primary_skill", sa.String(200), nullable=False),
        sa.Column("secondary_skill", sa.String(200), nullable=True),
        sa.Column("track", sa.String(100), nullable=True),
        sa.Column("is_customer_side", sa.Boolean(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    # ------------------------------------------------------------------ #
    # 6. cloud_resource_types
    # ------------------------------------------------------------------ #
    op.create_table(
        "cloud_resource_types",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("name", sa.String(200), unique=True, nullable=False),
        sa.Column("cloud_layer", sa.Enum("AWS", "Azure", "GCP", name="cloud_layer_enum"), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
    )

    # ------------------------------------------------------------------ #
    # 7. cloud_estate
    # ------------------------------------------------------------------ #
    op.create_table(
        "cloud_estate",
        sa.Column("account_id", sa.Integer(), sa.ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("resource_type_id", sa.Integer(), sa.ForeignKey("cloud_resource_types.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("quantity", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    # ------------------------------------------------------------------ #
    # 8. automation_types
    # ------------------------------------------------------------------ #
    op.create_table(
        "automation_types",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("name", sa.Enum("AI", "Infracode", "ClientMade", name="automation_type_name_enum"), nullable=False, unique=True),
        sa.Column("color", sa.String(7), nullable=False),
        sa.Column("icon", sa.String(10), nullable=True),
    )

    # ------------------------------------------------------------------ #
    # 9. automations
    # ------------------------------------------------------------------ #
    op.create_table(
        "automations",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("name", sa.String(300), nullable=False),
        sa.Column("domain", sa.String(200), nullable=True),
        sa.Column("origin_account_id", sa.Integer(), sa.ForeignKey("accounts.id", ondelete="SET NULL"), nullable=True),
        sa.Column("tool_tech", sa.String(300), nullable=True),
        sa.Column("status", sa.Enum("Live", "In Build", "Planned", "Retired", name="automation_status_enum"), nullable=False, server_default="Planned"),
        sa.Column("automation_type_id", sa.Integer(), sa.ForeignKey("automation_types.id", ondelete="CASCADE"), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    # ------------------------------------------------------------------ #
    # 10. automation_activity_links
    # ------------------------------------------------------------------ #
    op.create_table(
        "automation_activity_links",
        sa.Column("automation_id", sa.Integer(), sa.ForeignKey("automations.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("activity_id", sa.Integer(), sa.ForeignKey("activities.id", ondelete="CASCADE"), primary_key=True),
    )

    # ------------------------------------------------------------------ #
    # 11. automation_roi
    # ------------------------------------------------------------------ #
    op.create_table(
        "automation_roi",
        sa.Column("automation_id", sa.Integer(), sa.ForeignKey("automations.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("hours_saved_monthly", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("cost_saved_monthly_usd", sa.Float(), nullable=True),
        sa.Column("error_reduction_pct", sa.Float(), nullable=True),
        sa.Column("quality_improvement", sa.Text(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("last_reviewed", sa.Date(), nullable=True),
    )

    # ------------------------------------------------------------------ #
    # 12. ticket_types
    # ------------------------------------------------------------------ #
    op.create_table(
        "ticket_types",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("name", sa.String(300), unique=True, nullable=False),
        sa.Column("category", sa.Enum("Incident", "Change", "Service Request", "Problem", "Other", name="ticket_category_enum"), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
    )

    # ------------------------------------------------------------------ #
    # 13. ticket_data
    # ------------------------------------------------------------------ #
    op.create_table(
        "ticket_data",
        sa.Column("account_id", sa.Integer(), sa.ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("ticket_type_id", sa.Integer(), sa.ForeignKey("ticket_types.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("volume_per_month", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column("effort_hrs", sa.Float(), nullable=False, server_default="0.0"),
    )

    # ------------------------------------------------------------------ #
    # 14. estimation_coefficients
    # ------------------------------------------------------------------ #
    op.create_table(
        "estimation_coefficients",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("key", sa.String(100), unique=True, nullable=False),
        sa.Column("value", sa.Float(), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("category", sa.Enum("complexity", "cloud", "overhead", "ticket", name="coeff_category_enum"), nullable=False),
        sa.Column("editable", sa.Boolean(), nullable=False, server_default="1"),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    # ------------------------------------------------------------------ #
    # 15. account_feature_snapshots
    # ------------------------------------------------------------------ #
    op.create_table(
        "account_feature_snapshots",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("account_id", sa.Integer(), sa.ForeignKey("accounts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("snapshot_date", sa.Date(), nullable=False),
        sa.Column("features_json", sa.Text(), nullable=False),
        sa.Column("actual_fte", sa.Float(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )

    # ------------------------------------------------------------------ #
    # 16. data_imports
    # ------------------------------------------------------------------ #
    op.create_table(
        "data_imports",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("filename", sa.String(500), nullable=False),
        sa.Column("imported_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("sheet_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("accounts_affected", sa.Text(), nullable=True),
        sa.Column("rows_imported", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.Enum("success", "partial", "failed", name="import_status_enum"), nullable=False, server_default="success"),
        sa.Column("notes", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    # Drop in reverse dependency order
    op.drop_table("data_imports")
    op.drop_table("account_feature_snapshots")
    op.drop_table("estimation_coefficients")
    op.drop_table("ticket_data")
    op.drop_table("ticket_types")
    op.drop_table("automation_roi")
    op.drop_table("automation_activity_links")
    op.drop_table("automations")
    op.drop_table("automation_types")
    op.drop_table("cloud_estate")
    op.drop_table("cloud_resource_types")
    op.drop_table("resources")
    op.drop_table("account_activity_scope")
    op.drop_table("accounts")
    op.drop_table("activities")
    op.drop_table("activity_categories")

    # Drop named enums (PostgreSQL only; SQLite ignores)
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        for enum_name in [
            "complexity_enum", "account_status_enum", "cloud_primary_enum",
            "contract_type_enum", "cloud_layer_enum", "automation_type_name_enum",
            "automation_status_enum", "ticket_category_enum", "coeff_category_enum",
            "import_status_enum",
        ]:
            sa.Enum(name=enum_name).drop(bind)
