from datetime import datetime
from uuid import UUID

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint, Uuid, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TenantMixin


class AppliedOperation(IdMixin, TenantMixin, Base):
    """
    Qurilmadan kelgan amalning bir marta bajarilganini eslab qoladi: offline navbat
    qayta yuborsa, buyurtma yoki ombor harakati ikkinchi marta yozilmaydi.
    """

    __tablename__ = "applied_operations"
    __table_args__ = (UniqueConstraint("tenant_id", "key"),)

    user_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"))
    #: Qurilma yaratgan `Idempotency-Key`
    key: Mapped[UUID] = mapped_column(Uuid)
    name: Mapped[str] = mapped_column(String(64))
    result: Mapped[dict | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
