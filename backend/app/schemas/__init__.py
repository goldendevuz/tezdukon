from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.models import OrderStatus, PaymentMethod, PaymentStatus, Role


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ─── Auth ─────────────────────────────────────────────────────


class LoginIn(BaseModel):
    phone: str
    password: str


class RefreshIn(BaseModel):
    refresh_token: str


class TokenOut(BaseModel):
    access_token: str
    refresh_token: str


class MiniAppAuthIn(BaseModel):
    init_data: str


# ─── Tenant / users ───────────────────────────────────────────


class TenantOut(ORM):
    id: UUID
    slug: str
    name: str
    business_type: str
    default_locale: str
    bot_username: str | None
    payment_card_number: str | None
    payment_card_holder: str | None
    delivery_fee: int
    free_delivery_km: int | None
    delivery_note_uz: str | None
    delivery_note_ru: str | None
    min_order_total: int
    allow_negative_stock: bool
    work_days_per_month: int
    timezone: str
    #: Kalitning o'zi hech qachon qaytarilmaydi
    online_payment: bool
    web_store_enabled: bool
    web_url: str
    moderation: str
    moderation_note: str | None
    #: Do'konning o'z kassasi ulangan
    own_inpay: bool
    #: Tezdukon kassasi orqali qabul qilish mumkinmi va komissiya foizi
    platform_available: bool
    platform_fee_percent: float
    platform_until: datetime | None
    online_payment_disabled: bool
    cash_disabled: bool
    ask_address: bool


class TenantUpdate(BaseModel):
    name: str | None = None
    default_locale: str | None = None
    payment_card_number: str | None = None
    payment_card_holder: str | None = None
    delivery_fee: int | None = Field(None, ge=0)
    free_delivery_km: int | None = Field(None, ge=1, le=500)
    delivery_note_uz: str | None = Field(None, max_length=200)
    delivery_note_ru: str | None = Field(None, max_length=200)
    min_order_total: int | None = Field(None, ge=0)
    allow_negative_stock: bool | None = None
    web_store_enabled: bool | None = None
    online_payment_disabled: bool | None = None
    cash_disabled: bool | None = None
    ask_address: bool | None = None
    work_days_per_month: int | None = Field(None, ge=1, le=31)


class TenantBotIn(BaseModel):
    token: str = Field(..., min_length=20)


class TenantInpayIn(BaseModel):
    api_key: str = Field(..., min_length=20, max_length=100)


class ShopInfoOut(ORM):
    business_type: str
    web_store_enabled: bool
    online_payment: bool
    cash_disabled: bool
    ask_address: bool
    slug: str
    name: str
    default_locale: str
    payment_card_number: str | None
    payment_card_holder: str | None
    delivery_fee: int
    free_delivery_km: int | None
    delivery_note_uz: str | None
    delivery_note_ru: str | None
    min_order_total: int


class UserOut(ORM):
    id: UUID
    phone: str
    full_name: str
    roles: list[str]
    locale: str
    is_active: bool
    telegram_id: int | None


class RegisterIn(BaseModel):
    business_type: Literal["shop", "barbershop"] = "shop"
    shop_name: str = Field(min_length=2, max_length=100)
    slug: str = Field(min_length=3, max_length=32)
    full_name: str = Field(min_length=2, max_length=200)
    phone: str = Field(min_length=9, max_length=20)
    password: str = Field(min_length=8, max_length=72)


class MeOut(BaseModel):
    user: UserOut
    tenant: TenantOut


class UserCreate(BaseModel):
    phone: str = Field(min_length=7, max_length=20)
    full_name: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=6)
    roles: list[Role] = []
    locale: str = "uz"


class UserUpdate(BaseModel):
    phone: str | None = Field(None, min_length=7, max_length=20)
    base_salary: int | None = Field(None, ge=0, le=10_000_000_000)
    per_delivery_bonus: int | None = Field(None, ge=0, le=100_000_000)
    revenue_percent: Decimal | None = Field(None, ge=0, le=100)
    full_name: str | None = None
    password: str | None = Field(None, min_length=6)
    roles: list[Role] | None = None
    locale: str | None = None
    is_active: bool | None = None
    telegram_id: int | None = None


# ─── Catalog ──────────────────────────────────────────────────


class CategoryOut(ORM):
    id: UUID
    name_uz: str
    name_ru: str
    sort: int
    is_active: bool


class CategoryIn(BaseModel):
    name_uz: str
    name_ru: str
    sort: int = 0
    is_active: bool = True


class BrandOut(ORM):
    id: UUID
    name: str


class ProductOut(ORM):
    id: UUID
    category_id: UUID | None
    brand_id: UUID | None
    external_id: str | None
    name_uz: str
    name_ru: str
    description_uz: str | None
    description_ru: str | None
    barcode: str | None
    image_url: str | None
    unit: str
    pack_size: int
    weight_kg: Decimal | None
    price: int
    cost_price: int
    is_active: bool
    show_in_shop: bool
    sort: int
    stock: Decimal | None = None


