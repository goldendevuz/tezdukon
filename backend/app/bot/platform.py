"""
Tezdukon platforma boti (@tezdukon_bot): biznes egalariga startapni tanishtiradi.
Tenant (do'kon) botlaridan alohida Dispatcher ishlatadi. Webhook yo'li: POST /tg/platform/webhook.
"""

import hashlib
import hmac

from aiogram import Bot, Dispatcher, Router
from aiogram.filters import Command, CommandStart
from aiogram.types import (
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    MenuButtonWebApp,
    Message,
    WebAppInfo,
)

from app.core.config import get_settings

SUPPORT_URL = "https://t.me/TezdukonSupport"
CHANNEL_URL = "https://t.me/tezdukon"

TEXTS = {
    "uz": {
        "welcome": "👋 Assalomu alaykum! Bu <b>Tezdukon</b> — biznesingiz uchun Telegramdagi do'kon.\n\n"
        "🛍 Katalog, savat va buyurtma Telegram ichida\n"
        "📦 Ombor va qoldiq\n"
        "🛵 Yetkazib berish va xodimlar\n\n"
        "Do'kon ochmoqchimisiz? Bizga yozing, birga sozlaymiz 👇",
        "open": "🚀 Do'kon ochish",
        "site": "🌐 Imkoniyatlar va tariflar",
        "panel": "🔐 Panelga kirish",
        "channel": "📣 Yangiliklar",
    },
    "ru": {
        "welcome": "👋 Здравствуйте! Это <b>Tezdukon</b> — магазин в Telegram для вашего бизнеса.\n\n"
        "🛍 Каталог, корзина и заказы внутри Telegram\n"
        "📦 Склад и остатки\n"
        "🛵 Доставка и сотрудники\n\n"
        "Хотите открыть магазин? Напишите нам, настроим вместе 👇",
        "open": "🚀 Открыть магазин",
        "site": "🌐 Возможности и тарифы",
        "panel": "🔐 Войти в панель",
        "channel": "📣 Новости",
    },
    "en": {
        "welcome": "👋 Hello! This is <b>Tezdukon</b>, a store inside Telegram for your business.\n\n"
        "🛍 Catalogue, cart and orders in Telegram\n"
        "📦 Stock\n"
        "🛵 Delivery and staff\n\n"
        "The store and panel work in Uzbek and Russian today.\n"
        "Want to open a store? Write to us and we set it up together 👇",
        "open": "🚀 Open a store",
        "site": "🌐 Features and pricing",
        "panel": "🔐 Sign in",
        "channel": "📣 News",
    },
}

router = Router()
dp = Dispatcher()


def webhook_secret() -> str:
    """Alohida sozlama talab qilmaslik uchun SECRET_KEY'dan hosil qilinadi."""
    return hmac.new(get_settings().secret_key.encode(), b"tg-platform", hashlib.sha256).hexdigest()


def locale(language_code: str | None) -> str:
    lang = (language_code or "uz")[:2]
    return lang if lang in ("uz", "ru") else "en"


def site_url(lang: str) -> str:
    base = get_settings().public_url.rstrip("/")
    return f"{base}/" if lang == "uz" else f"{base}/{lang}/"


def keyboard(lang: str) -> InlineKeyboardMarkup:
    t = TEXTS[lang]
    panel = f"{get_settings().public_url.rstrip('/')}/panel/"
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text=t["open"], url=SUPPORT_URL)],
            [InlineKeyboardButton(text=t["site"], web_app=WebAppInfo(url=site_url(lang)))],
            [
                InlineKeyboardButton(text=t["panel"], url=panel),
                InlineKeyboardButton(text=t["channel"], url=CHANNEL_URL),
            ],
        ]
    )


@router.message(CommandStart())
@router.message(Command("help"))
async def start(message: Message, bot: Bot):
    lang = locale(message.from_user and message.from_user.language_code)
    # Chatda eski do'kon tugmasi qolgan bo'lishi mumkin — startap sahifasiga almashtiramiz
    await bot.set_chat_menu_button(
        chat_id=message.chat.id,
        menu_button=MenuButtonWebApp(text="Tezdukon", web_app=WebAppInfo(url=site_url(lang))),
    )
    await message.answer(TEXTS[lang]["welcome"], reply_markup=keyboard(lang))


dp.include_router(router)
