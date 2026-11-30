"""
Tezdukon platforma boti (@tezdukon_bot) — do'kon egalari va xodimlari uchun kabinet.

- Mijoz bo'lganlar: telefonini ulashib saytdagi hisobini ulaydi, ko'rsatkichlarni ko'radi va
  panelni botning ichida parolsiz ochadi.
- Mijoz bo'lmoqchilar: ariza qoldiradi, platforma administratorlariga xabar boradi.

Tenant (do'kon) botlaridan alohida Dispatcher ishlatadi. Webhook yo'li: POST /tg/platform/webhook.
"""

import hashlib
import hmac
import logging
import re
import secrets
from contextlib import suppress
from datetime import UTC, datetime
from html import escape
from uuid import UUID

from aiogram import Bot, Dispatcher, F, Router
from aiogram.exceptions import TelegramAPIError
from aiogram.filters import Command, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import (
    CallbackQuery,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    KeyboardButton,
    MenuButtonWebApp,
    Message,
    ReplyKeyboardMarkup,
    ReplyKeyboardRemove,
    WebAppInfo,
)

from sqlalchemy import select

from app.bot.platform_texts import TEXTS, TYPES
from app.bot.texts import money
from app.core.config import get_settings
from app.core.db import SessionLocal
from app.core.security import hash_password, normalize_phone
from app.models import Role, ShopApplication, Tenant, User
from app.services import billing, cabinet, moderation, onboarding
from app.services.hr import tz_of

log = logging.getLogger(__name__)

SUPPORT_URL = "https://t.me/TezdukonSupport"
CHANNEL_URL = "https://t.me/tezdukon"

router = Router()
# Shaxsiy ma'lumot guruhlarda so'ralmaydi va ko'rsatilmaydi
router.message.filter(F.chat.type == "private")
dp = Dispatcher()


class Apply(StatesGroup):
    name = State()
    kind = State()
    city = State()
    phone = State()


def webhook_secret() -> str:
    """Alohida sozlama talab qilmaslik uchun SECRET_KEY'dan hosil qilinadi."""
    return hmac.new(get_settings().secret_key.encode(), b"tg-platform", hashlib.sha256).hexdigest()


def locale(language_code: str | None) -> str:
    lang = (language_code or "uz")[:2]
    return lang if lang in ("uz", "ru") else "en"


def _url(path: str) -> str:
    return f"{get_settings().public_url.rstrip('/')}{path}"


def site_url(lang: str) -> str:
    return _url("/" if lang == "uz" else f"/{lang}/")


def donate_row(lang: str) -> list[list[InlineKeyboardButton]]:
    url = get_settings().donate_url
    return [[InlineKeyboardButton(text=TEXTS[lang]["donate"], url=url)]] if url else []


def guest_keyboard(lang: str) -> InlineKeyboardMarkup:
    t = TEXTS[lang]
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text=t["signup"], web_app=WebAppInfo(url=_url("/panel/register")))],
            [InlineKeyboardButton(text=t["apply"], callback_data="apply")],
            [InlineKeyboardButton(text=t["link"], callback_data="link")],
            [InlineKeyboardButton(text=t["site"], web_app=WebAppInfo(url=site_url(lang)))],
            [
                InlineKeyboardButton(text=t["help"], url=SUPPORT_URL),
                InlineKeyboardButton(text=t["channel"], url=CHANNEL_URL),
            ],
            *donate_row(lang),
        ]
    )


def cabinet_keyboard(lang: str, shop_bots: list[str], can_pay: bool = False) -> InlineKeyboardMarkup:
    t = TEXTS[lang]
    rows = [[InlineKeyboardButton(text=t["panel"], web_app=WebAppInfo(url=_url("/panel/")))]]
    rows += [[InlineKeyboardButton(text=f"🛍 @{name}", url=f"https://t.me/{name}")] for name in shop_bots]
    rows.append(
        [
            InlineKeyboardButton(text=t["refresh"], callback_data="cabinet"),
            InlineKeyboardButton(text=t["help"], url=SUPPORT_URL),
        ]
    )
    if can_pay:
        rows.append([InlineKeyboardButton(text=t["billing"], callback_data="billing")])
    rows += donate_row(lang)
    rows.append([InlineKeyboardButton(text=t["logout"], callback_data="logout")])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def contact_keyboard(lang: str) -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(
        keyboard=[[KeyboardButton(text=TEXTS[lang]["share"], request_contact=True)]],
        resize_keyboard=True,
        one_time_keyboard=True,
    )