class ProductIn(BaseModel):
    category_id: UUID | None = None
    brand_id: UUID | None = None
    name_uz: str = Field(min_length=1)
    name_ru: str = Field(min_length=1)
    description_uz: str | None = None
    description_ru: str | None = None
    barcode: str | None = None
    image_url: str | None = None
    unit: str = "pcs"
    pack_size: int = Field(1, ge=1)
    weight_kg: Decimal | None = None
    price: int = Field(0, ge=0)
    cost_price: int = Field(0, ge=0)
    is_active: bool = True
    show_in_shop: bool = True
    sort: int = 0


class ProductPatch(BaseModel):
    category_id: UUID | None = None
    brand_id: UUID | None = None
    name_uz: str | None = None
    name_ru: str | None = None
    description_uz: str | None = None
    description_ru: str | None = None
    barcode: str | None = None
    image_url: str | None = None
    unit: str | None = None
    pack_size: int | None = Field(None, ge=1)
    price: int | None = Field(None, ge=0)
    cost_price: int | None = Field(None, ge=0)
    is_active: bool | None = None
    show_in_shop: bool | None = None
    sort: int | None = None


class ShopProductOut(ORM):
    id: UUID
    category_id: UUID | None
    name_uz: str
    name_ru: str
    description_uz: str | None
    description_ru: str | None
    image_url: str | None
    unit: str
    price: int
    in_stock: bool = True
    stock_qty: float | None = None
    stock_status: str = "in"


class ShopCatalogOut(BaseModel):
    categories: list[CategoryOut]
    products: list[ShopProductOut]


# ─── Inventory ────────────────────────────────────────────────


class MovementIn(BaseModel):
    product_id: UUID
    kind: str = Field(pattern="^(receipt|writeoff|adjustment)$")
    #: receipt/writeoff uchun musbat son; adjustment uchun — haqiqiy sanalgan qoldiq
    qty: Decimal
    unit_cost: int | None = Field(None, ge=0)
    expires_on: date | None = None
    note: str | None = None


class MovementOut(ORM):
    id: UUID
    product_id: UUID
    warehouse_id: UUID
    kind: str
    qty: Decimal
    unit_cost: int | None
    expires_on: date | None
    order_id: UUID | None
    note: str | None
    created_at: datetime


class StockRow(BaseModel):
    product_id: UUID
    name_uz: str
    name_ru: str
    category_id: UUID | None
    unit: str
    qty: Decimal
    price: int
    cost_price: int
    #: Qoldiq kamida bir marta kiritilgan/sanalgan (0 ham «sanalgan»)
    counted: bool = False
    barcode: str | None = None


# ─── Orders ───────────────────────────────────────────────────


class OrderLineIn(BaseModel):
    product_id: UUID
    qty: Decimal = Field(gt=0, le=10000)


class OrderCreateIn(BaseModel):
    items: list[OrderLineIn] = Field(min_length=1, max_length=200)
    contact_name: str = Field(min_length=1, max_length=200)
    #: Telegram orqali ulashilgan yoki qo'lda kiritilgan — ikkisi ham ixtiyoriy
    contact_phone: str = Field("", max_length=20)
    address: str = Field("", max_length=500)
    payment_method: PaymentMethod = PaymentMethod.CASH
    comment: str | None = Field(None, max_length=1000)
    latitude: Decimal | None = None
    longitude: Decimal | None = None


class PanelOrderIn(OrderCreateIn):
    #: Offline kiritilganda xodim ko'rgan jami; server narxi farq qilsa buyurtma yozilmaydi
    expected_total: int | None = Field(None, ge=0)


class OrderItemOut(ORM):
    id: UUID
    product_id: UUID | None
    name: str
    unit_price: int
    qty: Decimal
    line_total: int


class CourierOut(ORM):
    id: UUID
    full_name: str
    phone: str


class OrderOut(ORM):
    id: UUID
    number: int
    status: OrderStatus
    channel: str
    payment_method: PaymentMethod
    payment_status: PaymentStatus
    has_receipt: bool = False
    contact_name: str
    contact_phone: str
    address: str
    latitude: Decimal | None
    longitude: Decimal | None
    comment: str | None
    courier: CourierOut | None
    subtotal: int
    delivery_fee: int
    total: int
    created_at: datetime
    confirmed_at: datetime | None
    delivered_at: datetime | None
    items: list[OrderItemOut]


class OrderStatusIn(BaseModel):
    status: OrderStatus


class OrderPatch(BaseModel):
    #: Operator yoki ega mijoz bilan kelishgan yetkazish haqi
    delivery_fee: int | None = Field(None, ge=0, le=100_000_000)
    courier_id: UUID | None = None
    payment_status: PaymentStatus | None = None
    comment: str | None = None


class Page[T](BaseModel):
    items: list[T]
    total: int


class DashboardOut(BaseModel):
    orders_today: int
    revenue_today: int
    expected_today: int
    new_orders: int
    delivering: int
    pending_payment_checks: int
    products_without_price: int
