"""Tezdukon obunasi: do'kon platformaga to'lagan pul."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, Integer, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TenantMixin, TimestampMixin


class SubscriptionPayment(IdMixin, TenantMixin, TimestampMixin, Base):
    __tablename__ = "subscription_payments"

    #: To'lovni boshlagan xodim
    user_id: Mapped[UUID | None] = mapped_column(Uuid, ForeignKey("users.id", ondelete="SET NULL"))
    months: Mapped[int] = mapped_column(Integer)
    amount: Mapped[int] = mapped_column(BigInteger)
    #: inPAY'dagi to'lov identifikatori va to'lov sahifasi
    provider_id: Mapped[str | None] = mapped_column(String(64), unique=True)
    checkout_url: Mapped[str | None] = mapped_column(String(500))
    #: pending | paid | failed | canceled
    status: Mapped[str] = mapped_column(String(16), default="pending")
    livemode: Mapped[bool] = mapped_column(Boolean, default=False)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    #: Shu to'lovdan keyin obuna qachongacha amal qilishi
    period_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
