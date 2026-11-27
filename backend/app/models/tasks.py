from datetime import datetime
from uuid import UUID

from sqlalchemy import Boolean, DateTime, ForeignKey, String, UniqueConstraint, Uuid, func
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TenantMixin


class TaskState(IdMixin, TenantMixin, Base):
    """
    Tenantning vazifa holati. Vazifa shablonlari kodda (`services/tasks.py`) turadi va
    barcha mijozlar uchun umumiy; bu jadval faqat har tenantning holatini saqlaydi.
    Qatorlar HECH QACHON o'chirilmaydi: bajarilgan vazifa arxivda qoladi va qayta ochiladi.
    """

    __tablename__ = "task_states"
    __table_args__ = (UniqueConstraint("tenant_id", "task_key"),)

    task_key: Mapped[str] = mapped_column(String(64))
    #: open | done | dismissed
    status: Mapped[str] = mapped_column(String(12), default="open")
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_by_id: Mapped[UUID | None] = mapped_column(Uuid, ForeignKey("users.id", ondelete="SET NULL"))
    #: True — tizim o'zi aniqladi (masalan, hamma mahsulotga narx qo'yildi); orqaga qaytsa qayta ochiladi
    auto_completed: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    assignee_ids: Mapped[list[UUID]] = mapped_column(ARRAY(Uuid), default=list, server_default="{}")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
