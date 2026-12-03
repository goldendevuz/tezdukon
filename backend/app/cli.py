"""
Boshqaruv buyruqlari:

    uv run python -m app.cli create-tenant <slug> "<nomi>" --owner-phone ... --owner-password ...
    uv run python -m app.cli set-bot <slug> <bot_token>          # token + webhook o'rnatadi
    uv run python -m app.cli import-catalog <slug> data/catalog_azizon_quqon.csv
    uv run python -m app.cli polling <slug>                      # lokal test uchun (webhooksiz)
    uv run python -m app.cli setup-platform-bot                  # @tezdukon_bot profili (uz/ru)
    uv run python -m app.cli ai-seller <slug> on|off             # AI sotuvchi (standart: o'chiq)
    uv run python -m app.cli extend <slug> --days 30             # obunani qo'lda uzaytirish
    uv run python -m app.cli payouts                             # do'konlarga qarz (Tezdukon kassasi)
    uv run python -m app.cli moderate <slug> approve|reject|block --reason "..."
    uv run python -m app.cli payout <slug>                       # o'tkazib berilganini belgilash
    uv run python -m app.cli tenants [--status pending]          # do'konlar ro'yxati
    uv run python -m app.cli broadcast "matn" [--dry-run]        # barcha faol do'kon egalariga xabar
"""

import argparse
import asyncio
import secrets
from datetime import UTC, datetime, timedelta

from aiogram.types import MenuButtonWebApp, WebAppInfo
from sqlalchemy import select, update

from app.bot import platform, runtime
from app.core.config import get_settings
from app.core.db import SessionLocal
from app.core.security import hash_password, normalize_phone
from app.models import Order, Role, Tenant, User
from app.services import ai, billing, onboarding, shop_payments
from app.services.catalog_import import import_csv


async def _tenant(session, slug: str) -> Tenant:
    tenant = await session.scalar(select(Tenant).where(Tenant.slug == slug))
    if tenant is None:
        raise SystemExit(f"tenant topilmadi: {slug}")
    return tenant


async def create_tenant(a) -> None:
    async with SessionLocal() as session:
        tenant = Tenant(slug=a.slug, name=a.name)
        session.add(tenant)
        await session.flush()
        session.add(
            User(
                tenant_id=tenant.id,
                phone=normalize_phone(a.owner_phone),
                full_name=a.owner_name,
                password_hash=hash_password(a.owner_password),
                roles=[Role.OWNER.value],
            )
        )
        await session.commit()
        print(f"tenant #{tenant.id} {tenant.slug} yaratildi")


async def set_bot(a) -> None:
    async with SessionLocal() as session:
        tenant = await _tenant(session, a.slug)
        bot = runtime.get_bot(a.token)
        me = await bot.get_me()
        tenant.bot_token = a.token
        tenant.bot_username = me.username
        tenant.webhook_secret = secrets.token_urlsafe(32)
        await session.commit()
        if not a.no_webhook:
            url = f"{get_settings().public_url.rstrip('/')}/tg/{tenant.slug}"
            await bot.set_webhook(url, secret_token=tenant.webhook_secret, drop_pending_updates=True)
            print(f"@{me.username} -> {url}")
        # Barcha chatlar uchun pastki "Do'kon" tugmasi — Mini App'ni ochadi
        await bot.set_chat_menu_button(
            menu_button=MenuButtonWebApp(
                text="🛒 Do‘kon", web_app=WebAppInfo(url=runtime.shop_url(get_settings().public_url, tenant))
            )
        )
        await runtime.close_all()


async def catalog(a) -> None:
    async with SessionLocal() as session:
        tenant = await _tenant(session, a.slug)
        stats = await import_csv(session, tenant, a.path)
        await session.commit()
        print(stats)


async def polling(a) -> None:
    async with SessionLocal() as session:
        tenant = await _tenant(session, a.slug)
    if not tenant.bot_token:
        raise SystemExit("avval set-bot")
    runtime.setup()
    bot = runtime.get_bot(tenant.bot_token)
    await bot.delete_webhook()
    await runtime.dp.start_polling(bot, tenant_id=tenant.id)


async def ai_seller(a) -> None:
    async with SessionLocal() as session:
        tenant = await _tenant(session, a.slug)
        tenant.ai_seller_enabled = a.state == "on"
        await session.commit()
    print(f"{tenant.slug}: AI sotuvchi {a.state}")
    if a.state == "on" and not ai.enabled():
        print("Diqqat: AI_BASE_URL yoki AI_API_KEY bo'sh — AI javob bermaydi")


async def set_type(a) -> None:
    async with SessionLocal() as session:
        tenant = await _tenant(session, a.slug)
        tenant.business_type = a.business_type
        await session.commit()
        print(f"{tenant.slug}: biznes turi = {tenant.business_type}")


async def extend(a) -> None:
    async with SessionLocal() as session:
        tenant = await _tenant(session, a.slug)
        tenant.paid_until = billing.access(tenant).until + timedelta(days=a.days)
        await session.commit()
        print(f"{tenant.slug}: obuna {tenant.paid_until:%d.%m.%Y} gacha")


async def payouts(_a) -> None:
    async with SessionLocal() as session:
        for tenant in await session.scalars(select(Tenant).order_by(Tenant.slug)):
            count, total, fee = await shop_payments.owed(session, tenant.id)
            if count:
                due = total - fee
                print(f"{tenant.slug}: {count} buyurtma, {total} - komissiya {fee} = {due} so'm")