async def show_home(message: Message, telegram_id: int, lang: str) -> None:
    """Hisobi ulanganlarga kabinet, qolganlarga tanishtiruv."""
    t = TEXTS[lang]
    async with SessionLocal() as session:
        found = await cabinet.accounts(session, telegram_id)
        cards = [await cabinet.shop_card(session, user, tenant) for user, tenant in found]
    if not found:
        await message.answer(t["welcome"], reply_markup=guest_keyboard(lang))
        return
    blocks = [t["cabinet"].format(name=escape(found[0][0].full_name))]
    for card in cards:
        block = t["card"].format(shop=escape(card.name), orders=card.orders_today, new=card.new_orders)
        if card.revenue_today is not None:
            block += "\n" + t["revenue"].format(sum=money(card.revenue_today))
        blocks.append(block)
    bots = [c.bot_username for c in cards if c.bot_username]
    can_pay = billing.enabled() and any(user.has_any(Role.ADMIN) for user, _ in found)
    await message.answer("\n\n".join(blocks), reply_markup=cabinet_keyboard(lang, bots, can_pay))


async def _billing_accounts(session, telegram_id: int):
    """Obunani faqat ega va administrator ko'radi va to'laydi."""
    found = await cabinet.accounts(session, telegram_id)
    return [(user, tenant) for user, tenant in found if user.has_any(Role.ADMIN)]


@router.callback_query(F.data == "billing")
async def billing_status(query: CallbackQuery):
    await query.answer()
    if query.message is None or query.message.chat.type != "private" or not billing.enabled():
        return
    lang = locale(query.from_user.language_code)
    t = TEXTS[lang]
    price = get_settings().subscription_price
    async with SessionLocal() as session:
        found = await _billing_accounts(session, query.from_user.id)
    if not found:
        return
    blocks, rows = [], []
    for _, tenant in found:
        state = billing.access(tenant)
        key = "sub_expired" if not state.active else "sub_trial" if state.trial else "sub_active"
        date = state.until.astimezone(tz_of(tenant)).strftime("%d.%m.%Y")
        blocks.append(t[key].format(shop=escape(tenant.name), date=date))
        text = t["pay_month"].format(shop=tenant.name, sum=money(price))
        rows.append([InlineKeyboardButton(text=text, callback_data=f"pay:{tenant.id}")])
    blocks.append(t["sub_price"].format(sum=money(price)))
    await query.message.answer("\n\n".join(blocks), reply_markup=InlineKeyboardMarkup(inline_keyboard=rows))


@router.callback_query(F.data.startswith("pay:"))
async def pay(query: CallbackQuery):
    await query.answer()
    if query.message is None or query.message.chat.type != "private":
        return
    lang = locale(query.from_user.language_code)
    t = TEXTS[lang]
    wanted = query.data.removeprefix("pay:")
    async with SessionLocal() as session:
        # Tugma ma'lumotiga ishonilmaydi: do'kon shu hisobga tegishliligi qayta tekshiriladi
        for user, tenant in await _billing_accounts(session, query.from_user.id):
            if str(tenant.id) != wanted:
                continue
            try:
                payment = await billing.create_payment(session, tenant, user, 1)
            except billing.BillingError:
                await query.message.answer(t["pay_error"])
                return
            button = InlineKeyboardButton(text=t["pay_button"], url=payment.checkout_url)
            await query.message.answer(
                t["pay_open"], reply_markup=InlineKeyboardMarkup(inline_keyboard=[[button]])
            )
            return


@router.message(CommandStart())
@router.message(Command("help", "cabinet"))
async def start(message: Message, bot: Bot, state: FSMContext):
    await state.clear()
    lang = locale(message.from_user.language_code)
    # Chatda eski do'kon tugmasi qolgan bo'lishi mumkin — startap sahifasiga almashtiramiz
    await bot.set_chat_menu_button(
        chat_id=message.chat.id,
        menu_button=MenuButtonWebApp(text="Tezdukon", web_app=WebAppInfo(url=site_url(lang))),
    )
    await show_home(message, message.from_user.id, lang)


@router.message(Command("cancel"))
async def cancel(message: Message, state: FSMContext):
    await state.clear()
    lang = locale(message.from_user.language_code)
    await message.answer(TEXTS[lang]["cancelled"], reply_markup=ReplyKeyboardRemove())


