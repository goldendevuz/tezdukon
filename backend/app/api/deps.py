from dataclasses import dataclass
from datetime import datetime
from typing import Annotated
from uuid import UUID

import jwt
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.security import decode_token, subject_id
from app.models import Customer, Moderation, Role, Tenant, User
from app.services import operations

Session = Annotated[AsyncSession, Depends(get_session)]
bearer = HTTPBearer(auto_error=False)


def _unauthorized(detail: str = "not_authenticated") -> HTTPException:
    return HTTPException(status.HTTP_401_UNAUTHORIZED, detail)


def _payload(creds: HTTPAuthorizationCredentials | None, kind: str) -> dict:
    if creds is None:
        raise _unauthorized()
    try:
        data = decode_token(creds.credentials)
    except jwt.PyJWTError as e:
        raise _unauthorized("invalid_token") from e
    if data.get("kind") != kind or data.get("typ") != "access":
        raise _unauthorized("invalid_token")
    return data


@dataclass
class StaffCtx:
    user: User
    tenant: Tenant


async def current_staff(
    session: Session, creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]
) -> StaffCtx:
    data = _payload(creds, "staff")
    user = await session.get(User, subject_id(data))
    if user is None or not user.is_active:
        raise _unauthorized()
    tenant = await session.get(Tenant, user.tenant_id)
    if tenant is None or not tenant.is_active:
        raise _unauthorized("tenant_inactive")
    return StaffCtx(user=user, tenant=tenant)


Staff = Annotated[StaffCtx, Depends(current_staff)]


def _offline_meta(
    idempotency_key: Annotated[UUID | None, Header()] = None,
    x_occurred_at: Annotated[datetime | None, Header()] = None,
    x_sent_at: Annotated[datetime | None, Header()] = None,
) -> operations.OfflineMeta:
    return operations.OfflineMeta(key=idempotency_key, occurred_at=x_occurred_at, sent_at=x_sent_at)


Offline = Annotated[operations.OfflineMeta, Depends(_offline_meta)]


async def begin_operation(
    session: AsyncSession, ctx: StaffCtx, meta: operations.OfflineMeta, name: str
) -> operations.Operation:
    """`name` — amal va uning obyekti; boshqa amalga ishlatilgan kalit rad etiladi."""
    try:
        return await operations.begin(
            session, tenant_id=ctx.tenant.id, user_id=ctx.user.id, meta=meta, name=name
        )
    except operations.OperationError as e:
        code = status.HTTP_409_CONFLICT if e.code == "idempotency_key_reused" else 422
        raise HTTPException(code, e.code) from e


def require_roles(*roles: Role):
    async def dep(ctx: Staff) -> StaffCtx:
        if not ctx.user.has_any(*roles):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")
        return ctx

    return Depends(dep)


async def any_tenant_by_slug(session: Session, slug: str) -> Tenant:
    """To'lov webhook'lari uchun: yopilgan do'konga tushgan pul ham qayd etilishi kerak."""
    tenant = await session.scalar(select(Tenant).where(Tenant.slug == slug))
    if tenant is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "tenant_not_found")
    return tenant


async def tenant_by_slug(session: Session, slug: str) -> Tenant:
    """Xaridorlarga ochiq do'kon: bloklangan yoki moderatsiyada rad etilgani yopiq."""
    tenant = await any_tenant_by_slug(session, slug)
    if not tenant.is_active:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "tenant_not_found")
    if tenant.moderation == Moderation.REJECTED:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "shop_unavailable")
    return tenant


ShopTenant = Annotated[Tenant, Depends(tenant_by_slug)]
AnyShopTenant = Annotated[Tenant, Depends(any_tenant_by_slug)]


@dataclass
class CustomerCtx:
    customer: Customer
    tenant: Tenant


async def current_customer(
    session: Session,
    tenant: ShopTenant,
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> CustomerCtx:
    data = _payload(creds, "customer")
    if data.get("tid") != str(tenant.id):
        raise _unauthorized("wrong_tenant")
    customer = await session.get(Customer, subject_id(data))
    if customer is None or customer.tenant_id != tenant.id:
        raise _unauthorized()
    return CustomerCtx(customer=customer, tenant=tenant)


ShopCustomer = Annotated[CustomerCtx, Depends(current_customer)]
