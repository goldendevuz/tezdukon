"""Do'kon moderatsiyasi

Revision ID: e1f4a7c29d83
Revises: d8b2e6a4c115
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "e1f4a7c29d83"
down_revision: str | None = "d8b2e6a4c115"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "tenants", sa.Column("moderation", sa.String(length=10), server_default="approved", nullable=False)
    )
    op.add_column("tenants", sa.Column("moderation_note", sa.String(length=500), nullable=True))
    op.add_column("tenants", sa.Column("moderated_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "tenants",
        sa.Column("self_registered", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("tenants", "self_registered")
    op.drop_column("tenants", "moderated_at")
    op.drop_column("tenants", "moderation_note")
    op.drop_column("tenants", "moderation")
