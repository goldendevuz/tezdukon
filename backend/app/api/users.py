import secrets
from uuid import UUID

from aiogram.exceptions import TelegramAPIError
from aiogram.types import MenuButtonWebApp, WebAppInfo
from fastapi import APIRouter, BackgroundTasks, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.api.deps import Session, Staff, StaffCtx, require_roles
from app.bot import runtime
from app.core.config import get_settings
from app.core.security import hash_password, make_link_code, normalize_phone
from app.models import Role, Tenant, User
from app.schemas import (
    TenantBotIn,
    TenantInpayIn,
    TenantOut,
    TenantUpdate,
    UserCreate,
    UserOut,
    UserUpdate,
)
from app.services import billing, onboarding, shop_payments
from app.services import moderation as moderation_bot

router = APIRouter(prefix="/api", tags=["users"])
admin = require_roles(Role.ADMIN)
#: Rolsiz ro'yxat — faqat egasi o'tadi
owner_only = require_roles()


async def _staff_slot(session: Session, tenant: Tenant) -> None:
    try:
        await billing.ensure_staff_slot(session, tenant)
    except billing.BillingError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, e.code) from e


@router.get("/users", response_model=list[UserOut])
async def list_users(ctx: Staff, session: Session):
    return await session.scalars(select(User).where(User.tenant_id == ctx.tenant.id).order_by(User.full_name))


@router.post("/users", response_model=UserOut, status_code=201)
async def create_user(body: UserCreate, session: Session, ctx: StaffCtx = admin):
    if Role.OWNER in body.roles and not ctx.user.is_owner:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "only_owner_can_grant_owner")
    await _staff_slot(session, ctx.tenant)
    user = User(
        tenant_id=ctx.tenant.id,
        phone=normalize_phone(body.phone),
        full_name=body.full_name,
        password_hash=hash_password(body.password),
        roles=[r.value for r in body.roles],
        locale=body.locale,
    )
    session.add(user)
    try:
        await session.commit()
    except IntegrityError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, "phone_taken") from e
    return user


@router.patch("/users/{user_id}", response_model=UserOut)
async def update_user(user_id: UUID, body: UserUpdate, session: Session, ctx: StaffCtx = admin):
    user = await session.get(User, user_id)
    if user is None or user.tenant_id != ctx.tenant.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    data = body.model_dump(exclude_unset=True)
    is_owner = ctx.user.is_owner
    if not is_owner and (Role.OWNER in user.roles or Role.OWNER in (data.get("roles") or [])):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "only_owner_can_edit_owner")
    if user.id == ctx.user.id and data.get("is_active") is False:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "cannot_deactivate_self")
    if data.get("is_active") and not user.is_active:
        await _staff_slot(session, ctx.tenant)
    if (phone := data.pop("phone", None)) is not None:
        user.phone = normalize_phone(phone)
    if (password := data.pop("password", None)) is not None:
        user.password_hash = hash_password(password)
    if (roles := data.pop("roles", None)) is not None:
        user.roles = [r.value for r in roles]
    for k, v in data.items():
        setattr(user, k, v)
    try:
        await session.commit()
    except IntegrityError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, "phone_taken") from e
    return user


@router.get("/users/me/telegram-link")
async def telegram_link(ctx: Staff):
    """Xodim shu havolani ochsa, Telegram hisobi bog'lanadi va bildirishnomalar keladi."""
    if not ctx.tenant.bot_username:
        raise HTTPException(status.HTTP_409_CONFLICT, "bot_not_configured")
    code = make_link_code(ctx.user.id)
    return {"url": f"https://t.me/{ctx.tenant.bot_username}?start=staff_{code}"}


@router.get("/tenant", response_model=TenantOut)
async def get_tenant(ctx: Staff):
    return ctx.tenant


@router.patch("/tenant", response_model=TenantOut)
async def update_tenant(body: TenantUpdate, session: Session, ctx: StaffCtx = admin):
    if (body.online_payment_disabled is not None or body.cash_disabled is not None) and not ctx.user.is_owner:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "only_owner_can_change_payments")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(ctx.tenant, k, v)
    await session.commit()
    return ctx.tenant


@router.post("/tenant/inpay", response_model=TenantOut)
async def connect_inpay(body: TenantInpayIn, session: Session, ctx: StaffCtx = owner_only):
    """Pul qaysi kassaga tushishini faqat do'kon egasi o'zgartiradi."""
    try:
        await shop_payments.connect(ctx.tenant, body.api_key.strip())
    except shop_payments.PaymentError as e:
        code = 422 if e.code in ("invalid_key", "live_key_required") else 502
        raise HTTPException(code, e.code) from e
    await session.commit()
    return ctx.tenant


@router.delete("/tenant/inpay", response_model=TenantOut)
async def disconnect_inpay(session: Session, ctx: StaffCtx = owner_only):
    ctx.tenant.inpay_api_key = None
    ctx.tenant.inpay_webhook_secret = None
    await session.commit()
    return ctx.tenant


class PayoutOut(BaseModel):
    orders: int
    total: int
    commission: int
    due: int


@router.get("/tenant/payouts", response_model=PayoutOut)
async def payouts(session: Session, ctx: StaffCtx = admin):
    """Tezdukon kassasiga tushgan va do'konga hali o'tkazilmagan pul."""
    count, total, fee = await shop_payments.owed(session, ctx.tenant.id)
    return PayoutOut(orders=count, total=total, commission=fee, due=total - fee)


@router.post("/tenant/resubmit", response_model=TenantOut)
async def resubmit(session: Session, background: BackgroundTasks, ctx: StaffCtx = owner_only):
    try:
        onboarding.resubmit(ctx.tenant)
    except onboarding.OnboardingError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, e.code) from e
    await session.commit()
    background.add_task(moderation_bot.submitted, ctx.tenant.id)
    return ctx.tenant


@router.post("/tenant/bot", response_model=TenantOut)
async def set_tenant_bot(body: TenantBotIn, session: Session, ctx: StaffCtx = admin):
    """Tenant o'z shop botini panel orqali o'zi ulaydi/almashtiradi (self-serve)."""
    token = body.token.strip()
    taken = await session.scalar(select(Tenant).where(Tenant.bot_token == token, Tenant.id != ctx.tenant.id))
    if taken is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "bot_already_used")

    bot = runtime.get_bot(token)
    try:
        me = await bot.get_me()
    except TelegramAPIError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "invalid_bot_token") from e

    old_bot = runtime.tenant_bot(ctx.tenant)
    if old_bot is not None and old_bot is not bot:
        try:
            await old_bot.delete_webhook()
        except TelegramAPIError:
            pass

    ctx.tenant.bot_token = token
    ctx.tenant.bot_username = me.username
    ctx.tenant.webhook_secret = secrets.token_urlsafe(32)
    await session.flush()

    public_url = get_settings().public_url
    await bot.set_webhook(
        f"{public_url.rstrip('/')}/tg/{ctx.tenant.slug}",
        secret_token=ctx.tenant.webhook_secret,
        drop_pending_updates=True,
    )
    await bot.set_chat_menu_button(
        menu_button=MenuButtonWebApp(
            text="🛒 Do‘kon", web_app=WebAppInfo(url=runtime.shop_url(public_url, ctx.tenant))
        )
    )

    await session.commit()
    return ctx.tenant
