from datetime import datetime
from decimal import Decimal
from enum import StrEnum
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IdMixin, TenantMixin, TimestampMixin
from app.models.tenant import Customer, User


class OrderStatus(StrEnum):
    NEW = "new"  # mijoz yubordi
    CONFIRMED = "confirmed"  # operator tasdiqladi, ombordan chiqarildi
    DELIVERING = "delivering"  # kuryerda
    DELIVERED = "delivered"
    CANCELLED = "cancelled"


#: Ruxsat etilgan holat o'tishlari
TRANSITIONS: dict[str, set[str]] = {
    OrderStatus.NEW: {OrderStatus.CONFIRMED, OrderStatus.CANCELLED},
    OrderStatus.CONFIRMED: {OrderStatus.DELIVERING, OrderStatus.DELIVERED, OrderStatus.CANCELLED},
    OrderStatus.DELIVERING: {OrderStatus.DELIVERED, OrderStatus.CANCELLED},
    OrderStatus.DELIVERED: set(),
    OrderStatus.CANCELLED: set(),
}


class PaymentMethod(StrEnum):
    CASH = "cash"
    CARD_TRANSFER = "card_transfer"  # kartaga o'tkazma, chek botga yuboriladi
    ONLINE = "online"  # do'konning inPAY kassasi orqali, avtomatik tasdiqlanadi


class PaymentStatus(StrEnum):
    UNPAID = "unpaid"
    PENDING_CHECK = "pending_check"  # chek yuborilgan, tekshirish kutilmoqda
    PAID = "paid"


class OrderChannel(StrEnum):
    MINIAPP = "miniapp"
    PANEL = "panel"  # operator telefon orqali kiritdi
    POS = "pos"


class Order(IdMixin, TenantMixin, TimestampMixin, Base):
    __tablename__ = "orders"
    __table_args__ = (UniqueConstraint("tenant_id", "number"),)

    number: Mapped[int] = mapped_column(Integer)
    customer_id: Mapped[UUID | None] = mapped_column(
        Uuid, ForeignKey("customers.id", ondelete="SET NULL"), index=True
    )
    status: Mapped[str] = mapped_column(String(16), default=OrderStatus.NEW, index=True)
    channel: Mapped[str] = mapped_column(String(16), default=OrderChannel.MINIAPP)

    payment_method: Mapped[str] = mapped_column(String(16), default=PaymentMethod.CASH)
    payment_status: Mapped[str] = mapped_column(String(16), default=PaymentStatus.UNPAID)
    #: Telegram file_id — mijoz yuborgan to'lov cheki surati
    payment_receipt_file_id: Mapped[str | None] = mapped_column(String(255))

    #: Onlayn to'lov: inPAY identifikatori, to'lov sahifasi va u ochilgan summa
    payment_provider_id: Mapped[str | None] = mapped_column(String(64), unique=True)
    payment_url: Mapped[str | None] = mapped_column(String(500))
    payment_amount: Mapped[int | None] = mapped_column(BigInteger)

    #: To'lov qaysi kassada ochilgan: shop | platform
    payment_account: Mapped[str | None] = mapped_column(String(8))
    #: Faqat Tezdukon kassasiga tushgan pul uchun: komissiya va do'konga o'tkazilgan vaqt
    payment_commission: Mapped[int | None] = mapped_column(BigInteger)
    paid_out_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    contact_name: Mapped[str] = mapped_column(String(200), default="")
    contact_phone: Mapped[str] = mapped_column(String(20), default="")
    address: Mapped[str] = mapped_column(String(500), default="")
    latitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))
    longitude: Mapped[Decimal | None] = mapped_column(Numeric(9, 6))
    comment: Mapped[str | None] = mapped_column(String(1000))

    courier_id: Mapped[UUID | None] = mapped_column(Uuid, ForeignKey("users.id", ondelete="SET NULL"))
    warehouse_id: Mapped[UUID | None] = mapped_column(Uuid, ForeignKey("warehouses.id", ondelete="SET NULL"))

    subtotal: Mapped[int] = mapped_column(BigInteger, default=0)
    delivery_fee: Mapped[int] = mapped_column(BigInteger, default=0)
    total: Mapped[int] = mapped_column(BigInteger, default=0)

    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    #: SalesDoc'dagi setOrder code_1C — muvaffaqiyatli yuborilgach saqlanadi (qayta yuborishni oldini oladi)
    salesdoc_code: Mapped[str | None] = mapped_column(String(64))

    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="order", cascade="all, delete-orphan", lazy="selectin"
    )
    customer: Mapped[Customer | None] = relationship(lazy="joined")
    courier: Mapped[User | None] = relationship(lazy="joined")


class OrderItem(IdMixin, Base):
    __tablename__ = "order_items"

    order_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    product_id: Mapped[UUID | None] = mapped_column(Uuid, ForeignKey("products.id", ondelete="SET NULL"))
    #: Buyurtma paytidagi nom va narx (keyin mahsulot o'zgarsa ham tarix saqlanadi)
    name: Mapped[str] = mapped_column(String(255))
    unit_price: Mapped[int] = mapped_column(BigInteger)
    qty: Mapped[Decimal] = mapped_column(Numeric(12, 3))
    line_total: Mapped[int] = mapped_column(BigInteger)

    order: Mapped[Order] = relationship(back_populates="items")
