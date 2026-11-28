"""Davomat, ish haqi va kunlik hisobot hisob-kitoblari. Barcha sanalar tenant vaqt zonasida."""

import calendar
import re
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time, timedelta
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    Attendance,
    Expense,
    Order,
    OrderStatus,
    PaymentMethod,
    PaymentStatus,
    PayrollEntry,
    PayrollKind,
    Tenant,
    User,
)

MONTH_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


def tz_of(tenant: Tenant) -> ZoneInfo:
    try:
        return ZoneInfo(tenant.timezone)
    except ZoneInfoNotFoundError:
        return ZoneInfo("Asia/Tashkent")


def today_of(tenant: Tenant) -> date:
    return datetime.now(tz_of(tenant)).date()


def local_date(tenant: Tenant, moment: datetime) -> date:
    return moment.astimezone(tz_of(tenant)).date()


def parse_month(value: str | None, tenant: Tenant) -> date:
    """'2026-10' → 2026-10-01; bo'sh bo'lsa — joriy oy."""
    if value is None:
        t = today_of(tenant)
        return t.replace(day=1)
    if not MONTH_RE.match(value):
        raise ValueError("bad_month")
    y, m = value.split("-")
    return date(int(y), int(m), 1)


def month_end(first: date) -> date:
    return first.replace(day=calendar.monthrange(first.year, first.month)[1])


def local_day_bounds(tenant: Tenant, first: date, last_inclusive: date) -> tuple[datetime, datetime]:
    """Tenant vaqt zonasidagi [first, last] kunlar oralig'ining UTC chegaralari."""
    tz = tz_of(tenant)
    start = datetime.combine(first, time.min, tz).astimezone(UTC)
    end = datetime.combine(last_inclusive + timedelta(days=1), time.min, tz).astimezone(UTC)
    return start, end


def at_local(tenant: Tenant, day: date, hhmm: str) -> datetime:
    h, m = hhmm.split(":")
    return datetime.combine(day, time(int(h), int(m)), tz_of(tenant)).astimezone(UTC)


def _round(value: Decimal) -> int:
    return int(value.quantize(Decimal(1), rounding=ROUND_HALF_UP))


@dataclass
class PayrollRow:
    user: User
    days_worked: int = 0
    hours_worked: float = 0.0
    base_earned: int = 0
    deliveries: int = 0
    delivered_revenue: int = 0
    kpi: int = 0
    bonus: int = 0
    penalty: int = 0
    advance: int = 0
    payout: int = 0
    total_earned: int = 0
    due: int = 0
    extra: dict = field(default_factory=dict)


async def compute_payroll(
    session: AsyncSession, tenant: Tenant, month: date, *, user_id: UUID | None = None
) -> list[PayrollRow]:
    last = month_end(month)
    start, end = local_day_bounds(tenant, month, last)

    users_q = select(User).where(User.tenant_id == tenant.id)
    if user_id is not None:
        users_q = users_q.where(User.id == user_id)
    users = list(await session.scalars(users_q.order_by(User.full_name)))
    rows = {u.id: PayrollRow(user=u) for u in users}

    # Davomat: kelgan kunlar va soatlar
    att = await session.scalars(
        select(Attendance).where(
            Attendance.tenant_id == tenant.id, Attendance.work_date >= month, Attendance.work_date <= last
        )
    )
    for a in att:
        row = rows.get(a.user_id)
        if row is None or a.check_in is None:
            continue
        row.days_worked += 1
        if a.check_out is not None:
            row.hours_worked += max((a.check_out - a.check_in).total_seconds(), 0) / 3600

    # Yetkazilgan buyurtmalar (kuryer bo'yicha) — KPI uchun
    delivered = await session.execute(
        select(Order.courier_id, func.count(Order.id), func.coalesce(func.sum(Order.subtotal), 0))
        .where(
            Order.tenant_id == tenant.id,
            Order.status == OrderStatus.DELIVERED,
            Order.courier_id.is_not(None),
            Order.delivered_at >= start,
            Order.delivered_at < end,
        )
        .group_by(Order.courier_id)
    )
    for courier_id, count, revenue in delivered:
        if courier_id in rows:
            rows[courier_id].deliveries = count
            rows[courier_id].delivered_revenue = int(revenue)

    # Tuzatishlar va to'lovlar
    entries = await session.execute(
        select(PayrollEntry.user_id, PayrollEntry.kind, func.sum(PayrollEntry.amount))
        .where(PayrollEntry.tenant_id == tenant.id, PayrollEntry.month == month)
        .group_by(PayrollEntry.user_id, PayrollEntry.kind)
    )
    for uid, kind, amount in entries:
        if uid in rows and kind in PayrollKind.__members__.values():
            setattr(rows[uid], kind, int(amount))

    norm = max(tenant.work_days_per_month, 1)
    for row in rows.values():
        u = row.user
        row.base_earned = _round(Decimal(u.base_salary) * min(row.days_worked, norm) / norm)
        row.kpi = row.deliveries * u.per_delivery_bonus + _round(
            Decimal(row.delivered_revenue) * Decimal(u.revenue_percent) / 100
        )
        row.total_earned = row.base_earned + row.kpi + row.bonus - row.penalty
        row.due = row.total_earned - row.advance - row.payout
        row.hours_worked = round(row.hours_worked, 1)

    # Faol bo'lmagan va hech narsasi yo'q xodimlar ro'yxatni to'ldirmasin
    return [
        r
        for r in rows.values()
        if r.user.is_active or r.days_worked or r.deliveries or r.bonus or r.penalty or r.advance or r.payout
    ]


