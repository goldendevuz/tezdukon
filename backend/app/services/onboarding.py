"""
O'zi ro'yxatdan o'tish va moderatsiya.

Holatlar: pending → approved | rejected; rejected → (egasi tuzatib qayta yuboradi) → pending.

- pending: do'kon bepul imkoniyatlar bilan to'liq ishlaydi. Faqat Tezdukon hisobidan pul yoki
  resurs sarflaydigan narsalar (Tezdukon kassasi, AI) tasdiqdan keyin ochiladi.
- rejected: xaridorlar uchun yopiladi, panel va ma'lumotlar egasida qoladi, sabab ko'rsatiladi.
- Qoidabuzarlik og'ir bo'lsa administrator bloklaydi (`is_active=False`) — panelga ham kirilmaydi.
"""

import re
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password, normalize_phone
from app.models import BusinessType, Moderation, Role, Tenant, User
from app.services import inventory

SLUG = re.compile(r"[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])")
#: Tizim subdomenlari va chalg'ituvchi nomlar
RESERVED = frozenset(
    "www app panel api admin mail smtp ftp ns1 ns2 cdn static assets media img blog docs help "
    "support status dev test staging demo shop store pay payment payments billing login register "
    "auth secure tezdukon".split()
)
#: Barcha yangi arizalar uchun soatlik chegara (ommaviy soxta ro'yxatdan o'tishga qarshi)
SIGNUPS_PER_HOUR = 20

#: Rad etish sabablari (administrator tugmalari); matn panelda egasiga ko'rsatiladi
REASONS = {
    "info": "Do'kon nomi yoki ma'lumotlari yetarli emas. To'ldirib qayta yuboring.",
    "goods": "Sotilayotgan mahsulotlar qoidalarimizga mos emas.",
    "duplicate": "Bu do'kon allaqachon ro'yxatdan o'tgan.",
}


class OnboardingError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def check_slug(slug: str) -> str:
    slug = slug.strip().lower()
    if not SLUG.fullmatch(slug) or "--" in slug:
        raise OnboardingError("bad_slug")
    if slug in RESERVED:
        raise OnboardingError("slug_taken")
    return slug


async def register(
    session: AsyncSession,
    *,
    shop_name: str,
    slug: str,
    full_name: str,
    phone: str,
    password: str,
    business_type: str = BusinessType.SHOP,
) -> User:
    slug = check_slug(slug)
    phone = normalize_phone(phone)
    if not 10 <= len(phone) <= 16:
        raise OnboardingError("bad_phone")
    # Parallel so'rovlar chegaralardan o'tib ketmasin (tranzaksiya tugaguncha qulf)
    await session.execute(text("SELECT pg_advisory_xact_lock(hashtext('tezdukon.signup'))"))
    if await session.scalar(select(Tenant.id).where(Tenant.slug == slug)):
        raise OnboardingError("slug_taken")
    waiting = await session.scalar(
        select(Tenant.id)
        .join(User, User.tenant_id == Tenant.id)
        .where(User.phone == phone, Tenant.moderation != Moderation.APPROVED)
        .limit(1)
    )
    if waiting:
        raise OnboardingError("phone_has_pending")
    recent = await session.scalar(
        select(func.count(Tenant.id)).where(
            Tenant.self_registered.is_(True),
            Tenant.created_at > datetime.now(UTC) - timedelta(hours=1),
        )
    )
    if recent >= SIGNUPS_PER_HOUR:
        raise OnboardingError("too_many_signups")

    # Bot hali ulanmagan bo'lsa ham do'kon brauzerda ishlaydi
    tenant = Tenant(
        slug=slug,
        name=shop_name.strip(),
        business_type=business_type,
        moderation=Moderation.PENDING,
        self_registered=True,
        web_store_enabled=True,
    )
    session.add(tenant)
    try:
        await session.flush()
    except IntegrityError as e:
        raise OnboardingError("slug_taken") from e
    user = User(
        tenant_id=tenant.id,
        phone=phone,
        full_name=full_name.strip(),
        password_hash=hash_password(password),
        roles=[Role.OWNER.value],
    )
    session.add(user)
    if business_type == BusinessType.SHOP:
        await inventory.default_warehouse(session, tenant.id)
    await session.commit()
    return user


def moderate(tenant: Tenant, action: str, note: str | None = None) -> None:
    """action: approve | reject | block."""
    if action == "approve":
        tenant.moderation, tenant.moderation_note, tenant.is_active = Moderation.APPROVED, None, True
    elif action == "reject":
        if not note or not note.strip():
            raise OnboardingError("reason_required")
        tenant.moderation, tenant.moderation_note = Moderation.REJECTED, note.strip()[:500]
    elif action == "block":
        tenant.moderation, tenant.is_active = Moderation.REJECTED, False
        tenant.moderation_note = (note or "").strip()[:500] or tenant.moderation_note
    else:
        raise OnboardingError("bad_action")
    tenant.moderated_at = datetime.now(UTC)


def resubmit(tenant: Tenant) -> None:
    if tenant.moderation != Moderation.REJECTED:
        raise OnboardingError("not_rejected")
    tenant.moderation = Moderation.PENDING
