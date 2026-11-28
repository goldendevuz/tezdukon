"""Do'konning o'z inPAY kassasi va buyurtmaning onlayn to'lovi

Revision ID: b7e1d0c4a9f2
Revises: a1b2c3d4e5f6
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "b7e1d0c4a9f2"
down_revision: str | None = "a1b2c3d4e5f6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("tenants", sa.Column("inpay_api_key", sa.String(length=100), nullable=True))
    op.add_column("tenants", sa.Column("inpay_webhook_secret", sa.String(length=100), nullable=True))
    op.add_column("orders", sa.Column("payment_provider_id", sa.String(length=64), nullable=True))
    op.add_column("orders", sa.Column("payment_url", sa.String(length=500), nullable=True))
    op.add_column("orders", sa.Column("payment_amount", sa.BigInteger(), nullable=True))
    op.create_unique_constraint(op.f("uq_orders_payment_provider_id"), "orders", ["payment_provider_id"])


def downgrade() -> None:
    op.drop_constraint(op.f("uq_orders_payment_provider_id"), "orders", type_="unique")
    op.drop_column("orders", "payment_amount")
    op.drop_column("orders", "payment_url")
    op.drop_column("orders", "payment_provider_id")
    op.drop_column("tenants", "inpay_webhook_secret")
    op.drop_column("tenants", "inpay_api_key")
