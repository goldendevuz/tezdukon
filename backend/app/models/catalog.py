from decimal import Decimal
from uuid import UUID

from sqlalchemy import BigInteger, Boolean, ForeignKey, Integer, Numeric, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TenantMixin, TimestampMixin


class Category(IdMixin, TenantMixin, Base):
    __tablename__ = "categories"

    name_uz: Mapped[str] = mapped_column(String(120))
    name_ru: Mapped[str] = mapped_column(String(120))
    sort: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Brand(IdMixin, TenantMixin, Base):
    __tablename__ = "brands"
    __table_args__ = (UniqueConstraint("tenant_id", "name"),)

    name: Mapped[str] = mapped_column(String(120))


class Unit:
    PCS = "pcs"  # dona
    KG = "kg"  # tarozida


class Product(IdMixin, TenantMixin, TimestampMixin, Base):
    __tablename__ = "products"
    __table_args__ = (UniqueConstraint("tenant_id", "external_id"),)

    category_id: Mapped[UUID | None] = mapped_column(
        Uuid, ForeignKey("categories.id", ondelete="SET NULL"), index=True
    )
    brand_id: Mapped[UUID | None] = mapped_column(Uuid, ForeignKey("brands.id", ondelete="SET NULL"))
    #: Boshqa tizimdagi ID (masalan, DoctorSales eksportidagi "d0_12")
    external_id: Mapped[str | None] = mapped_column(String(64))

    name_uz: Mapped[str] = mapped_column(String(255))
    name_ru: Mapped[str] = mapped_column(String(255))
    description_uz: Mapped[str | None] = mapped_column(String(2000))
    description_ru: Mapped[str | None] = mapped_column(String(2000))
    barcode: Mapped[str | None] = mapped_column(String(64), index=True)
    image_url: Mapped[str | None] = mapped_column(String(500))

    unit: Mapped[str] = mapped_column(String(8), default=Unit.PCS)
    #: Blokdagi dona soni (ombor qabul qilishda qulaylik uchun)
    pack_size: Mapped[int] = mapped_column(Integer, default=1)
    weight_kg: Mapped[Decimal | None] = mapped_column(Numeric(10, 3))

    #: Sotuv narxi, so'mda (butun son)
    price: Mapped[int] = mapped_column(BigInteger, default=0)
    #: Kirim (tannarx), so'mda
    cost_price: Mapped[int] = mapped_column(BigInteger, default=0)

    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    #: Mini App'da ko'rinadimi (narx qo'yilmagan mahsulot ko'rsatilmaydi)
    show_in_shop: Mapped[bool] = mapped_column(Boolean, default=True)
    sort: Mapped[int] = mapped_column(Integer, default=0)
