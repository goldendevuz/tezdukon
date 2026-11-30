"""Egasi onlayn to'lovni butunlay o'chirib qo'yishi mumkin (faqat naqd/karta)

Revision ID: f7c3b8e1a924
Revises: e4a7c9d2f816
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "f7c3b8e1a924"
down_revision: str | None = "e4a7c9d2f816"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "tenants",
        sa.Column("online_payment_disabled", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("tenants", "online_payment_disabled")
