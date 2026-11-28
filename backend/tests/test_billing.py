"""Obuna to'lovi: muddat faqat inPAY tasdig'i bilan, bir marta uzayadi."""

import hashlib
import hmac
import json
import time
from datetime import UTC, datetime, timedelta

import pytest
from aiogram import Bot
from sqlalchemy import update

from app.bot import platform
from app.core.config import get_settings
from app.core.db import SessionLocal
from app.models import Role, User
from app.services import billing
from app.services import inpay as inpay_client
from tests.conftest import login, make_tenant, make_user

SECRET = "whsec_test"


@pytest.fixture
def inpay(monkeypatch):
    """Soxta inPAY: to'lovlar lug'atda saqlanadi."""
    payments: dict[str, dict] = {}

    async def request(method, path, **kw):
        if method == "POST":
            pid = f"p{len(payments) + 1}"
            payments[pid] = {
                "id": pid,
                "amount": kw["json"]["amount"],
                "status": "requires_payment_method",
                "livemode": False,
                "checkout_url": f"https://inpay.uz/checkout/{pid}",
            }
            return dict(payments[pid])
        return dict(payments[path.rsplit("/", 1)[1]])

    monkeypatch.setattr(billing, "_request", request)
    monkeypatch.setattr(get_settings(), "inpay_api_key", "sk_test_x")
    monkeypatch.setattr(get_settings(), "inpay_webhook_secret", SECRET)
    return payments


def signed(provider_id: str, secret: str = SECRET) -> dict:
    body = json.dumps({"data": {"object": {"id": provider_id, "status": "succeeded"}}}).encode()
    stamp = int(time.time())
    sign = hmac.new(secret.encode(), f"{stamp}.".encode() + body, hashlib.sha256).hexdigest()
    return {"content": body, "headers": {"X-Inpay-Signature": f"t={stamp},v1={sign}"}}


