"""Navbat API: mijozlar uchun /api/shop/{slug}/booking, xodimlar uchun /api/booking."""

from datetime import date, datetime, time, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import any_, select

from app.api.deps import Session, ShopCustomer, ShopTenant, Staff, require_roles
from app.models import (
    Appointment,
    AppointmentStatus,
    BookingService,
    BusinessType,
    Customer,
    Role,
    User,
    WorkingHours,
)
from app.schemas.booking import (
    AppointmentIn,
    AppointmentOut,
    BarberOut,
    BarberTotal,
    CashboxOut,
    HoursIn,
    HoursOut,
    InvoiceIn,
    ServiceIn,
    ServiceOut,
    SlotsOut,
    StatusIn,
)
from app.services import booking as svc
from app.services import booking_invoice
from app.services.hr import tz_of


def _barbershop_only(tenant) -> None:
    """Navbat faqat sartaroshxona turidagi bizneslarda ishlaydi; do'konda bu bo'lim yo'q."""
    if tenant.business_type != BusinessType.BARBERSHOP:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_available")


async def _shop_gate(tenant: ShopTenant) -> None:
    _barbershop_only(tenant)


async def _panel_gate(ctx: Staff) -> None:
    _barbershop_only(ctx.tenant)


shop = APIRouter(prefix="/api/shop/{slug}/booking", tags=["booking"], dependencies=[Depends(_shop_gate)])
panel = APIRouter(prefix="/api/booking", tags=["booking"], dependencies=[Depends(_panel_gate)])

_HTTP = {
    "staff_not_found": status.HTTP_404_NOT_FOUND,
    "service_not_found": status.HTTP_404_NOT_FOUND,
    "slot_unavailable": status.HTTP_409_CONFLICT,
    "bad_transition": status.HTTP_409_CONFLICT,
    "too_late_to_cancel": status.HTTP_409_CONFLICT,
    "naive_datetime": status.HTTP_422_UNPROCESSABLE_ENTITY,
    "payment_required": status.HTTP_422_UNPROCESSABLE_ENTITY,
    "already_closed": status.HTTP_409_CONFLICT,
    "customer_unreachable": status.HTTP_409_CONFLICT,
}


def _err(e: svc.BookingError) -> HTTPException:
    return HTTPException(_HTTP.get(e.code, status.HTTP_400_BAD_REQUEST), e.code)


async def _out(session: Session, appts: list[Appointment]) -> list[AppointmentOut]:
    if not appts:
        return []
    users = {
        u.id: u for u in await session.scalars(select(User).where(User.id.in_({a.staff_id for a in appts})))
    }
    services = {
        s.id: s
        for s in await session.scalars(
            select(BookingService).where(BookingService.id.in_({a.service_id for a in appts}))
        )
    }
    custs = {
        c.id: c
        for c in await session.scalars(
            select(Customer).where(Customer.id.in_({a.customer_id for a in appts}))
        )
    }
    return [
        AppointmentOut(
            id=a.id,
            staff_id=a.staff_id,
            staff_name=users[a.staff_id].full_name,
            service_id=a.service_id,
            service_name=services[a.service_id].name,
            customer_name=custs[a.customer_id].full_name,
            customer_phone=custs[a.customer_id].phone,
            starts_at=a.starts_at,
            ends_at=a.ends_at,
            status=a.status,
            price=a.price,
            payment_method=a.payment_method,
        )
        for a in appts
    ]


# ─── Mijoz (Mini App) ─────────────────────────────────────────


@shop.get("/services", response_model=list[ServiceOut])
async def shop_services(tenant: ShopTenant, session: Session):
    return await session.scalars(
        select(BookingService)
        .where(BookingService.tenant_id == tenant.id, BookingService.is_active.is_(True))
        .order_by(BookingService.name)
    )


@shop.get("/barbers", response_model=list[BarberOut])
async def shop_barbers(tenant: ShopTenant, session: Session):
    rows = await session.scalars(
        select(User)
        .where(User.tenant_id == tenant.id, User.is_active.is_(True), Role.BARBER.value == any_(User.roles))
        .order_by(User.full_name)
    )
    return [BarberOut(id=u.id, full_name=u.full_name) for u in rows]


