from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.api.deps import Session, Staff, StaffCtx, require_roles
from app.core.security import hash_password, make_link_code, normalize_phone
from app.models import Role, User
from app.schemas import TenantOut, TenantUpdate, UserCreate, UserOut, UserUpdate

router = APIRouter(prefix="/api", tags=["users"])
admin = require_roles(Role.ADMIN)


@router.get("/users", response_model=list[UserOut])
async def list_users(ctx: Staff, session: Session):
    return await session.scalars(select(User).where(User.tenant_id == ctx.tenant.id).order_by(User.full_name))


@router.post("/users", response_model=UserOut, status_code=201)
async def create_user(body: UserCreate, session: Session, ctx: StaffCtx = admin):
    if Role.OWNER in body.roles and not ctx.user.is_owner:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "only_owner_can_grant_owner")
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
async def update_user(user_id: int, body: UserUpdate, session: Session, ctx: StaffCtx = admin):
    user = await session.get(User, user_id)
    if user is None or user.tenant_id != ctx.tenant.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    data = body.model_dump(exclude_unset=True)
    is_owner = ctx.user.is_owner
    if not is_owner and (Role.OWNER in user.roles or Role.OWNER in (data.get("roles") or [])):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "only_owner_can_edit_owner")
    if user.id == ctx.user.id and data.get("is_active") is False:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "cannot_deactivate_self")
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
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(ctx.tenant, k, v)
    await session.commit()
    return ctx.tenant