@dataclass
class DailyReport:
    day: date
    orders_created: int = 0
    orders_cancelled: int = 0
    delivered: int = 0
    revenue_delivered: int = 0
    cash_collected: int = 0
    card_collected: int = 0
    unpaid_delivered: int = 0
    expenses_total: int = 0
    expenses: list[Expense] = field(default_factory=list)
    couriers: list[dict] = field(default_factory=list)
    present: int = 0
    staff_total: int = 0


async def daily_report(session: AsyncSession, tenant: Tenant, day: date) -> DailyReport:
    start, end = local_day_bounds(tenant, day, day)
    rep = DailyReport(day=day)

    created = await session.execute(
        select(Order.status, func.count(Order.id))
        .where(Order.tenant_id == tenant.id, Order.created_at >= start, Order.created_at < end)
        .group_by(Order.status)
    )
    for status, count in created:
        if status == OrderStatus.CANCELLED:
            rep.orders_cancelled += count
        else:
            rep.orders_created += count

    delivered = list(
        await session.scalars(
            select(Order).where(
                Order.tenant_id == tenant.id,
                Order.status == OrderStatus.DELIVERED,
                Order.delivered_at >= start,
                Order.delivered_at < end,
            )
        )
    )
    per_courier: dict[int | None, dict] = {}
    for o in delivered:
        rep.delivered += 1
        rep.revenue_delivered += o.total
        paid = o.payment_status == PaymentStatus.PAID
        if paid and o.payment_method == PaymentMethod.CASH:
            rep.cash_collected += o.total
        elif paid:
            rep.card_collected += o.total
        else:
            rep.unpaid_delivered += o.total
        c = per_courier.setdefault(
            o.courier_id,
            {
                "user_id": o.courier_id,
                "name": o.courier.full_name if o.courier else None,
                "delivered": 0,
                "cash": 0,
            },
        )
        c["delivered"] += 1
        if paid and o.payment_method == PaymentMethod.CASH:
            c["cash"] += o.total
    rep.couriers = sorted(per_courier.values(), key=lambda c: -c["delivered"])

    rep.expenses = list(
        await session.scalars(
            select(Expense)
            .where(Expense.tenant_id == tenant.id, Expense.spent_on == day)
            .order_by(Expense.id)
        )
    )
    rep.expenses_total = sum(e.amount for e in rep.expenses)

    rep.present = (
        await session.scalar(
            select(func.count(Attendance.id)).where(
                Attendance.tenant_id == tenant.id,
                Attendance.work_date == day,
                Attendance.check_in.is_not(None),
            )
        )
        or 0
    )
    rep.staff_total = (
        await session.scalar(
            select(func.count(User.id)).where(User.tenant_id == tenant.id, User.is_active.is_(True))
        )
        or 0
    )
    return rep
