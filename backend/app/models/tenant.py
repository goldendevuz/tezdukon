from datetime import UTC, datetime, timedelta
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
    false,
    true,
)
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from app.core.config import get_settings
from app.models.base import Base, IdMixin, TenantMixin, TimestampMixin


class Moderation(StrEnum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class BusinessType(StrEnum):
    """Biznes turi: har turning o'z imkoniyatlari bor (do'kon: katalog va buyurtma; sartaroshxona: navbat)."""

    SHOP = "shop"
    BARBERSHOP = "barbershop"


class Tenant(IdMixin, TimestampMixin, Base):
    """Tenant — bitta biznes (masalan, diler). Har tenant o'z Telegram botiga ega."""

    __tablename__ = "tenants"

    slug: Mapped[str] = mapped_column(String(64), unique=True)
    name: Mapped[str] = mapped_column(String(200))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    business_type: Mapped[str] = mapped_column(String(16), default=BusinessType.SHOP, server_default="shop")
    default_locale: Mapped[str] = mapped_column(String(5), default="uz")

    # Telegram bot (mijozlar shu bot va uning Mini App'i orqali buyurtma beradi)
    bot_token: Mapped[str | None] = mapped_column(String(100))
    bot_username: Mapped[str | None] = mapped_column(String(64))
    webhook_secret: Mapped[str | None] = mapped_column(String(64))

    # Kartaga o'tkazma uchun rekvizitlar (mijozga ko'rsatiladi, chek botga yuboriladi)
    payment_card_number: Mapped[str | None] = mapped_column(String(32))
    payment_card_holder: Mapped[str | None] = mapped_column(String(100))

    # Xaridorlar onlayn to'lashi uchun do'konning o'z inPAY kassasi (API v2)
    inpay_api_key: Mapped[str | None] = mapped_column(String(100))
    inpay_webhook_secret: Mapped[str | None] = mapped_column(String(100))

    #: Tezdukon kassasiga birinchi to'lov vaqti va oxirgi yuborilgan ogohlantirish (qolgan kun)
    platform_since: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    platform_warned: Mapped[int | None] = mapped_column(Integer)

    #: Egasi onlayn to'lovni butunlay o'chirib qo'ygan (o'z kaliti bo'lsa ham, Tezdukon kassasi ham)
    online_payment_disabled: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    #: Egasi naqd to'lovni o'chirib qo'yishi mumkin (faqat karta/onlayn)
    cash_disabled: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    #: Mijozdan yetkazib berish manzilini so'rash (o'chirilsa, manzil va joylashuv so'ralmaydi)
    ask_address: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())

    delivery_fee: Mapped[int] = mapped_column(BigInteger, default=0)
    #: Shu masofagacha yetkazish bepul; uzoqroqqa narx kelishiladi. Bo'sh — masofa cheklovi yo'q
    free_delivery_km: Mapped[int | None] = mapped_column(Integer)
    min_order_total: Mapped[int] = mapped_column(BigInteger, default=0)
    #: Yetkazish shartlari mijoz tilida (masalan, "Qo'qon shahri ichida bepul")
    delivery_note_uz: Mapped[str | None] = mapped_column(String(200))
    delivery_note_ru: Mapped[str | None] = mapped_column(String(200))

    @property
    def web_url(self) -> str:
        """Do'konning brauzerdagi manzili: <slug>.<asosiy domen>."""
        scheme, _, host = get_settings().public_url.rstrip("/").partition("://")
        return f"{scheme}://{self.slug}.{host.removeprefix('www.')}"

    @property
    def online_payment(self) -> bool:
        """O'z kaliti bo'lmasa, tasdiqlangan do'konda standart bo'yicha Tezdukon kassasi ishlaydi.

        Egasi xohlasa onlayn to'lovni butunlay o'chirib, faqat naqd/karta bilan savdo qilishi mumkin.
        """
        if self.online_payment_disabled:
            return False
        return bool(self.inpay_api_key) or self.platform_available

    @property
    def own_inpay(self) -> bool:
        return bool(self.inpay_api_key)

    @property
    def platform_available(self) -> bool:
        if self.platform_until and self.platform_until <= datetime.now(UTC):
            return False
        return bool(get_settings().inpay_api_key) and self.approved

    @property
    def platform_until(self) -> datetime | None:
        """Tezdukon kassasi shu vaqtgacha; hali to'lov bo'lmagan bo'lsa — cheklanmagan."""
        if self.platform_since is None:
            return None
        return self.platform_since + timedelta(days=get_settings().platform_grace_days)

    @property
    def platform_fee_percent(self) -> float:
        return get_settings().platform_fee_percent

    @property
    def order_delivery_fee(self) -> int:
        """Buyurtmaga avtomatik qo'shiladigan yetkazish haqi."""
        return 0 if self.free_delivery_km or self.delivery_note_uz else self.delivery_fee

    #: Tezdukon obunasi to'langan muddat; bo'sh bo'lsa — hali sinov davri
    paid_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    #: Moderatsiya (services/onboarding.py); qo'lda ochilgan do'konlar tasdiqlangan hisoblanadi
    moderation: Mapped[str] = mapped_column(
        String(10), default=Moderation.APPROVED, server_default="approved"
    )
    moderation_note: Mapped[str | None] = mapped_column(String(500))
    moderated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    self_registered: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())

    @property
    def approved(self) -> bool:
        return self.moderation in (None, Moderation.APPROVED)

    #: Brauzerdagi veb-vitrina (/s/<slug>): Telegramsiz xaridorlar ham buyurtma bera oladi
    web_store_enabled: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())

    #: AI sotuvchi mijozlarning matnli xabarlariga javob beradi (xabarlar AI provayderga yuboriladi)
    ai_seller_enabled: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())

    #: Inventarizatsiya tugaguncha qoldiq manfiyga tushishiga ruxsat
    allow_negative_stock: Mapped[bool] = mapped_column(Boolean, default=True)

    #: Davomat sanasi va hisobotlar shu vaqt zonasida hisoblanadi (IANA nomi)
    timezone: Mapped[str] = mapped_column(String(40), default="Asia/Tashkent", server_default="Asia/Tashkent")
    #: Oylik oklad shu kunlar soniga bo'linadi (ishlangan kun / norma)
    work_days_per_month: Mapped[int] = mapped_column(Integer, default=26, server_default="26")

    # SalesDoc CRM integratsiyasi (bot orqali kelgan buyurtmalarni shu tizimga yuborish).
    # Bo'sh bo'lsa — bu tenant uchun integratsiya o'chirilgan.
    salesdoc_login: Mapped[str | None] = mapped_column(String(100))
    salesdoc_password: Mapped[str | None] = mapped_column(String(100))
    salesdoc_agent_sd: Mapped[str | None] = mapped_column(String(32))
    salesdoc_price_type_sd: Mapped[str | None] = mapped_column(String(32))
    salesdoc_warehouse_sd: Mapped[str | None] = mapped_column(String(32))
    salesdoc_client_category_sd: Mapped[str | None] = mapped_column(String(32))


