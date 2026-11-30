"""Tezdukon kassasi standart bo'yicha ishlaydi (o'z kaliti bo'lmasa) — qo'lda yoqish shart emas

Revision ID: e4a7c9d2f816
Revises: f5c8d1a6b304
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "e4a7c9d2f816"
down_revision: str | None = "f5c8d1a6b304"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_column("tenants", "platform_payments")


def downgrade() -> None:
    op.add_column(
        "tenants",
        sa.Column("platform_payments", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
