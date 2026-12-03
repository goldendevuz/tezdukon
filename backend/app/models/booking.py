"""Navbat (booking) domeni: xizmatlar, ish jadvali va navbatlar."""

from datetime import datetime, time
from enum import StrEnum
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Time,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TenantMixin, TimestampMixin


class BookingService(IdMixin, TenantMixin, TimestampMixin, Base):
    """Xizmat: soch olish, soqol va h.k. Narx — butun so'm."""

    __tablename__ = "booking_services"

    name: Mapped[str] = mapped_column(String(120))
    duration_min: Mapped[int] = mapped_column(Integer)
    price: Mapped[int] = mapped_column(BigInteger, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class WorkingHours(IdMixin, TenantMixin, Base):
    """Xodimning haftalik ish vaqti (0 = dushanba). Yozuv yo'q kun = dam olish."""

    __tablename__ = "working_hours"
    __table_args__ = (UniqueConstraint("tenant_id", "user_id", "weekday"),)

    user_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True)
    weekday: Mapped[int] = mapped_column(SmallInteger)
    start_time: Mapped[time] = mapped_column(Time)
    end_time: Mapped[time] = mapped_column(Time)


class AppointmentStatus(StrEnum):
    BOOKED = "booked"
    ARRIVED = "arrived"
    IN_SERVICE = "in_service"
    DONE = "done"
    CANCELLED = "cancelled"
    NO_SHOW = "no_show"


#: Vaqtni band qiladigan holatlar
PAYMENT_METHODS = ("cash", "card_transfer")

ACTIVE_STATUSES = (AppointmentStatus.BOOKED, AppointmentStatus.ARRIVED, AppointmentStatus.IN_SERVICE)

APPOINTMENT_TRANSITIONS: dict[str, tuple[str, ...]] = {
    AppointmentStatus.BOOKED: (
        AppointmentStatus.ARRIVED,
        AppointmentStatus.IN_SERVICE,
        AppointmentStatus.CANCELLED,
        AppointmentStatus.NO_SHOW,
    ),
    AppointmentStatus.ARRIVED: (
        AppointmentStatus.IN_SERVICE,
        AppointmentStatus.CANCELLED,
        AppointmentStatus.NO_SHOW,
    ),
    AppointmentStatus.IN_SERVICE: (AppointmentStatus.DONE,),
    AppointmentStatus.DONE: (),
    AppointmentStatus.CANCELLED: (),
    AppointmentStatus.NO_SHOW: (),
}


class Appointment(IdMixin, TenantMixin, TimestampMixin, Base):
    __tablename__ = "appointments"
    __table_args__ = (Index("ix_appointments_tenant_staff_starts", "tenant_id", "staff_id", "starts_at"),)

    customer_id: Mapped[UUID] = mapped_column(
        Uuid, ForeignKey("customers.id", ondelete="CASCADE"), index=True
    )
    staff_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"))
    service_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("booking_services.id", ondelete="RESTRICT"))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(16), default=AppointmentStatus.BOOKED)
    #: Navbat olingan paytdagi narx: keyin xizmat narxi o'zgarsa ham tarix buzilmaydi
    price: Mapped[int] = mapped_column(BigInteger, default=0)
    reminded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    #: Kassa: xizmat tugaganda qanday to'langani va qachon. Daromad faqat to'langan navbatlardan.
    payment_method: Mapped[str | None] = mapped_column(String(16))
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