class Role(StrEnum):
    OWNER = "owner"
    ADMIN = "admin"
    OPERATOR = "operator"  # buyurtmalarni qabul qiladi
    WAREHOUSE = "warehouse"
    CASHIER = "cashier"
    COURIER = "courier"
    BARBER = "barber"  # navbat oladigan xodim (sartarosh, usta)


class User(IdMixin, TenantMixin, TimestampMixin, Base):
    """Xodim — web panelga kiradi. Bir xodim bir nechta rolga ega bo'lishi mumkin."""

    __tablename__ = "users"
    __table_args__ = (UniqueConstraint("tenant_id", "phone"),)

    phone: Mapped[str] = mapped_column(String(20))
    full_name: Mapped[str] = mapped_column(String(200))
    password_hash: Mapped[str] = mapped_column(String(100))
    roles: Mapped[list[str]] = mapped_column(ARRAY(String(20)), default=list)
    locale: Mapped[str] = mapped_column(String(5), default="uz")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    #: Bot orqali bildirishnoma olish uchun
    telegram_id: Mapped[int | None] = mapped_column(BigInteger)

    #: @tezdukon_bot kabinetiga ulangan Telegram hisobi — faqat tasdiqlangan kontakt orqali yoziladi
    platform_telegram_id: Mapped[int | None] = mapped_column(BigInteger, index=True)

    # Ish haqi shartlari (so'mda). Faqat ega/administrator ko'radi va o'zgartiradi.
    base_salary: Mapped[int] = mapped_column(BigInteger, default=0, server_default="0")
    #: Har yetkazilgan buyurtma (kuryer) uchun qo'shimcha to'lov
    per_delivery_bonus: Mapped[int] = mapped_column(BigInteger, default=0, server_default="0")
    #: Yetkazilgan buyurtmalar tovar summasidan foiz (kuryer), masalan 1.50
    revenue_percent: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=0, server_default="0")

    @property
    def is_owner(self) -> bool:
        return Role.OWNER in self.roles

    def has_any(self, *roles: Role) -> bool:
        """Egasi (owner) hamma narsaga ruxsatli."""
        return self.is_owner or any(r in self.roles for r in roles)


class Customer(IdMixin, TenantMixin, TimestampMixin, Base):
    """B2C mijoz — tenant boti orqali keladi."""

    __tablename__ = "customers"
    __table_args__ = (UniqueConstraint("tenant_id", "telegram_id"),)

    #: UUID'ga o'tishdan oldingi raqam — SalesDoc'dagi mijoz kodi o'zgarmasligi uchun
    legacy_id: Mapped[int | None] = mapped_column(BigInteger)
    telegram_id: Mapped[int | None] = mapped_column(BigInteger)
    telegram_username: Mapped[str | None] = mapped_column(String(64))
    full_name: Mapped[str] = mapped_column(String(200), default="")
    phone: Mapped[str | None] = mapped_column(String(20))
    locale: Mapped[str] = mapped_column(String(5), default="uz")
    address: Mapped[str | None] = mapped_column(String(500))
    note: Mapped[str | None] = mapped_column(String(500))
