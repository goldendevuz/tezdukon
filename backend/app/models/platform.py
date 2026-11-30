from datetime import datetime

from sqlalchemy import BigInteger, DateTime, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TimestampMixin


class ShopApplication(IdMixin, TimestampMixin, Base):
    """@tezdukon_bot orqali kelgan 'yordam bilan ochish' arizasi (hali tenant emas)."""

    __tablename__ = "shop_applications"

    telegram_id: Mapped[int] = mapped_column(BigInteger, index=True)
    telegram_username: Mapped[str | None] = mapped_column(String(64))
    business_name: Mapped[str] = mapped_column(String(120))
    business_type: Mapped[str] = mapped_column(String(40))
    city: Mapped[str] = mapped_column(String(80))
    phone: Mapped[str] = mapped_column(String(20))
    #: Administrator tasdiqlagan yoki rad etgan payt; bo'sh — hali ko'rib chiqilmagan
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
