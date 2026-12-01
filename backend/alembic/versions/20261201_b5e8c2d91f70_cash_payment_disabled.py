"""Egasi naqd to'lovni o'chirishi va manzil so'rashni boshqarishi mumkin

Revision ID: b5e8c2d91f70
Revises: a81513fee1e2
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "b5e8c2d91f70"
down_revision: str | None = "a81513fee1e2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "tenants",
        sa.Column("cash_disabled", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
    op.add_column(
        "tenants",
        sa.Column("ask_address", sa.Boolean(), server_default=sa.text("true"), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("tenants", "ask_address")
    op.drop_column("tenants", "cash_disabled")
