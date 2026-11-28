from datetime import UTC, date, datetime
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from app.api.deps import Offline, Session, Staff, StaffCtx, begin_operation, require_roles
from app.models import Attendance, Expense, PayrollEntry, Role, User
from app.schemas.hr import (
    AttendanceOut,
    AttendanceToday,
    AttendanceUpsert,
    DailyReportOut,
    ExpenseIn,
    ExpenseOut,
    PayrollEntryIn,
    PayrollEntryOut,
    PayrollOut,
    PayrollRowOut,
    SalaryTerms,
)
from app.services import hr

router = APIRouter(prefix="/api", tags=["hr"])
admin = require_roles(Role.ADMIN)
finance = require_roles(Role.ADMIN, Role.CASHIER)


def _month(value: str | None, ctx: StaffCtx) -> date:
    try:
        return hr.parse_month(value, ctx.tenant)
    except ValueError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "bad_month") from e


def _can_manage(ctx: StaffCtx) -> bool:
    return ctx.user.has_any(Role.ADMIN)


# ─── Davomat ──────────────────────────────────────────────────


@router.get("/attendance/today", response_model=AttendanceToday)
async def attendance_today(ctx: Staff, session: Session):
    day = hr.today_of(ctx.tenant)
    rec = await session.scalar(
        select(Attendance).where(Attendance.user_id == ctx.user.id, Attendance.work_date == day)
    )
    return AttendanceToday(work_date=day, check_in=rec and rec.check_in, check_out=rec and rec.check_out)


#: Offline qayd etilgan vaqt qurilmadan keladi — administrator buni ko'rib turadi
OFFLINE_NOTE = "Offline qayd etilgan"


async def _mark(ctx: StaffCtx, session: Session, meta: Offline, *, leaving: bool) -> AttendanceToday:
    op = await begin_operation(session, ctx, meta, "attendance.out" if leaving else "attendance.in")
    now = op.occurred_at or datetime.now(UTC)
    day = date.fromisoformat(op.replay["work_date"]) if op.replay else hr.local_date(ctx.tenant, now)
    query = select(Attendance).where(
        Attendance.tenant_id == ctx.tenant.id,
        Attendance.user_id == ctx.user.id,
        Attendance.work_date == day,
    )
    rec = await session.scalar(query.with_for_update())
    if op.replay is None:
        if leaving:
            if rec is None or rec.check_in is None:
                raise HTTPException(status.HTTP_409_CONFLICT, "not_checked_in")
            if rec.check_out is not None:
                raise HTTPException(status.HTTP_409_CONFLICT, "already_checked_out")
            if now < rec.check_in:
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "check_out_before_check_in")
            rec.check_out = now
        else:
            if rec is not None and rec.check_in is not None:
                raise HTTPException(status.HTTP_409_CONFLICT, "already_checked_in")
            if rec is None:
                rec = Attendance(tenant_id=ctx.tenant.id, user_id=ctx.user.id, work_date=day)
                session.add(rec)
            rec.check_in = now
        if op.occurred_at:
            rec.note = rec.note or OFFLINE_NOTE
        op.finish(work_date=day.isoformat())
        await session.commit()
    return AttendanceToday(work_date=day, check_in=rec and rec.check_in, check_out=rec and rec.check_out)


@router.post("/attendance/check-in", response_model=AttendanceToday)
async def check_in(ctx: Staff, session: Session, meta: Offline):
    return await _mark(ctx, session, meta, leaving=False)


@router.post("/attendance/check-out", response_model=AttendanceToday)
async def check_out(ctx: Staff, session: Session, meta: Offline):
    return await _mark(ctx, session, meta, leaving=True)


@router.get("/attendance", response_model=list[AttendanceOut])
async def list_attendance(
    ctx: Staff, session: Session, month: str | None = None, user_id: UUID | None = None
):
    first = _month(month, ctx)
    # Oddiy xodim faqat o'zini ko'radi; administrator hammani yoki tanlanganini
    if not _can_manage(ctx):
        if user_id not in (None, ctx.user.id):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")
        user_id = ctx.user.id
    query = select(Attendance).where(
        Attendance.tenant_id == ctx.tenant.id,
        Attendance.work_date >= first,
        Attendance.work_date <= hr.month_end(first),
    )
    if user_id is not None:
        query = query.where(Attendance.user_id == user_id)
    return await session.scalars(query.order_by(Attendance.work_date.desc(), Attendance.user_id))


@router.put("/attendance", response_model=AttendanceOut)
async def upsert_attendance(body: AttendanceUpsert, session: Session, ctx: StaffCtx = admin):
    user = await session.get(User, body.user_id)
    if user is None or user.tenant_id != ctx.tenant.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    check_in = hr.at_local(ctx.tenant, body.work_date, body.check_in) if body.check_in else None
    check_out = hr.at_local(ctx.tenant, body.work_date, body.check_out) if body.check_out else None
    if check_in and check_out and check_out < check_in:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "check_out_before_check_in")
    rec = await session.scalar(
        select(Attendance).where(Attendance.user_id == user.id, Attendance.work_date == body.work_date)
    )
    if rec is None:
        rec = Attendance(tenant_id=ctx.tenant.id, user_id=user.id, work_date=body.work_date)
        session.add(rec)
    rec.check_in, rec.check_out, rec.note = check_in, check_out, body.note
    await session.commit()
    return rec


@router.delete("/attendance/{attendance_id}", status_code=204)
async def delete_attendance(attendance_id: UUID, session: Session, ctx: StaffCtx = admin):
    rec = await session.get(Attendance, attendance_id)
    if rec is None or rec.tenant_id != ctx.tenant.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    await session.delete(rec)
    await session.commit()


