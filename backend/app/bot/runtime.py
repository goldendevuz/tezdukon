"""
Ko'p tenantli bot: har tenantning o'z tokeni bor, lekin bitta Dispatcher barcha
botlar uchun ishlaydi. Webhook yo'li: POST /tg/{slug}.
"""

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode

from app.models import Tenant

_bots: dict[str, Bot] = {}
dp = Dispatcher()


def get_bot(token: str) -> Bot:
    bot = _bots.get(token)
    if bot is None:
        bot = Bot(token, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
        _bots[token] = bot
    return bot


def tenant_bot(tenant: Tenant) -> Bot | None:
    return get_bot(tenant.bot_token) if tenant.bot_token else None


def shop_url(base: str, tenant: Tenant) -> str:
    return f"{base.rstrip('/')}/app/?t={tenant.slug}"


async def close_all() -> None:
    for bot in _bots.values():
        await bot.session.close()
    _bots.clear()


def setup() -> None:
    from app.bot import handlers

    if handlers.router.parent_router is None:
        dp.include_router(handlers.router)
