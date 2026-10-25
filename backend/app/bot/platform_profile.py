"""
Tezdukon platforma botining profili (nom, About, Description, buyruqlar) — uz va ru.
Manba: docs/BRAND.md. O'rnatish: `uv run python -m app.cli setup-platform-bot`.
"""

from aiogram import Bot
from aiogram.types import BotCommand

PROFILE = {
    "uz": {
        "name": "Tezdukon — Telegramda do‘kon",
        "short": "Telegramda do‘kon, menyu va bron — 5 daqiqada. Kodsiz. tezdukon.uz",
        "description": (
            "Tezdukon — biznesingiz uchun Telegram do‘kon.\n\n"
            "✅ Katalog, savat va buyurtmalar Mini App ichida\n"
            "✅ Ombor qoldig‘i, xodimlar va yetkazib berish — bitta panelda\n"
            "✅ O‘zbek va rus tillarida\n"
            "✅ Kod yozish shart emas — 5 daqiqada ishga tushadi\n\n"
            "Boshlash uchun /start bosing."
        ),
        "commands": [("start", "Boshlash"), ("help", "Yordam")],
    },
    "ru": {
        "name": "Tezdukon — магазин в Telegram",
        "short": "Магазин, меню и бронь в Telegram за 5 минут. Без кода. tezdukon.uz",
        "description": (
            "Tezdukon — магазин в Telegram для вашего бизнеса.\n\n"
            "✅ Каталог, корзина и заказы в Mini App\n"
            "✅ Склад, сотрудники и доставка — в одной панели\n"
            "✅ На узбекском и русском\n"
            "✅ Без программирования — запуск за 5 минут\n\n"
            "Нажмите /start, чтобы начать."
        ),
        "commands": [("start", "Начать"), ("help", "Помощь")],
    },
}


async def apply_profile(bot: Bot) -> None:
    for lang, p in PROFILE.items():
        # Standart (til ko'rsatilmagan) — o'zbekcha; ruscha Telegram'i rus tilida bo'lganlarga
        for code in [None, "uz"] if lang == "uz" else ["ru"]:
            await bot.set_my_name(p["name"], language_code=code)
            await bot.set_my_short_description(p["short"], language_code=code)
            await bot.set_my_description(p["description"], language_code=code)
            await bot.set_my_commands(
                [BotCommand(command=c, description=d) for c, d in p["commands"]], language_code=code
            )
