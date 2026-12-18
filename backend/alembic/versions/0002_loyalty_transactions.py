"""Loyalty ledger table (integration fix: /loyalty endpoint).

Revision ID: 0002_loyalty
Revises: 0001_initial
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_loyalty"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    if "loyalty_transactions" in sa.inspect(bind).get_table_names():
        return  # fresh installs already get it from 0001 create_all
    op.create_table(
        "loyalty_transactions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True)),
        sa.Column("updated_at", sa.DateTime(timezone=True)),
        sa.Column("org_id", sa.String(36), nullable=False, index=True),
        sa.Column("branch_id", sa.String(36), nullable=True, index=True),
        sa.Column("customer_id", sa.String(36), nullable=False, index=True),
        sa.Column("points", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("reason", sa.String(300), nullable=True),
    )


def downgrade():
    op.drop_table("loyalty_transactions")
