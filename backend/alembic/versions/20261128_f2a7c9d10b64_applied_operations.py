"""Offline navbat: bajarilgan amallar jurnali (takror qabul qilinmaydi)

Revision ID: f2a7c9d10b64
Revises: e7c04b1f9a35
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "f2a7c9d10b64"
down_revision = "e7c04b1f9a35"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "applied_operations",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("key", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(64), nullable=False),
        sa.Column("result", postgresql.JSONB(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("tenant_id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(
            ["tenant_id"],
            ["tenants.id"],
            name="fk_applied_operations_tenant_id_tenants",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name="fk_applied_operations_user_id_users", ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name="pk_applied_operations"),
        sa.UniqueConstraint("tenant_id", "key", name="uq_applied_operations_tenant_id"),
    )
    op.create_index("ix_applied_operations_tenant_id", "applied_operations", ["tenant_id"])


def downgrade() -> None:
    op.drop_table("applied_operations")