@router.callback_query(F.data.in_({"cabinet", "logout", "link", "apply"}))
async def menu(query: CallbackQuery, state: FSMContext):
    await query.answer()
    if query.message is None or query.message.chat.type != "private":
        return
    lang = locale(query.from_user.language_code)
    t = TEXTS[lang]
    await state.clear()
    if query.data == "link":
        await query.message.answer(t["ask_link"], reply_markup=contact_keyboard(lang))
    elif query.data == "apply":
        await state.set_state(Apply.name)
        await query.message.answer(t["ask_name"], reply_markup=ReplyKeyboardRemove())
    else:
        if query.data == "logout":
            async with SessionLocal() as session:
                await cabinet.unlink(session, query.from_user.id)
        await show_home(query.message, query.from_user.id, lang)


@router.message(Apply.name, F.text)
async def apply_name(message: Message, state: FSMContext):
    lang = locale(message.from_user.language_code)
    await state.update_data(name=message.text.strip()[:120])
    await state.set_state(Apply.kind)
    rows = [
        [InlineKeyboardButton(text=label[lang], callback_data=f"kind:{key}")] for key, label in TYPES.items()
    ]
    await message.answer(TEXTS[lang]["ask_type"], reply_markup=InlineKeyboardMarkup(inline_keyboard=rows))


@router.callback_query(Apply.kind, F.data.startswith("kind:"))
async def apply_kind(query: CallbackQuery, state: FSMContext):
    await query.answer()
    key = query.data.removeprefix("kind:")
    if key not in TYPES or query.message is None:
        return
    lang = locale(query.from_user.language_code)
    await state.update_data(kind=key)
    await state.set_state(Apply.city)
    await query.message.answer(TEXTS[lang]["ask_city"])


@router.message(Apply.city, F.text)
async def apply_city(message: Message, state: FSMContext):
    lang = locale(message.from_user.language_code)
    await state.update_data(city=message.text.strip()[:80])
    await state.set_state(Apply.phone)
    await message.answer(TEXTS[lang]["ask_phone"], reply_markup=contact_keyboard(lang))


@router.message(Apply.phone, F.contact | F.text)
async def apply_phone(message: Message, state: FSMContext, bot: Bot):
    lang = locale(message.from_user.language_code)
    t = TEXTS[lang]
    phone = normalize_phone(message.contact.phone_number if message.contact else message.text)
    if not 10 <= len(phone) <= 16:
        await message.answer(t["bad_phone"])
        return
    data = await state.get_data()
    await state.clear()
    application = ShopApplication(
        telegram_id=message.from_user.id,
        telegram_username=message.from_user.username,
        business_name=data["name"],
        business_type=data["kind"],
        city=data["city"],
        phone=phone,
    )
    async with SessionLocal() as session:
        session.add(application)
        await session.commit()
    await message.answer(t["applied"], reply_markup=ReplyKeyboardRemove())
    username = f"@{message.from_user.username}" if message.from_user.username else str(message.from_user.id)
    note = (
        "🆕 <b>Do'kon ochish arizasi</b>\n"
        f"🏪 {escape(application.business_name)}\n"
        f"🗂 {TYPES[application.business_type]['uz']}\n"
        f"📍 {escape(application.city)}\n"
        f"📞 {escape(application.phone)}\n"
        f"👤 {escape(username)}"
    )
    keyboard = InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(text="✅ Tasdiqlash", callback_data=f"apr:approve:{application.id}"),
                InlineKeyboardButton(text="❌ Rad etish", callback_data=f"apr:reject:{application.id}"),
            ]
        ]
    )
    for admin_id in get_settings().platform_admin_ids:
        try:
            await bot.send_message(admin_id, note, reply_markup=keyboard)
        except TelegramAPIError:
            log.exception("Ariza haqida xabar yuborilmadi")


def _slugify(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:30] or "dokon"
    if len(base) < 3:
        base = f"{base}-dokon"
    return base


async def _unique_slug(session, name: str) -> str:
    base = _slugify(name)
    slug = base
    n = 2
    while await session.scalar(select(Tenant.id).where(Tenant.slug == slug)):
        slug = f"{base}-{n}"
        n += 1
    return slug


