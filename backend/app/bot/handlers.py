import asyncio
import logging
from html import escape
from uuid import UUID

from aiogram import Bot, F, Router
from aiogram.enums import ChatAction
from aiogram.filters import CommandObject, CommandStart
from aiogram.types import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    MenuButtonWebApp,
    Message,
    WebAppInfo,
)
from sqlalchemy import select

from app.bot.runtime import shop_url
from app.bot.texts import t
from app.core.config import get_settings
from app.core.db import SessionLocal
from app.core.security import read_link_code
from app.models import Customer, Order, OrderStatus, PaymentMethod, PaymentStatus, Tenant, User
from app.services import ai_seller, notify

log = logging.getLogger(__name__)
router = Router()


def _locale(message: Message, tenant: Tenant) -> str:
    lang = (message.from_user and message.from_user.language_code) or ""
    return "ru" if lang.startswith("ru") else tenant.default_locale


def _shop_keyboard(tenant: Tenant, locale: str) -> InlineKeyboardMarkup:
    url = shop_url(get_settings().public_url, tenant)
    button = InlineKeyboardButton(text=t("open_shop", locale), web_app=WebAppInfo(url=url))
    return InlineKeyboardMarkup(inline_keyboard=[[button]])


@router.message(CommandStart())
async def start(message: Message, command: CommandObject, bot: Bot, tenant_id: UUID):
    async with SessionLocal() as session:
        tenant = await session.get(Tenant, tenant_id)
        assert tenant is not None
        loc = _locale(message, tenant)

        # Xodim bog'lash: /start staff_<token> (panel generatsiya qiladi)
        if command.args and command.args.startswith("staff_"):
            user_id = read_link_code(command.args.removeprefix("staff_"))
            user = await session.get(User, user_id) if user_id else None
            if user is None or user.tenant_id != tenant.id:
                await message.answer(t("staff_link_bad", loc))
                return
            user.telegram_id = message.from_user.id
            await session.commit()
            await message.answer(t("staff_linked", loc))
            return

    url = shop_url(get_settings().public_url, tenant)
    await bot.set_chat_menu_button(
        chat_id=message.chat.id,
        menu_button=MenuButtonWebApp(text=t("menu", loc), web_app=WebAppInfo(url=url)),
    )
    await message.answer(t("welcome", loc, shop=tenant.name), reply_markup=_shop_keyboard(tenant, loc))


@router.message(F.photo)
async def payment_receipt(message: Message, tenant_id: UUID):
    """Mijoz kartaga to'lov chekini yuboradi — oxirgi to'lanmagan buyurtmaga biriktiramiz."""
    async with SessionLocal() as session:
        tenant = await session.get(Tenant, tenant_id)
        assert tenant is not None
        loc = _locale(message, tenant)
        order = await session.scalar(
            select(Order)
            .join(Customer, Customer.id == Order.customer_id)
            .where(
                Order.tenant_id == tenant.id,
                Customer.telegram_id == message.from_user.id,
                Order.payment_method == PaymentMethod.CARD_TRANSFER,
                Order.payment_status == PaymentStatus.UNPAID,
                Order.status != OrderStatus.CANCELLED,
            )
            .order_by(Order.id.desc())
            .limit(1)
        )
        if order is None:
            await message.answer(t("receipt_no_order", loc))
            return
        order.payment_receipt_file_id = message.photo[-1].file_id
        order.payment_status = PaymentStatus.PENDING_CHECK
        await session.commit()
        await message.answer(t("receipt_saved", loc, number=order.number))
        await notify.receipt_to_staff(order.id)


#: Fondagi AI javoblari — havola saqlanmasa, vazifa tugamay yig'ishtirib ketilishi mumkin
ai_tasks: set[asyncio.Task] = set()


@router.message(F.chat.type == "private", F.text, ~F.text.startswith("/"))
async def ai_question(message: Message, bot: Bot, tenant_id: UUID):
    """AI sotuvchi (do'konda yoqilgan bo'lsa). Webhook kutib qolmasligi uchun javob fonda tayyorlanadi."""
    async with SessionLocal() as session:
        tenant = await session.get(Tenant, tenant_id)
    if tenant is None or not ai_seller.enabled_for(tenant):
        return
    task = asyncio.create_task(_ai_answer(message, bot, tenant, _locale(message, tenant)))
    ai_tasks.add(task)
    task.add_done_callback(ai_tasks.discard)


async def _ai_answer(message: Message, bot: Bot, tenant: Tenant, loc: str) -> None:
    try:
        await bot.send_chat_action(message.chat.id, ChatAction.TYPING)
        outcome = await ai_seller.respond(tenant.id, message.from_user.id, message.text, loc)
        if outcome is None:
            return
        # Bot HTML rejimida: model matni va do'kon nomi escape qilinadi
        body = escape(outcome.text) if outcome.kind == "answer" else t(f"ai_{outcome.kind}", loc)
        if outcome.first:
            body = f"{t('ai_intro', loc, shop=escape(tenant.name))}\n\n{body}"
        await bot.send_message(message.chat.id, body, reply_markup=_shop_keyboard(tenant, loc))
    except Exception as e:  # fon vazifasi: xato yo'qolmasin, suhbat matni esa logga tushmasin
        log.error("AI javobi yuborilmadi tenant=%s: %s", tenant.id, type(e).__name__)