async def state(client, headers) -> dict:
    r = await client.get("/api/billing", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


async def test_disabled_without_key(client, owner):
    _, headers = owner
    data = await state(client, headers)
    assert data["enabled"] is False and data["trial"] is True and data["active"] is True
    r = await client.post("/api/billing/payments", json={"months": 1}, headers=headers)
    assert r.status_code == 503
    assert (await client.post("/api/billing/webhook", json={})).status_code == 404


async def test_payment_extends_once_after_trial(client, owner, inpay):
    _, headers = owner
    before = datetime.fromisoformat((await state(client, headers))["until"])
    r = await client.post("/api/billing/payments", json={"months": 3}, headers=headers)
    assert r.status_code == 201, r.text
    assert r.json()["amount"] == 597_000
    options = {o["months"]: o["amount"] for o in (await state(client, headers))["options"]}
    assert options == {1: 199_000, 3: 597_000, 12: 1_990_000}
    again = await client.post("/api/billing/payments", json={"months": 3}, headers=headers)
    assert again.json()["id"] == r.json()["id"] and len(inpay) == 1

    # Webhook "to'landi" desa ham inPAY tasdiqlamaguncha muddat o'zgarmaydi
    assert (await client.post("/api/billing/webhook", **signed("p1"))).status_code == 200
    assert datetime.fromisoformat((await state(client, headers))["until"]) == before

    inpay["p1"]["status"] = "succeeded"
    for _ in range(2):
        assert (await client.post("/api/billing/webhook", **signed("p1"))).status_code == 200
    r = await client.post("/api/billing/refresh", headers=headers)
    data = r.json()
    assert datetime.fromisoformat(data["until"]) == before + timedelta(days=90)
    assert data["trial"] is False and data["payments"][0]["status"] == "paid"


async def test_webhook_rejects_bad_signature(client, owner, inpay):
    r = await client.post("/api/billing/webhook", **signed("p1", "wrong"))
    assert r.status_code == 403


async def test_wrong_amount_or_test_payment_in_production_ignored(client, owner, inpay, monkeypatch):
    _, headers = owner
    await client.post("/api/billing/payments", json={"months": 1}, headers=headers)
    inpay["p1"].update(status="succeeded", amount=1000)
    r = await client.post("/api/billing/refresh", headers=headers)
    assert r.json()["trial"] is True

    inpay["p1"]["amount"] = 199_000
    monkeypatch.setattr(get_settings(), "env", "production")
    r = await client.post("/api/billing/refresh", headers=headers)
    assert r.json()["trial"] is True


async def test_tenant_isolation_and_roles(client, owner, inpay):
    _, headers = owner
    await client.post("/api/billing/payments", json={"months": 1}, headers=headers)
    other = await make_tenant("boshqa")
    await make_user(other, "+998907776655", [Role.OWNER])
    await make_user(other, "+998907776644", [Role.OPERATOR])
    theirs = await login(client, "90 777 66 55")
    assert (await state(client, theirs))["payments"] == []

    inpay["p1"]["status"] = "succeeded"
    await client.post("/api/billing/refresh", headers=headers)
    assert (await state(client, theirs))["trial"] is True
    operator = await login(client, "90 777 66 44")
    assert (await client.get("/api/billing", headers=operator)).status_code == 403


def test_old_signature_rejected():
    body = b"{}"
    stamp = 1_000_000
    sign = hmac.new(SECRET.encode(), f"{stamp}.".encode() + body, hashlib.sha256).hexdigest()
    header = f"t={stamp},v1={sign}"
    assert inpay_client.valid_signature(header, body, SECRET, now=stamp + 10)
    assert not inpay_client.valid_signature(header, body, SECRET, now=datetime.now(UTC).timestamp())


async def test_bot_pay_button_only_for_own_shop(client, owner, inpay, monkeypatch):
    methods: list = []

    async def call(self, method, request_timeout=None):
        methods.append(method)
        return True

    monkeypatch.setattr(Bot, "__call__", call)
    monkeypatch.setattr(get_settings(), "platform_bot_token", "999:platform")
    tenant, _ = owner
    other = await make_tenant("boshqa")
    async with SessionLocal() as s:
        await s.execute(update(User).where(User.tenant_id == tenant.id).values(platform_telegram_id=7))
        await s.commit()

    async def press(data: str, n: int):
        message = {"message_id": n, "date": 0, "chat": {"id": 7, "type": "private"}}
        query = {
            "id": str(n),
            "chat_instance": "1",
            "data": data,
            "from": {"id": 7, "is_bot": False, "first_name": "Ali", "language_code": "uz"},
            "message": message,
        }
        r = await client.post(
            "/tg/platform/webhook",
            json={"update_id": n, "callback_query": query},
            headers={"X-Telegram-Bot-Api-Secret-Token": platform.webhook_secret()},
        )
        assert r.status_code == 200

    await press(f"pay:{other.id}", 1)
    assert not inpay
    await press(f"pay:{tenant.id}", 2)
    assert len(inpay) == 1
    assert "inpay.uz/checkout/p1" in str(methods[-1].reply_markup)


async def test_free_plan_limits_active_staff(client):
    tenant = await make_tenant("limitshop", created_at=datetime.now(UTC) - timedelta(days=60))
    other = await make_tenant("paidshop", bot_token=None, paid_until=datetime.now(UTC) + timedelta(days=5))
    await make_user(tenant, "+998900000001", [Role.OWNER])
    second = await make_user(tenant, "+998900000002", [Role.COURIER])
    # Boshqa do'kon xodimlari hisobga kirmaydi
    for n in range(3, 7):
        await make_user(other, f"+99890000000{n}", [Role.OWNER] if n == 3 else [Role.COURIER])
    owner = await login(client, "+998900000001")

    def body(phone):
        return {"phone": phone, "full_name": "Xodim", "password": "secret1", "roles": ["courier"]}

    r = await client.post("/api/users", json=body("+998900000011"), headers=owner)
    assert r.status_code == 201, r.text
    third = r.json()["id"]
    r = await client.post("/api/users", json=body("+998900000012"), headers=owner)
    assert (r.status_code, r.json()["detail"]) == (409, "staff_limit")

    off = await client.patch(f"/api/users/{second.id}", json={"is_active": False}, headers=owner)
    assert off.status_code == 200
    r = await client.post("/api/users", json=body("+998900000012"), headers=owner)
    assert r.status_code == 201
    r = await client.patch(f"/api/users/{second.id}", json={"is_active": True}, headers=owner)
    assert r.status_code == 409
    # Faol xodimni tahrirlash cheklanmaydi
    r = await client.patch(f"/api/users/{third}", json={"is_active": True, "full_name": "A"}, headers=owner)
    assert r.status_code == 200

    paid = await login(client, "+998900000003")
    r = await client.post("/api/users", json=body("+998900000013"), headers=paid)
    assert r.status_code == 201
