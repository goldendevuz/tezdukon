"""salesdoc integration

Revision ID: 6f8d2a4c1b3e
Revises: 2f3daa113747
Create Date: 2026-11-26 00:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "6f8d2a4c1b3e"
down_revision: str | None = "2f3daa113747"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("tenants", sa.Column("salesdoc_login", sa.String(length=100), nullable=True))
    op.add_column("tenants", sa.Column("salesdoc_password", sa.String(length=100), nullable=True))
    op.add_column("tenants", sa.Column("salesdoc_agent_sd", sa.String(length=32), nullable=True))
    op.add_column("tenants", sa.Column("salesdoc_price_type_sd", sa.String(length=32), nullable=True))
    op.add_column("tenants", sa.Column("salesdoc_warehouse_sd", sa.String(length=32), nullable=True))
    op.add_column("tenants", sa.Column("salesdoc_client_category_sd", sa.String(length=32), nullable=True))
    op.add_column("orders", sa.Column("salesdoc_code", sa.String(length=64), nullable=True))


def downgrade() -> None:
    op.drop_column("orders", "salesdoc_code")
    op.drop_column("tenants", "salesdoc_client_category_sd")
    op.drop_column("tenants", "salesdoc_warehouse_sd")
    op.drop_column("tenants", "salesdoc_price_type_sd")
    op.drop_column("tenants", "salesdoc_agent_sd")
    op.drop_column("tenants", "salesdoc_password")
    op.drop_column("tenants", "salesdoc_login")
