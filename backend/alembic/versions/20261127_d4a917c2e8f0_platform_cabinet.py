"""Platforma boti: xodim hisobini ulash va do'kon ochish arizalari

Revision ID: d4a917c2e8f0
Revises: b3d58e0a91c4
"""

import sqlalchemy as sa

from alembic import op

revision = "d4a917c2e8f0"
down_revision = "b3d58e0a91c4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("platform_telegram_id", sa.BigInteger(), nullable=True))
    op.create_index("ix_users_platform_telegram_id", "users", ["platform_telegram_id"])
    op.create_table(
        "shop_applications",
        sa.Column("telegram_id", sa.BigInteger(), nullable=False),
        sa.Column("telegram_username", sa.String(64)),
        sa.Column("business_name", sa.String(120), nullable=False),
        sa.Column("business_type", sa.String(40), nullable=False),
        sa.Column("city", sa.String(80), nullable=False),
        sa.Column("phone", sa.String(20), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_shop_applications"),
    )
    op.create_index("ix_shop_applications_telegram_id", "shop_applications", ["telegram_id"])


def downgrade() -> None:
    op.drop_table("shop_applications")
    op.drop_index("ix_users_platform_telegram_id", "users")
    op.drop_column("users", "platform_telegram_id")
