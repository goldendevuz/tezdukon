from datetime import date, datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import BigInteger, Date, DateTime, ForeignKey, String, UniqueConstraint, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TenantMixin


class Attendance(IdMixin, TenantMixin, Base):
    """Xodimning ish kuni: kelish va ketish vaqti (tenant vaqt zonasidagi sana bo'yicha)."""

    __tablename__ = "attendance"
    __table_args__ = (UniqueConstraint("user_id", "work_date"),)

    user_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True)
    work_date: Mapped[date] = mapped_column(Date, index=True)
    check_in: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    check_out: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    note: Mapped[str | None] = mapped_column(String(300))


class PayrollKind(StrEnum):
    BONUS = "bonus"  # mukofot (+)
    PENALTY = "penalty"  # jarima (−)
    ADVANCE = "advance"  # avans — oldindan berilgan (−)
    PAYOUT = "payout"  # oy oxirida to'langan ish haqi (−)


class PayrollEntry(IdMixin, TenantMixin, Base):
    """Ish haqi tuzatishlari va to'lovlar. `month` — oyning birinchi kuni."""

    __tablename__ = "payroll_entries"

    user_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True)
    month: Mapped[date] = mapped_column(Date, index=True)
    kind: Mapped[str] = mapped_column(String(16))
    amount: Mapped[int] = mapped_column(BigInteger)
    note: Mapped[str | None] = mapped_column(String(300))
    created_by_id: Mapped[UUID | None] = mapped_column(Uuid, ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ExpenseCategory(StrEnum):
    FUEL = "fuel"
    SALARY = "salary"
    RENT = "rent"
    PACKAGING = "packaging"
    REPAIR = "repair"
    OTHER = "other"


class Expense(IdMixin, TenantMixin, Base):
    """Kundalik xarajat (yoqilg'i, ijara, ta'mirlash...) — kunlik hisobotda kassadan ayriladi."""

    __tablename__ = "expenses"

    spent_on: Mapped[date] = mapped_column(Date, index=True)
    category: Mapped[str] = mapped_column(String(16), default=ExpenseCategory.OTHER)
    amount: Mapped[int] = mapped_column(BigInteger)
    note: Mapped[str | None] = mapped_column(String(300))
    created_by_id: Mapped[UUID | None] = mapped_column(Uuid, ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
