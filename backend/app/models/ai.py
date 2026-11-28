from datetime import date

from sqlalchemy import BigInteger, Date, Integer, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TenantMixin, TimestampMixin


class AIConversation(IdMixin, TenantMixin, TimestampMixin, Base):
    """Mijozning AI sotuvchi bilan suhbati — har do'konda Telegram foydalanuvchisiga bitta."""

    __tablename__ = "ai_conversations"
    __table_args__ = (UniqueConstraint("tenant_id", "tg_user_id"),)

    tg_user_id: Mapped[int] = mapped_column(BigInteger)
    #: Oxirgi xabarlar: [{"role": "user" | "assistant", "content": "..."}], raqamlar niqoblangan
    messages: Mapped[list[dict]] = mapped_column(JSONB, default=list)
    status: Mapped[str] = mapped_column(String(16), default="active")
    #: Kunlik limit hisobi (do'kon vaqt zonasidagi kun)
    day: Mapped[date | None] = mapped_column(Date)
    day_count: Mapped[int] = mapped_column(Integer, default=0)


class AIUsage(IdMixin, TenantMixin, Base):
    """Do'konning bir kunlik AI sarfi."""

    __tablename__ = "ai_usage"
    __table_args__ = (UniqueConstraint("tenant_id", "day"),)

    day: Mapped[date] = mapped_column(Date)
    requests: Mapped[int] = mapped_column(Integer, default=0)
    tokens: Mapped[int] = mapped_column(BigInteger, default=0)
