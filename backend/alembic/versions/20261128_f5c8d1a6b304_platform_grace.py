"""Tezdukon kassasining muddati

Revision ID: f5c8d1a6b304
Revises: e1f4a7c29d83
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "f5c8d1a6b304"
down_revision: str | None = "e1f4a7c29d83"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("tenants", sa.Column("platform_since", sa.DateTime(timezone=True), nullable=True))
    op.add_column("tenants", sa.Column("platform_warned", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("tenants", "platform_warned")
    op.drop_column("tenants", "platform_since")
