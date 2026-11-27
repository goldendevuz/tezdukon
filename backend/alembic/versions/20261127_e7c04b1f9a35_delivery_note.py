"""Yetkazib berish shartlari matni (masalan, bepul hudud)

Revision ID: e7c04b1f9a35
Revises: d4a917c2e8f0
"""

import sqlalchemy as sa

from alembic import op

revision = "e7c04b1f9a35"
down_revision = "d4a917c2e8f0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tenants", sa.Column("delivery_note_uz", sa.String(200), nullable=True))
    op.add_column("tenants", sa.Column("delivery_note_ru", sa.String(200), nullable=True))


def downgrade() -> None:
    op.drop_column("tenants", "delivery_note_ru")
    op.drop_column("tenants", "delivery_note_uz")
