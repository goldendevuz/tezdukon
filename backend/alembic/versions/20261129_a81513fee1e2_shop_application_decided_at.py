"""Botdagi 'yordam bilan ochish' arizasi ko'rib chiqilgan payt (qayta bosilmasligi uchun)

Revision ID: a1b2c3d4e5f6
Revises: f7c3b8e1a924
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "a81513fee1e2"
down_revision: str | None = "f7c3b8e1a924"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("shop_applications", sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("shop_applications", "decided_at")