# ─── Ish haqi ─────────────────────────────────────────────────


def _row_out(r: hr.PayrollRow) -> PayrollRowOut:
    u = r.user
    return PayrollRowOut(
        user_id=u.id,
        full_name=u.full_name,
        roles=u.roles,
        is_active=u.is_active,
        terms=SalaryTerms(
            base_salary=u.base_salary,
            per_delivery_bonus=u.per_delivery_bonus,
            revenue_percent=u.revenue_percent,
        ),
        days_worked=r.days_worked,
        hours_worked=r.hours_worked,
        base_earned=r.base_earned,
        deliveries=r.deliveries,
        delivered_revenue=r.delivered_revenue,
        kpi=r.kpi,
        bonus=r.bonus,
        penalty=r.penalty,
        advance=r.advance,
        payout=r.payout,
        total_earned=r.total_earned,
        due=r.due,
    )


@router.get("/payroll", response_model=PayrollOut)
async def payroll(session: Session, month: str | None = None, ctx: StaffCtx = admin):
    first = _month(month, ctx)
    rows = await hr.compute_payroll(session, ctx.tenant, first)
    return PayrollOut(
        month=first.strftime("%Y-%m"),
        work_days_per_month=ctx.tenant.work_days_per_month,
        rows=[_row_out(r) for r in rows],
        total_earned=sum(r.total_earned for r in rows),
        total_due=sum(r.due for r in rows),
    )


@router.get("/payroll/me", response_model=PayrollRowOut)
async def my_payroll(ctx: Staff, session: Session, month: str | None = None):
    """Har bir xodim faqat o'z oyligi hisobini ko'radi."""
    first = _month(month, ctx)
    rows = await hr.compute_payroll(session, ctx.tenant, first, user_id=ctx.user.id)
    return _row_out(rows[0])


@router.get("/payroll/entries", response_model=list[PayrollEntryOut])
async def payroll_entries(
    session: Session, month: str | None = None, user_id: UUID | None = None, ctx: StaffCtx = admin
):
    first = _month(month, ctx)
    query = select(PayrollEntry).where(PayrollEntry.tenant_id == ctx.tenant.id, PayrollEntry.month == first)
    if user_id is not None:
        query = query.where(PayrollEntry.user_id == user_id)
    return await session.scalars(query.order_by(PayrollEntry.id.desc()))


@router.post("/payroll/entries", response_model=PayrollEntryOut, status_code=201)
async def add_payroll_entry(body: PayrollEntryIn, session: Session, ctx: StaffCtx = admin):
    user = await session.get(User, body.user_id)
    if user is None or user.tenant_id != ctx.tenant.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    entry = PayrollEntry(
        tenant_id=ctx.tenant.id,
        user_id=user.id,
        month=hr.parse_month(body.month, ctx.tenant),
        kind=body.kind,
        amount=body.amount,
        note=body.note,
        created_by_id=ctx.user.id,
    )
    session.add(entry)
    await session.commit()
    await session.refresh(entry)
    return entry


@router.delete("/payroll/entries/{entry_id}", status_code=204)
async def delete_payroll_entry(entry_id: UUID, session: Session, ctx: StaffCtx = admin):
    entry = await session.get(PayrollEntry, entry_id)
    if entry is None or entry.tenant_id != ctx.tenant.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    await session.delete(entry)
    await session.commit()


# ─── Xarajatlar va kunlik hisobot ─────────────────────────────


@router.get("/expenses", response_model=list[ExpenseOut])
async def list_expenses(
    session: Session, date_: date | None = Query(None, alias="date"), ctx: StaffCtx = finance
):
    day = date_ or hr.today_of(ctx.tenant)
    return await session.scalars(
        select(Expense)
        .where(Expense.tenant_id == ctx.tenant.id, Expense.spent_on == day)
        .order_by(Expense.id)
    )


@router.post("/expenses", response_model=ExpenseOut, status_code=201)
async def add_expense(body: ExpenseIn, session: Session, ctx: StaffCtx = finance):
    exp = Expense(
        tenant_id=ctx.tenant.id,
        spent_on=body.spent_on or hr.today_of(ctx.tenant),
        category=body.category,
        amount=body.amount,
        note=body.note,
        created_by_id=ctx.user.id,
    )
    session.add(exp)
    await session.commit()
    await session.refresh(exp)
    return exp


@router.delete("/expenses/{expense_id}", status_code=204)
async def delete_expense(expense_id: UUID, session: Session, ctx: StaffCtx = finance):
    exp = await session.get(Expense, expense_id)
    if exp is None or exp.tenant_id != ctx.tenant.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    await session.delete(exp)
    await session.commit()


@router.get("/reports/daily", response_model=DailyReportOut)
async def daily_report(
    session: Session, date_: date | None = Query(None, alias="date"), ctx: StaffCtx = finance
):
    day = date_ or hr.today_of(ctx.tenant)
    rep = await hr.daily_report(session, ctx.tenant, day)
    return DailyReportOut(
        date=rep.day,
        orders_created=rep.orders_created,
        orders_cancelled=rep.orders_cancelled,
        delivered=rep.delivered,
        revenue_delivered=rep.revenue_delivered,
        cash_collected=rep.cash_collected,
        card_collected=rep.card_collected,
        unpaid_delivered=rep.unpaid_delivered,
        expenses_total=rep.expenses_total,
        net_cash=rep.cash_collected - rep.expenses_total,
        expenses=[ExpenseOut.model_validate(e) for e in rep.expenses],
        couriers=rep.couriers,
        present=rep.present,
        staff_total=rep.staff_total,
    )
