import jwt
from fastapi import APIRouter, BackgroundTasks, HTTPException, status
from sqlalchemy import select

from app.api.deps import Session, Staff
from app.core.config import get_settings
from app.core.security import (
    InitDataError,
    create_token,
    decode_token,
    normalize_phone,
    subject_id,
    validate_init_data,
    verify_password,
)
from app.models import User
from app.schemas import (
    LoginIn,
    MeOut,
    MiniAppAuthIn,
    RefreshIn,
    RegisterIn,
    TenantOut,
    TokenOut,
    UserOut,
)
from app.services import cabinet, onboarding
from app.services import moderation as moderation_bot

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _tokens(user: User) -> TokenOut:
    return TokenOut(
        access_token=create_token(user.id, "staff", user.tenant_id),
        refresh_token=create_token(user.id, "staff", user.tenant_id, refresh=True),
    )


@router.post("/login", response_model=TokenOut)
async def login(body: LoginIn, session: Session):
    # Telefon raqam tenantlar orasida takrorlanishi mumkin; birinchi mosini olamiz.
    # Bir nechta tenantda ishlaydigan xodim uchun keyin tenant tanlash qo'shiladi.
    users = await session.scalars(
        select(User).where(User.phone == normalize_phone(body.phone), User.is_active.is_(True))
    )
    for user in users:
        if verify_password(body.password, user.password_hash):
            return _tokens(user)
    raise HTTPException(status.HTTP_401_UNAUTHORIZED, "bad_credentials")


@router.post("/telegram", response_model=TokenOut)
async def telegram_login(body: MiniAppAuthIn, session: Session):
    """Panel @tezdukon_bot ichida ochilganda: hisobi ulangan xodim parolsiz kiradi."""
    s = get_settings()
    if not s.platform_bot_token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid_init_data")
    try:
        tg_user = validate_init_data(body.init_data, s.platform_bot_token, s.tg_init_data_ttl)
    except InitDataError as e:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid_init_data") from e
    found = await cabinet.accounts(session, int(tg_user["id"]))
    if not found:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "not_linked")
    return _tokens(found[0][0])


@router.post("/register", response_model=TokenOut, status_code=201)
async def register(body: RegisterIn, session: Session, background: BackgroundTasks):
    """Yangi do'kon: darhol ishlaydi va moderatsiyaga tushadi."""
    try:
        user = await onboarding.register(session, **body.model_dump())
    except onboarding.OnboardingError as e:
        codes = {"slug_taken": 409, "phone_has_pending": 409, "too_many_signups": 429}
        raise HTTPException(codes.get(e.code, 422), e.code) from e
    background.add_task(moderation_bot.submitted, user.tenant_id)
    return _tokens(user)


@router.post("/refresh", response_model=TokenOut)
async def refresh(body: RefreshIn, session: Session):
    try:
        data = decode_token(body.refresh_token)
    except jwt.PyJWTError as e:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid_token") from e
    if data.get("typ") != "refresh" or data.get("kind") != "staff":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid_token")
    user = await session.get(User, subject_id(data))
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid_token")
    return _tokens(user)


@router.get("/me", response_model=MeOut)
async def me(ctx: Staff):
    return MeOut(user=UserOut.model_validate(ctx.user), tenant=TenantOut.model_validate(ctx.tenant))
