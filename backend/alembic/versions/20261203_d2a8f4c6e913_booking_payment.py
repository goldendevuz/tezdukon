"""Navbat kassasi: to'lov turi va vaqti

Revision ID: d2a8f4c6e913
Revises: c9d4e7a1b256
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "d2a8f4c6e913"
down_revision: str | None = "c9d4e7a1b256"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("appointments", sa.Column("payment_method", sa.String(16), nullable=True))
    op.add_column("appointments", sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("appointments", "paid_at")
    op.drop_column("appointments", "payment_method")
