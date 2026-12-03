"""Biznes turi: do'kon yoki sartaroshxona

Revision ID: e7b1c3a9d542
Revises: d2a8f4c6e913
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "e7b1c3a9d542"
down_revision: str | None = "d2a8f4c6e913"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Mavjud barcha tenantlar do'kon bo'lib qoladi
    op.add_column("tenants", sa.Column("business_type", sa.String(16), server_default="shop", nullable=False))


def downgrade() -> None:
    op.drop_column("tenants", "business_type")
