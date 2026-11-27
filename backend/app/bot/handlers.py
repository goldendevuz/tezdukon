from uuid import UUID

from aiogram import Bot, F, Router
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
from app.services import notify

router = Router()


def _locale(message: Message, tenant: Tenant) -> str:
    lang = (message.from_user and message.from_user.language_code) or ""
    return "ru" if lang.startswith("ru") else tenant.default_locale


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
    kb = InlineKeyboardMarkup(
        inline_keyboard=[[InlineKeyboardButton(text=t("open_shop", loc), web_app=WebAppInfo(url=url))]]
    )
    await message.answer(t("welcome", loc, shop=tenant.name), reply_markup=kb)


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
