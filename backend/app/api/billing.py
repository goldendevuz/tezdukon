"""Obuna: holat, to'lov ochish va inPAY webhook'i."""

import json
from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import Session, StaffCtx, require_roles
from app.core.config import get_settings
from app.models import Role, SubscriptionPayment
from app.services import billing, inpay, notify

router = APIRouter(prefix="/api/billing", tags=["billing"])
admin = require_roles(Role.ADMIN)

ERRORS = {
    "billing_disabled": status.HTTP_503_SERVICE_UNAVAILABLE,
    "bad_months": 422,
    "provider_unavailable": status.HTTP_502_BAD_GATEWAY,
    "provider_error": status.HTTP_502_BAD_GATEWAY,
}


class PaymentOut(BaseModel):
    id: UUID
    months: int
    amount: int
    status: str
    checkout_url: str | None
    created_at: datetime
    paid_at: datetime | None
    period_end: datetime | None

    model_config = {"from_attributes": True}


class OptionOut(BaseModel):
    months: int
    amount: int


class BillingOut(BaseModel):
    enabled: bool
    price: int
    options: list[OptionOut]
    until: datetime
    active: bool
    trial: bool
    payments: list[PaymentOut]


class PayIn(BaseModel):
    months: int = 1


def _fail(e: billing.BillingError) -> HTTPException:
    return HTTPException(ERRORS.get(e.code, 502), e.code)


async def _overview(session: Session, ctx: StaffCtx) -> BillingOut:
    await session.refresh(ctx.tenant)
    rows = await session.scalars(
        select(SubscriptionPayment)
        .where(SubscriptionPayment.tenant_id == ctx.tenant.id)
        .order_by(SubscriptionPayment.id.desc())
        .limit(20)
    )
    now = billing.access(ctx.tenant)
    return BillingOut(
        enabled=billing.enabled(),
        price=get_settings().subscription_price,
        options=[OptionOut(months=n, amount=billing.price_for(n)) for n in billing.MONTH_OPTIONS],
        until=now.until,
        active=now.active,
        trial=now.trial,
        payments=[PaymentOut.model_validate(p) for p in rows],
    )


@router.get("", response_model=BillingOut)
async def overview(session: Session, ctx: StaffCtx = admin):
    return await _overview(session, ctx)


@router.post("/payments", response_model=PaymentOut, status_code=201)
async def pay(body: PayIn, session: Session, ctx: StaffCtx = admin):
    try:
        return await billing.create_payment(session, ctx.tenant, ctx.user, body.months)
    except billing.BillingError as e:
        raise _fail(e) from e


@router.post("/refresh", response_model=BillingOut)
async def refresh(session: Session, background: BackgroundTasks, ctx: StaffCtx = admin):
    """Webhook kechiksa: so'nggi ochiq to'lovlar holatini tekshiradi."""
    if billing.enabled():
        pending = list(
            await session.scalars(
                select(SubscriptionPayment.id)
                .where(
                    SubscriptionPayment.tenant_id == ctx.tenant.id,
                    SubscriptionPayment.status == "pending",
                    SubscriptionPayment.created_at > datetime.now(UTC) - timedelta(days=2),
                )
                .order_by(SubscriptionPayment.id.desc())
                .limit(5)
            )
        )
        for payment_id in pending:
            try:
                if await billing.sync_payment(session, payment_id):
                    background.add_task(notify.subscription_paid, payment_id)
            except billing.BillingError as e:
                raise _fail(e) from e
    return await _overview(session, ctx)


@router.post("/webhook", include_in_schema=False)
async def webhook(request: Request, session: Session, background: BackgroundTasks):
    if not billing.enabled():
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    raw = await request.body()
    secret = get_settings().inpay_webhook_secret
    if secret and not inpay.valid_signature(request.headers.get("X-Inpay-Signature", ""), raw, secret):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "bad_signature")
    try:
        provider_id = str(json.loads(raw)["data"]["object"]["id"])
    except (ValueError, KeyError, TypeError) as e:
        raise HTTPException(422, "bad_payload") from e
    payment_id = await session.scalar(
        select(SubscriptionPayment.id).where(SubscriptionPayment.provider_id == provider_id)
    )
    if payment_id:
        try:
            if await billing.sync_payment(session, payment_id):
                background.add_task(notify.subscription_paid, payment_id)
        except billing.BillingError as e:
            # 5xx — inPAY keyinroq qayta yuboradi
            raise _fail(e) from e
    return {"ok": True}
