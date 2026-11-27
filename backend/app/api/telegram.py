import hmac

from aiogram.types import Update
from fastapi import APIRouter, Header, HTTPException, Request, status

from app.api.deps import ShopTenant
from app.bot import platform
from app.bot.runtime import dp, get_bot, tenant_bot
from app.core.config import get_settings

router = APIRouter(tags=["telegram"])


@router.post("/tg/platform/webhook", include_in_schema=False)
async def platform_webhook(
    request: Request,
    secret: str | None = Header(None, alias="X-Telegram-Bot-Api-Secret-Token"),
):
    token = get_settings().platform_bot_token
    if not token or not secret or not hmac.compare_digest(secret, platform.webhook_secret()):
        raise HTTPException(status.HTTP_403_FORBIDDEN)
    bot = get_bot(token)
    update = Update.model_validate(await request.json(), context={"bot": bot})
    await platform.dp.feed_update(bot, update)
    return {"ok": True}


@router.post("/tg/{slug}", include_in_schema=False)
async def webhook(
    request: Request,
    tenant: ShopTenant,
    secret: str | None = Header(None, alias="X-Telegram-Bot-Api-Secret-Token"),
):
    bot = tenant_bot(tenant)
    if (
        bot is None
        or not tenant.webhook_secret
        or not secret
        or not hmac.compare_digest(secret, tenant.webhook_secret)
    ):
        raise HTTPException(status.HTTP_403_FORBIDDEN)
    update = Update.model_validate(await request.json(), context={"bot": bot})
    await dp.feed_update(bot, update, tenant_id=tenant.id)
    return {"ok": True}
