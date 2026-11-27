from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Numeric,
    String,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.ids import uuid7
from app.models.base import Base, IdMixin, TenantMixin


class Warehouse(IdMixin, TenantMixin, Base):
    __tablename__ = "warehouses"

    name: Mapped[str] = mapped_column(String(120))
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)


class MovementKind(StrEnum):
    RECEIPT = "receipt"  # kirim (yetkazib beruvchidan)
    SALE = "sale"  # buyurtma / POS sotuvi
    RETURN = "return"  # qaytarish (bekor qilingan buyurtma ham)
    WRITEOFF = "writeoff"  # hisobdan chiqarish (muddati o'tgan, buzilgan)
    ADJUSTMENT = "adjustment"  # inventarizatsiya tuzatishi


class StockMovement(IdMixin, TenantMixin, Base):
    """
    Ombor harakatlari jurnali — faqat qo'shiladi, o'zgartirilmaydi.
    Qoldiq (`StockLevel`) shu jurnalning yig'indisi bilan bir tranzaksiyada yangilanadi.
    """

    __tablename__ = "stock_movements"

    warehouse_id: Mapped[UUID] = mapped_column(
        Uuid, ForeignKey("warehouses.id", ondelete="CASCADE"), index=True
    )
    product_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("products.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(16))
    #: Ishorali miqdor: kirim musbat, chiqim manfiy
    qty: Mapped[Decimal] = mapped_column(Numeric(12, 3))
    unit_cost: Mapped[int | None] = mapped_column(BigInteger)
    expires_on: Mapped[date | None] = mapped_column(Date)
    order_id: Mapped[UUID | None] = mapped_column(
        Uuid, ForeignKey("orders.id", ondelete="SET NULL"), index=True
    )
    note: Mapped[str | None] = mapped_column(String(500))
    created_by_id: Mapped[UUID | None] = mapped_column(Uuid, ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )


class StockLevel(TenantMixin, Base):
    __tablename__ = "stock_levels"
    __table_args__ = (UniqueConstraint("warehouse_id", "product_id"),)

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid7)
    warehouse_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("warehouses.id", ondelete="CASCADE"))
    product_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("products.id", ondelete="CASCADE"), index=True)
    qty: Mapped[Decimal] = mapped_column(Numeric(12, 3), default=Decimal(0))
