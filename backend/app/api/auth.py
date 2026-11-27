import jwt
from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.api.deps import Session, Staff
from app.core.security import create_token, decode_token, normalize_phone, subject_id, verify_password
from app.models import User
from app.schemas import LoginIn, MeOut, RefreshIn, TenantOut, TokenOut, UserOut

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
