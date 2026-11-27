from dataclasses import dataclass
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.security import decode_token, subject_id
from app.models import Customer, Role, Tenant, User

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


def require_roles(*roles: Role):
    async def dep(ctx: Staff) -> StaffCtx:
        if not ctx.user.has_any(*roles):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")
        return ctx

    return Depends(dep)


async def tenant_by_slug(session: Session, slug: str) -> Tenant:
    tenant = await session.scalar(select(Tenant).where(Tenant.slug == slug, Tenant.is_active.is_(True)))
    if tenant is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "tenant_not_found")
    return tenant


ShopTenant = Annotated[Tenant, Depends(tenant_by_slug)]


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
