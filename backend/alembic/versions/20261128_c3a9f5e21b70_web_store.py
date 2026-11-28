"""Veb-vitrina tugmasi

Revision ID: c3a9f5e21b70
Revises: b7e1d0c4a9f2
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "c3a9f5e21b70"
down_revision: str | None = "b7e1d0c4a9f2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "tenants",
        sa.Column("web_store_enabled", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("tenants", "web_store_enabled")
