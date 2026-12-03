from datetime import date, datetime, time
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ServiceIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    duration_min: int = Field(ge=5, le=480)
    price: int = Field(ge=0)
    is_active: bool = True


class ServiceOut(ServiceIn):
    model_config = ConfigDict(from_attributes=True)
    id: UUID


class BarberOut(BaseModel):
    id: UUID
    full_name: str


class HoursIn(BaseModel):
    weekday: int = Field(ge=0, le=6)
    start_time: time
    end_time: time


class HoursOut(HoursIn):
    model_config = ConfigDict(from_attributes=True)


class SlotsOut(BaseModel):
    day: date
    slots: list[datetime]


class AppointmentIn(BaseModel):
    staff_id: UUID
    service_id: UUID
    starts_at: datetime


class AppointmentOut(BaseModel):
    id: UUID
    staff_id: UUID
    staff_name: str
    service_id: UUID
    service_name: str
    customer_name: str
    customer_phone: str | None
    starts_at: datetime
    ends_at: datetime
    status: str
    price: int
    payment_method: str | None = None


class InvoiceIn(BaseModel):
    #: Sartarosh mijoz uchun o'zi belgilagan narx (butun so'm)
    price: int = Field(ge=0, le=100_000_000)


class StatusIn(BaseModel):
    status: str
    #: "done" uchun majburiy: cash | card_transfer
    payment_method: str | None = None


class BarberTotal(BaseModel):
    staff_id: UUID
    staff_name: str
    done_count: int
    total: int


class CashboxOut(BaseModel):
    day: date
    collected_total: int
    by_method: dict[str, int]
    done_count: int
    no_show_count: int
    cancelled_count: int
    expected_total: int
    by_barber: list[BarberTotal]