@shop.get("/slots", response_model=SlotsOut)
async def shop_slots(tenant: ShopTenant, session: Session, staff_id: UUID, service_id: UUID, day: date):
    service = await session.get(BookingService, service_id)
    if service is None or service.tenant_id != tenant.id or not service.is_active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "service_not_found")
    staff = await session.get(User, staff_id)
    if staff is None or staff.tenant_id != tenant.id or Role.BARBER not in staff.roles:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "staff_not_found")
    return SlotsOut(day=day, slots=await svc.free_slots(session, tenant, staff_id, service, day))


@shop.post("/appointments", response_model=AppointmentOut, status_code=status.HTTP_201_CREATED)
async def shop_book(body: AppointmentIn, ctx: ShopCustomer, session: Session):
    try:
        appt = await svc.book(
            session, ctx.tenant, ctx.customer, body.staff_id, body.service_id, body.starts_at
        )
    except svc.BookingError as e:
        raise _err(e) from e
    await session.commit()
    return (await _out(session, [appt]))[0]


@shop.get("/appointments", response_model=list[AppointmentOut])
async def shop_my_appointments(ctx: ShopCustomer, session: Session):
    rows = await session.scalars(
        select(Appointment)
        .where(Appointment.tenant_id == ctx.tenant.id, Appointment.customer_id == ctx.customer.id)
        .order_by(Appointment.starts_at.desc())
        .limit(50)
    )
    return await _out(session, list(rows))


@shop.post("/appointments/{appointment_id}/cancel", response_model=AppointmentOut)
async def shop_cancel(appointment_id: UUID, ctx: ShopCustomer, session: Session):
    appt = await session.get(Appointment, appointment_id)
    if appt is None or appt.tenant_id != ctx.tenant.id or appt.customer_id != ctx.customer.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "appointment_not_found")
    try:
        svc.cancel_by_customer(appt)
    except svc.BookingError as e:
        raise _err(e) from e
    await session.commit()
    return (await _out(session, [appt]))[0]


# ─── Xodimlar paneli ──────────────────────────────────────────


@panel.get("/services", response_model=list[ServiceOut])
async def list_services(ctx: Staff, session: Session):
    return await session.scalars(
        select(BookingService).where(BookingService.tenant_id == ctx.tenant.id).order_by(BookingService.name)
    )


@panel.post(
    "/services",
    response_model=ServiceOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[require_roles(Role.ADMIN)],
)
async def create_service(body: ServiceIn, ctx: Staff, session: Session):
    s = BookingService(tenant_id=ctx.tenant.id, **body.model_dump())
    session.add(s)
    await session.commit()
    return s


@panel.put("/services/{service_id}", response_model=ServiceOut, dependencies=[require_roles(Role.ADMIN)])
async def update_service(service_id: UUID, body: ServiceIn, ctx: Staff, session: Session):
    s = await session.get(BookingService, service_id)
    if s is None or s.tenant_id != ctx.tenant.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "service_not_found")
    for k, v in body.model_dump().items():
        setattr(s, k, v)
    await session.commit()
    return s


@panel.get("/staff/{user_id}/hours", response_model=list[HoursOut])
async def get_hours(user_id: UUID, ctx: Staff, session: Session):
    return await session.scalars(
        select(WorkingHours)
        .where(WorkingHours.tenant_id == ctx.tenant.id, WorkingHours.user_id == user_id)
        .order_by(WorkingHours.weekday)
    )


@panel.put("/staff/{user_id}/hours", response_model=list[HoursOut], dependencies=[require_roles(Role.ADMIN)])
async def set_hours(user_id: UUID, body: list[HoursIn], ctx: Staff, session: Session):
    user = await session.get(User, user_id)
    if user is None or user.tenant_id != ctx.tenant.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "staff_not_found")
    if len({h.weekday for h in body}) != len(body) or any(h.start_time >= h.end_time for h in body):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "bad_hours")
    for old in await session.scalars(
        select(WorkingHours).where(WorkingHours.tenant_id == ctx.tenant.id, WorkingHours.user_id == user_id)
    ):
        await session.delete(old)
    await session.flush()
    rows = [WorkingHours(tenant_id=ctx.tenant.id, user_id=user_id, **h.model_dump()) for h in body]
    session.add_all(rows)
    await session.commit()
    return rows


@panel.get("/appointments", response_model=list[AppointmentOut])
async def list_appointments(ctx: Staff, session: Session, day: date):
    """Kunning navbatlari. Sartarosh faqat o'zinikini, administrator hammasini ko'radi."""
    tz = tz_of(ctx.tenant)
    start = datetime.combine(day, time.min, tzinfo=tz)
    q = select(Appointment).where(
        Appointment.tenant_id == ctx.tenant.id,
        Appointment.starts_at >= start,
        Appointment.starts_at < start + timedelta(days=1),
    )
    if not ctx.user.has_any(Role.ADMIN, Role.OPERATOR):
        q = q.where(Appointment.staff_id == ctx.user.id)
    rows = await session.scalars(q.order_by(Appointment.starts_at))
    return await _out(session, list(rows))