@router.callback_query(F.data.startswith("apr:"))
async def decide_application(query: CallbackQuery, bot: Bot):
    await query.answer()
    if query.from_user.id not in get_settings().platform_admin_ids or query.message is None:
        return
    _, action, app_id = query.data.split(":", 2)
    try:
        key = UUID(app_id)
    except ValueError:
        return
    async with SessionLocal() as session:
        application = await session.get(ShopApplication, key, with_for_update=True)
        if application is None:
            return
        if application.decided_at is not None:
            await query.message.answer("Bu ariza allaqachon ko'rib chiqilgan.")
            return
        application.decided_at = datetime.now(UTC)
        if action == "reject":
            await session.commit()
            await query.message.answer(f"{escape(application.business_name)}: ❌ rad etildi")
            with suppress(TelegramAPIError):
                await bot.send_message(
                    application.telegram_id,
                    f"❌ \"{application.business_name}\" ochish arizangiz rad etildi.",
                )
            return
        if action != "approve":
            return
        slug = await _unique_slug(session, application.business_name)
        password = secrets.token_urlsafe(9)
        tenant = Tenant(slug=slug, name=application.business_name.strip())
        session.add(tenant)
        await session.flush()
        session.add(
            User(
                tenant_id=tenant.id,
                phone=application.phone,
                full_name=application.business_name.strip(),
                password_hash=hash_password(password),
                roles=[Role.OWNER.value],
            )
        )
        await session.commit()
    await query.message.answer(
        f"{escape(application.business_name)}: ✅ tasdiqlandi\n"
        f"🔗 {escape(tenant.web_url)}\n"
        f"📞 Kirish: {escape(application.phone)} / {escape(password)}"
    )
    with suppress(TelegramAPIError):
        await bot.send_message(
            application.telegram_id,
            (
                f"✅ \"{application.business_name}\" ochildi!\n"
                f"Do'koningiz: {tenant.web_url}\n"
                f"Panelga kirish uchun telefon raqamingiz va vaqtinchalik parol: {password}\n"
                "Kirgach, parolni almashtirishni unutmang. Botdan parolsiz foydalanish uchun "
                "\"Hisobimni ulash\" tugmasidan kontaktingizni yuboring."
            ),
        )


class Reject(StatesGroup):
    reason = State()


async def _decide(tenant_id: str, action: str, note: str | None = None) -> str | None:
    try:
        key = UUID(tenant_id)
    except ValueError:
        return None
    async with SessionLocal() as session:
        tenant = await session.get(Tenant, key, with_for_update=True)
        if tenant is None:
            return None
        onboarding.moderate(tenant, action, note)
        await session.commit()
        label = {"approve": "✅ tasdiqlandi", "reject": "❌ rad etildi", "block": "⛔ bloklandi"}[action]
        result = f"{escape(tenant.name)}: {label}"
    await moderation.decided(key)
    return result


@router.callback_query(F.data.startswith("mod:"))
async def moderate(query: CallbackQuery, state: FSMContext):
    await query.answer()
    # Tugmani faqat platforma administratori bosa oladi
    if query.from_user.id not in get_settings().platform_admin_ids or query.message is None:
        return
    _, action, tenant_id = query.data.split(":", 2)
    if action == "other":
        await state.set_state(Reject.reason)
        await state.update_data(tenant_id=tenant_id)
        await query.message.answer("Rad etish sababini yozing (egasi ko'radi). Bekor qilish: /cancel")
        return
    if action in onboarding.REASONS:
        result = await _decide(tenant_id, "reject", onboarding.REASONS[action])
    elif action in ("approve", "block"):
        result = await _decide(tenant_id, action)
    else:
        return
    if result:
        await query.message.answer(result)


@router.message(Reject.reason, F.text)
async def reject_reason(message: Message, state: FSMContext):
    data = await state.get_data()
    await state.clear()
    if message.from_user.id not in get_settings().platform_admin_ids:
        return
    if result := await _decide(data["tenant_id"], "reject", message.text):
        await message.answer(result)


@router.message(F.contact)
async def link_account(message: Message):
    lang = locale(message.from_user.language_code)
    t = TEXTS[lang]
    contact = message.contact
    # Boshqa odamning kontaktini ulashib hisobga kirib bo'lmaydi
    if contact.user_id != message.from_user.id or message.forward_origin is not None:
        await message.answer(t["own_contact"], reply_markup=contact_keyboard(lang))
        return
    async with SessionLocal() as session:
        linked = await cabinet.link_by_phone(
            session, message.from_user.id, normalize_phone(contact.phone_number)
        )
    await message.answer(t["linked"] if linked else t["not_found"], reply_markup=ReplyKeyboardRemove())
    await show_home(message, message.from_user.id, lang)


@router.message()
async def anything_else(message: Message):
    await show_home(message, message.from_user.id, locale(message.from_user.language_code))


dp.include_router(router)
