"""Do'kon bepul yetkazib berish masofasi

Revision ID: b3d58e0a91c4
Revises: 9c1f4b7a2d10
"""

import sqlalchemy as sa

from alembic import op

revision = "b3d58e0a91c4"
down_revision = "9c1f4b7a2d10"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tenants", sa.Column("free_delivery_km", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("tenants", "free_delivery_km")