@panel.get("/cashbox", response_model=CashboxOut)
async def cashbox(ctx: Staff, session: Session, day: date):
    """Kunlik kassa: to'langan (tugagan) navbatlar daromad, qolganlari kutilayotgan.
    Administrator va kassir hammasini, sartarosh faqat o'zinikini ko'radi."""
    start = datetime.combine(day, time.min, tzinfo=tz_of(ctx.tenant))
    q = select(Appointment).where(
        Appointment.tenant_id == ctx.tenant.id,
        Appointment.starts_at >= start,
        Appointment.starts_at < start + timedelta(days=1),
    )
    if not ctx.user.has_any(Role.ADMIN, Role.CASHIER):
        q = q.where(Appointment.staff_id == ctx.user.id)
    rows = list(await session.scalars(q))
    names = {
        u.id: u.full_name
        for u in await session.scalars(select(User).where(User.id.in_({a.staff_id for a in rows})))
    }

    by_method: dict[str, int] = {}
    per_barber: dict[UUID, list[int]] = {}
    expected = 0
    for a in rows:
        if a.status == AppointmentStatus.DONE:
            by_method[a.payment_method or "cash"] = by_method.get(a.payment_method or "cash", 0) + a.price
            tally = per_barber.setdefault(a.staff_id, [0, 0])
            tally[0] += 1
            tally[1] += a.price
        elif a.status in (AppointmentStatus.BOOKED, AppointmentStatus.ARRIVED, AppointmentStatus.IN_SERVICE):
            expected += a.price
    count = lambda s: sum(1 for a in rows if a.status == s)  # noqa: E731
    return CashboxOut(
        day=day,
        collected_total=sum(by_method.values()),
        by_method=by_method,
        done_count=count(AppointmentStatus.DONE),
        no_show_count=count(AppointmentStatus.NO_SHOW),
        cancelled_count=count(AppointmentStatus.CANCELLED),
        expected_total=expected,
        by_barber=[
            BarberTotal(staff_id=sid, staff_name=names.get(sid, ""), done_count=n, total=total)
            for sid, (n, total) in sorted(per_barber.items(), key=lambda kv: -kv[1][1])
        ],
    )


@panel.post("/appointments/{appointment_id}/invoice", response_model=AppointmentOut)
async def send_invoice(appointment_id: UUID, body: InvoiceIn, ctx: Staff, session: Session):
    """Sartarosh mijoz uchun narxni belgilab, hisobni Telegram orqali yuboradi.
    Narx yopilgan (tugagan, bekor qilingan) navbatda o'zgarmaydi."""
    appt = await session.get(Appointment, appointment_id)
    if appt is None or appt.tenant_id != ctx.tenant.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "appointment_not_found")
    if appt.staff_id != ctx.user.id and not ctx.user.has_any(Role.ADMIN, Role.OPERATOR):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")
    if appt.status not in (
        AppointmentStatus.BOOKED,
        AppointmentStatus.ARRIVED,
        AppointmentStatus.IN_SERVICE,
    ):
        raise _err(svc.BookingError("already_closed"))
    appt.price = body.price
    await session.commit()  # narx hisob yetib bormasa ham saqlanadi
    if not await booking_invoice.send_invoice(session, appt):
        raise _err(svc.BookingError("customer_unreachable"))
    return (await _out(session, [appt]))[0]


@panel.post("/appointments/{appointment_id}/status", response_model=AppointmentOut)
async def set_status(appointment_id: UUID, body: StatusIn, ctx: Staff, session: Session):
    appt = await session.get(Appointment, appointment_id)
    if appt is None or appt.tenant_id != ctx.tenant.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "appointment_not_found")
    if appt.staff_id != ctx.user.id and not ctx.user.has_any(Role.ADMIN, Role.OPERATOR):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")
    try:
        new = AppointmentStatus(body.status)
        svc.change_status(appt, new, body.payment_method)
    except ValueError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "bad_status") from e
    except svc.BookingError as e:
        raise _err(e) from e
    await session.commit()
    return (await _out(session, [appt]))[0]


router = APIRouter()
router.include_router(shop)
router.include_router(panel)