async def payout(a) -> None:
    async with SessionLocal() as session:
        tenant = await _tenant(session, a.slug)
        rows = (
            await session.execute(
                select(Order.id, Order.total, Order.payment_commission)
                .where(*shop_payments.owed_filter(tenant.id))
                .with_for_update(of=Order)
            )
        ).all()
        ids = [r.id for r in rows]
        due = sum(r.total - r.payment_commission for r in rows)
        await session.execute(update(Order).where(Order.id.in_(ids)).values(paid_out_at=datetime.now(UTC)))
        await session.commit()
        print(f"{tenant.slug}: {len(ids)} buyurtma, {due} so'm o'tkazilgan deb belgilandi")


async def moderate(a) -> None:
    async with SessionLocal() as session:
        tenant = await _tenant(session, a.slug)
        try:
            onboarding.moderate(tenant, a.action, a.reason)
        except onboarding.OnboardingError as e:
            raise SystemExit(f"xato: {e.code}") from e
        await session.commit()
        print(f"{tenant.slug}: {tenant.moderation}, faol={tenant.is_active}")


async def tenants(a) -> None:
    async with SessionLocal() as session:
        query = select(Tenant).order_by(Tenant.created_at.desc())
        if a.status == "blocked":
            query = query.where(Tenant.is_active.is_(False))
        elif a.status != "all":
            query = query.where(Tenant.moderation == a.status, Tenant.is_active.is_(True))
        for t in (await session.scalars(query)).all():
            flag = "" if t.is_active else " [bloklangan]"
            print(f"{t.slug:<24} {t.moderation:<9} {t.name}{flag}")


async def broadcast_cmd(a) -> None:
    from app.services import broadcast

    chats = await broadcast.owner_chats()
    if a.dry_run:
        print(f"qabul qiluvchilar: {len(chats)}")
        return
    sent = await broadcast.send(chats, a.text)
    await runtime.close_all()
    print(f"yuborildi: {sent} / {len(chats)}")


async def setup_platform_bot(_a) -> None:
    from app.bot.platform_profile import apply_profile

    token = get_settings().platform_bot_token
    if not token:
        raise SystemExit("PLATFORM_BOT_TOKEN .env'da yo'q")
    bot = runtime.get_bot(token)
    await apply_profile(bot)
    base = get_settings().public_url.rstrip("/")
    await bot.set_webhook(
        f"{base}/tg/platform/webhook", secret_token=platform.webhook_secret(), drop_pending_updates=True
    )
    await bot.set_chat_menu_button(
        menu_button=MenuButtonWebApp(text="Tezdukon", web_app=WebAppInfo(url=f"{base}/"))
    )
    me = await bot.get_me()
    print(f"@{me.username} profili yangilandi")
    await runtime.close_all()


def main() -> None:
    p = argparse.ArgumentParser(prog="app.cli")
    sub = p.add_subparsers(required=True)

    c = sub.add_parser("create-tenant")
    c.add_argument("slug")
    c.add_argument("name")
    c.add_argument("--owner-phone", required=True)
    c.add_argument("--owner-password", required=True)
    c.add_argument("--owner-name", default="Egasi")
    c.set_defaults(fn=create_tenant)

    c = sub.add_parser("set-bot")
    c.add_argument("slug")
    c.add_argument("token")
    c.add_argument("--no-webhook", action="store_true")
    c.set_defaults(fn=set_bot)

    c = sub.add_parser("import-catalog")
    c.add_argument("slug")
    c.add_argument("path")
    c.set_defaults(fn=catalog)

    c = sub.add_parser("polling")
    c.add_argument("slug")
    c.set_defaults(fn=polling)

    c = sub.add_parser("ai-seller", help="do'konda AI sotuvchini yoqish yoki o'chirish")
    c.add_argument("slug")
    c.add_argument("state", choices=["on", "off"])
    c.set_defaults(fn=ai_seller)

    c = sub.add_parser("set-type", help="biznes turini belgilash: do'kon yoki sartaroshxona")
    c.add_argument("slug")
    c.add_argument("business_type", choices=["shop", "barbershop"])
    c.set_defaults(fn=set_type)

    c = sub.add_parser("extend", help="obuna muddatini to'lovsiz uzaytirish (pilot do'konlar)")
    c.add_argument("slug")
    c.add_argument("--days", type=int, required=True)
    c.set_defaults(fn=extend)

    c = sub.add_parser("payouts", help="Tezdukon kassasidan do'konlarga qarz")
    c.set_defaults(fn=payouts)

    c = sub.add_parser("payout", help="do'konga pul o'tkazilganini belgilash")
    c.add_argument("slug")
    c.set_defaults(fn=payout)

    c = sub.add_parser("moderate", help="do'konni tasdiqlash, rad etish yoki bloklash")
    c.add_argument("slug")
    c.add_argument("action", choices=["approve", "reject", "block"])
    c.add_argument("--reason")
    c.set_defaults(fn=moderate)

    c = sub.add_parser("tenants", help="do'konlar ro'yxati (holat bo'yicha filtr)")
    c.add_argument("--status", choices=["all", "pending", "approved", "rejected", "blocked"], default="all")
    c.set_defaults(fn=tenants)

    c = sub.add_parser("broadcast", help="faol do'kon egalariga platforma xabari")
    c.add_argument("text")
    c.add_argument("--dry-run", action="store_true", help="faqat qabul qiluvchilar sonini ko'rsatadi")
    c.set_defaults(fn=broadcast_cmd)

    c = sub.add_parser("setup-platform-bot")
    c.set_defaults(fn=setup_platform_bot)

    a = p.parse_args()
    asyncio.run(a.fn(a))


if __name__ == "__main__":
    main()
