"""Bo'sh vaqt hisobi va navbat olish."""

from datetime import UTC, date, datetime, timedelta
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Customer, Role, Tenant, User
from app.models.booking import (
    ACTIVE_STATUSES,
    APPOINTMENT_TRANSITIONS,
    PAYMENT_METHODS,
    Appointment,
    AppointmentStatus,
    BookingService,
    WorkingHours,
)
from app.services.hr import tz_of

#: Bo'sh vaqtlar shu qadam bilan taklif qilinadi
STEP = timedelta(minutes=15)
#: Navbat boshlanishiga shundan kam qolgan bo'lsa, yangi navbat olinmaydi
MIN_LEAD = timedelta(minutes=30)
#: Mijoz navbatni boshlanishiga kamida shuncha vaqt qolganda bekor qila oladi
CANCEL_LEAD = timedelta(hours=1)


class BookingError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


async def _busy(session: AsyncSession, tenant_id: UUID, staff_id: UUID, start: datetime, end: datetime):
    rows = await session.execute(
        select(Appointment.starts_at, Appointment.ends_at).where(
            Appointment.tenant_id == tenant_id,
            Appointment.staff_id == staff_id,
            Appointment.status.in_([s.value for s in ACTIVE_STATUSES]),
            Appointment.starts_at < end,
            Appointment.ends_at > start,
        )
    )
    return [(a, b) for a, b in rows]


async def free_slots(
    session: AsyncSession,
    tenant: Tenant,
    staff_id: UUID,
    service: BookingService,
    day: date,
    now: datetime | None = None,
) -> list[datetime]:
    """Berilgan kunda xodimning xizmat uchun bo'sh boshlanish vaqtlari (UTC)."""
    tz = tz_of(tenant)
    hours = await session.scalar(
        select(WorkingHours).where(
            WorkingHours.tenant_id == tenant.id,
            WorkingHours.user_id == staff_id,
            WorkingHours.weekday == day.weekday(),
        )
    )
    if hours is None:
        return []
    open_at = datetime.combine(day, hours.start_time, tzinfo=tz)
    close_at = datetime.combine(day, hours.end_time, tzinfo=tz)
    earliest = (now or datetime.now(UTC)) + MIN_LEAD
    duration = timedelta(minutes=service.duration_min)
    busy = await _busy(session, tenant.id, staff_id, open_at, close_at)

    slots: list[datetime] = []
    t = open_at
    while t + duration <= close_at:
        if t >= earliest and not any(t < b_end and t + duration > b_start for b_start, b_end in busy):
            slots.append(t.astimezone(UTC))
        t += STEP
    return slots


async def book(
    session: AsyncSession,
    tenant: Tenant,
    customer: Customer,
    staff_id: UUID,
    service_id: UUID,
    starts_at: datetime,
    now: datetime | None = None,
) -> Appointment:
    """Navbat olish. Xodim qatori qulflanadi, shuning uchun bir vaqtga ikki kishi yozila olmaydi."""
    if starts_at.tzinfo is None:
        raise BookingError("naive_datetime")
    # FOR UPDATE: bir xodimning navbatlari ketma-ket tekshiriladi
    staff = await session.scalar(
        select(User).where(User.id == staff_id, User.tenant_id == tenant.id).with_for_update()
    )
    if staff is None or not staff.is_active or Role.BARBER not in staff.roles:
        raise BookingError("staff_not_found")
    service = await session.get(BookingService, service_id)
    if service is None or service.tenant_id != tenant.id or not service.is_active:
        raise BookingError("service_not_found")

    local_day = starts_at.astimezone(tz_of(tenant)).date()
    slots = await free_slots(session, tenant, staff_id, service, local_day, now)
    if starts_at.astimezone(UTC) not in slots:
        raise BookingError("slot_unavailable")

    appt = Appointment(
        tenant_id=tenant.id,
        customer_id=customer.id,
        staff_id=staff_id,
        service_id=service.id,
        starts_at=starts_at,
        ends_at=starts_at + timedelta(minutes=service.duration_min),
        price=service.price,
    )
    session.add(appt)
    await session.flush()
    return appt


def change_status(
    appt: Appointment,
    new: AppointmentStatus,
    payment_method: str | None = None,
    now: datetime | None = None,
) -> None:
    if new not in APPOINTMENT_TRANSITIONS.get(appt.status, ()):
        raise BookingError("bad_transition")
    if new == AppointmentStatus.DONE:
        # Tugatish = pul olindi: to'lov turisiz yopib bo'lmaydi
        if payment_method not in PAYMENT_METHODS:
            raise BookingError("payment_required")
        appt.payment_method = payment_method
        appt.paid_at = now or datetime.now(UTC)
    appt.status = new


def cancel_by_customer(appt: Appointment, now: datetime | None = None) -> None:
    if appt.status != AppointmentStatus.BOOKED:
        raise BookingError("bad_transition")
    if appt.starts_at - (now or datetime.now(UTC)) < CANCEL_LEAD:
        raise BookingError("too_late_to_cancel")
    appt.status = AppointmentStatus.CANCELLED
