"""Platforma administratorlari paneli: do'konlar moderatsiyasi, obuna, foydalanuvchilar, xabar.

Bu yerdagi so'rovlar tenant_id bo'yicha filtrlanmaydi: administrator barcha do'konlarni
ko'radi. Ruxsat faqat PLATFORM_ADMIN_IDS ro'yxatidagi Telegram ID'ga bog'langan hisobga beriladi.
"""

from datetime import timedelta
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select

from app.api.deps import Session, Staff, StaffCtx
from app.core.config import get_settings
from app.models import Order, Tenant, User
from app.services import billing, broadcast, onboarding
from app.services import moderation as moderation_bot

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _is_platform_admin(ctx: StaffCtx) -> bool:
    tg = ctx.user.platform_telegram_id
    return tg is not None and tg in get_settings().platform_admin_ids


async def platform_admin(ctx: Staff) -> StaffCtx:
    if not _is_platform_admin(ctx):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "not_platform_admin")
    return ctx


Admin = Annotated[StaffCtx, Depends(platform_admin)]

STATUSES = ("pending", "approved", "rejected", "blocked")


class ModerateIn(BaseModel):
    action: Literal["approve", "reject", "block"]
    note: str | None = Field(default=None, max_length=500)


class ExtendIn(BaseModel):
    days: int = Field(ge=1, le=365)


class UserActiveIn(BaseModel):
    is_active: bool


class BroadcastIn(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    dry_run: bool = False


def _tenant_out(tenant: Tenant, owner: User | None) -> dict:
    return {
        "id": str(tenant.id),
        "slug": tenant.slug,
        "name": tenant.name,
        "web_url": tenant.web_url,
        "moderation": tenant.moderation,
        "is_active": tenant.is_active,
        "moderation_note": tenant.moderation_note,
        "self_registered": tenant.self_registered,
        "paid_until": tenant.paid_until,
        "created_at": tenant.created_at,
        "owner": {"full_name": owner.full_name, "phone": owner.phone} if owner else None,
    }


@router.get("/me")
async def me(ctx: Staff) -> dict:
    return {"is_platform_admin": _is_platform_admin(ctx)}


@router.get("/stats", dependencies=[Depends(platform_admin)])
async def stats(session: Session) -> dict:
    by_status = dict(
        (await session.execute(select(Tenant.moderation, func.count()).group_by(Tenant.moderation))).all()
    )
    return {
        "tenants": {
            "pending": by_status.get("pending", 0),
            "approved": by_status.get("approved", 0),
            "rejected": by_status.get("rejected", 0),
            "blocked": await session.scalar(
                select(func.count()).select_from(Tenant).where(Tenant.is_active.is_(False))
            ),
        },
        "users": await session.scalar(select(func.count()).select_from(User)),
        "orders": await session.scalar(select(func.count()).select_from(Order)),
    }


@router.get("/tenants", dependencies=[Depends(platform_admin)])
async def tenants(
    session: Session,
    status_filter: Annotated[
        str, Query(alias="status", pattern="^(all|pending|approved|rejected|blocked)$")
    ] = "all",
    q: Annotated[str | None, Query(max_length=100)] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
) -> list[dict]:
    query = select(Tenant).order_by(Tenant.created_at.desc()).limit(limit)
    if status_filter == "blocked":
        query = query.where(Tenant.is_active.is_(False))
    elif status_filter != "all":
        query = query.where(Tenant.moderation == status_filter, Tenant.is_active.is_(True))
    if q:
        like = f"%{q.strip()}%"
        phone_match = select(User.tenant_id).where(User.phone.ilike(like))
        query = query.where(or_(Tenant.name.ilike(like), Tenant.slug.ilike(like), Tenant.id.in_(phone_match)))
    found = list((await session.scalars(query)).all())
    owners: dict = {}
    if found:
        for user in await session.scalars(
            select(User).where(User.tenant_id.in_([t.id for t in found])).order_by(User.created_at)
        ):
            if user.is_owner:
                owners.setdefault(user.tenant_id, user)
    return [_tenant_out(t, owners.get(t.id)) for t in found]


@router.post("/tenants/{tenant_id}/moderate", dependencies=[Depends(platform_admin)])
async def moderate(tenant_id: UUID, body: ModerateIn, session: Session, background: BackgroundTasks) -> dict:
    tenant = await session.get(Tenant, tenant_id, with_for_update=True)
    if tenant is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "tenant_not_found")
    try:
        onboarding.moderate(tenant, body.action, body.note)
    except onboarding.OnboardingError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, e.code) from e
    await session.commit()
    background.add_task(moderation_bot.decided, tenant_id)
    return _tenant_out(tenant, None)


@router.post("/tenants/{tenant_id}/extend", dependencies=[Depends(platform_admin)])
async def extend(tenant_id: UUID, body: ExtendIn, session: Session) -> dict:
    tenant = await session.get(Tenant, tenant_id, with_for_update=True)
    if tenant is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "tenant_not_found")
    tenant.paid_until = billing.access(tenant).until + timedelta(days=body.days)
    await session.commit()
    return {"id": str(tenant.id), "paid_until": tenant.paid_until}


@router.get("/users", dependencies=[Depends(platform_admin)])
async def users(
    session: Session,
    q: Annotated[str | None, Query(max_length=100)] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
) -> list[dict]:
    query = (
        select(User, Tenant.name)
        .join(Tenant, Tenant.id == User.tenant_id)
        .order_by(User.created_at.desc())
        .limit(limit)
    )
    if q:
        like = f"%{q.strip()}%"
        query = query.where(or_(User.phone.ilike(like), User.full_name.ilike(like)))
    return [
        {
            "id": str(user.id),
            "phone": user.phone,
            "full_name": user.full_name,
            "roles": list(user.roles),
            "is_active": user.is_active,
            "tenant_id": str(user.tenant_id),
            "tenant_name": tenant_name,
        }
        for user, tenant_name in (await session.execute(query)).all()
    ]


@router.post("/users/{user_id}/active", dependencies=[Depends(platform_admin)])
async def set_user_active(user_id: UUID, body: UserActiveIn, session: Session, ctx: Admin) -> dict:
    if user_id == ctx.user.id and not body.is_active:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "cannot_block_self")
    user = await session.get(User, user_id, with_for_update=True)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "user_not_found")
    user.is_active = body.is_active
    await session.commit()
    return {"id": str(user.id), "is_active": user.is_active}


@router.post("/broadcast", dependencies=[Depends(platform_admin)])
async def send_broadcast(body: BroadcastIn, background: BackgroundTasks) -> dict:
    chats = await broadcast.owner_chats()
    if not body.dry_run:
        background.add_task(broadcast.send, chats, body.text)
    return {"recipients": len(chats), "sent": False if body.dry_run else True}
