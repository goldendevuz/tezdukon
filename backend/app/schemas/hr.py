from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

HHMM = r"^([01]\d|2[0-3]):[0-5]\d$"


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ─── Davomat ──────────────────────────────────────────────────


class AttendanceOut(ORM):
    id: UUID
    user_id: UUID
    work_date: date
    check_in: datetime | None
    check_out: datetime | None
    note: str | None


class AttendanceToday(BaseModel):
    work_date: date
    check_in: datetime | None = None
    check_out: datetime | None = None


class AttendanceUpsert(BaseModel):
    """Administrator xodimning kunini qo'lda to'g'rilaydi (tenant vaqti, HH:MM)."""

    user_id: UUID
    work_date: date
    check_in: str | None = Field(None, pattern=HHMM)
    check_out: str | None = Field(None, pattern=HHMM)
    note: str | None = Field(None, max_length=300)


# ─── Ish haqi ─────────────────────────────────────────────────


class SalaryTerms(BaseModel):
    base_salary: int
    per_delivery_bonus: int
    revenue_percent: Decimal


class PayrollRowOut(BaseModel):
    user_id: UUID
    full_name: str
    roles: list[str]
    is_active: bool
    terms: SalaryTerms
    days_worked: int
    hours_worked: float
    base_earned: int
    deliveries: int
    delivered_revenue: int
    kpi: int
    bonus: int
    penalty: int
    advance: int
    payout: int
    total_earned: int
    due: int


class PayrollOut(BaseModel):
    month: str
    work_days_per_month: int
    rows: list[PayrollRowOut]
    total_earned: int
    total_due: int


class PayrollEntryIn(BaseModel):
    user_id: UUID
    month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    kind: Literal["bonus", "penalty", "advance", "payout"]
    amount: int = Field(gt=0, le=10_000_000_000)
    note: str | None = Field(None, max_length=300)


class PayrollEntryOut(ORM):
    id: UUID
    user_id: UUID
    month: date
    kind: str
    amount: int
    note: str | None
    created_at: datetime


# ─── Xarajatlar va kunlik hisobot ─────────────────────────────


class ExpenseIn(BaseModel):
    spent_on: date | None = None
    category: Literal["fuel", "salary", "rent", "packaging", "repair", "other"] = "other"
    amount: int = Field(gt=0, le=10_000_000_000)
    note: str | None = Field(None, max_length=300)


class ExpenseOut(ORM):
    id: UUID
    spent_on: date
    category: str
    amount: int
    note: str | None
    created_at: datetime


class CourierDay(BaseModel):
    user_id: UUID | None
    name: str | None
    delivered: int
    cash: int


class DailyReportOut(BaseModel):
    date: date
    orders_created: int
    orders_cancelled: int
    delivered: int
    revenue_delivered: int
    cash_collected: int
    card_collected: int
    unpaid_delivered: int
    expenses_total: int
    net_cash: int
    expenses: list[ExpenseOut]
    couriers: list[CourierDay]
    present: int
    staff_total: int
