"""Tezdukon kassasi orqali to'lov va do'konga qarz hisobi

Revision ID: d8b2e6a4c115
Revises: c3a9f5e21b70
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "d8b2e6a4c115"
down_revision: str | None = "c3a9f5e21b70"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "tenants",
        sa.Column("platform_payments", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
    op.add_column("orders", sa.Column("payment_account", sa.String(length=8), nullable=True))
    op.add_column("orders", sa.Column("payment_commission", sa.BigInteger(), nullable=True))
    op.add_column("orders", sa.Column("paid_out_at", sa.DateTime(timezone=True), nullable=True))
    op.execute("UPDATE orders SET payment_account = 'shop' WHERE payment_provider_id IS NOT NULL")


def downgrade() -> None:
    op.drop_column("orders", "paid_out_at")
    op.drop_column("orders", "payment_commission")
    op.drop_column("orders", "payment_account")
    op.drop_column("tenants", "platform_payments")
