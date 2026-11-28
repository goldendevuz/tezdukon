"""Xaridorning onlayn to'lovi: do'konning o'z kassasi, summa va holat faqat inPAY'dan."""

import hashlib
import hmac
import json
import time
from datetime import UTC, datetime, timedelta

import pytest

from app.core.config import get_settings
from app.core.db import SessionLocal
from app.models import Product, Role, Tenant
from app.services import inpay, platform_grace
from tests.conftest import init_data, login, make_tenant, make_user

KEY = "sk_live_" + "a" * 32
SECRET = "whsec_shop"


@pytest.fixture
def provider(monkeypatch):
    payments: dict[str, dict] = {}
    keys: list[str] = []

    async def request(method, path, *, key, **kw):
        keys.append(key)
        if path == "/webhooks/secret/":
            if key != KEY:
                raise inpay.InpayError("provider_error")
            return {"secret": SECRET}
        if method == "POST" and path == "/payments/":
            pid = f"pay{len(payments) + 1}"
            payments[pid] = {
                "id": pid,
                "amount": kw["json"]["amount"],
                "status": "requires_payment_method",
                "livemode": True,
                "checkout_url": f"https://inpay.uz/checkout/{pid}",
            }
            return dict(payments[pid])
        pid = path.split("/")[2]
        if path.endswith("/cancel"):
            if payments[pid]["status"] == "succeeded":
                raise inpay.InpayError("provider_error")
            payments[pid]["status"] = "canceled"
        return dict(payments[pid])

    monkeypatch.setattr(inpay, "request", request)
    return payments, keys


async def shop(client, tenant: Tenant, tg_id: int = 5) -> tuple[dict, dict]:
    async with SessionLocal() as s:
        product = Product(tenant_id=tenant.id, name_uz="Kefir", name_ru="Кефир", price=14_000)
        s.add(product)
        await s.commit()
    body = {"init_data": init_data({"id": tg_id, "first_name": "Ali"})}
    r = await client.post(f"/api/shop/{tenant.slug}/auth", json=body)
    headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
    order = {
        "items": [{"product_id": str(product.id), "qty": "2"}],
        "contact_name": "Ali",
        "payment_method": "online",
    }
    return headers, order


async def connect(client, headers, key=KEY):
    return await client.post("/api/tenant/inpay", json={"api_key": key}, headers=headers)


async def test_only_owner_connects_and_key_is_never_returned(client, owner, provider):
    tenant, headers = owner
    await make_user(tenant, "+998907776611", [Role.ADMIN])
    admin = await login(client, "90 777 66 11")
    assert (await connect(client, admin)).status_code == 403
    assert (await connect(client, headers, "sk_live_" + "b" * 32)).status_code == 422
    r = await connect(client, headers)
    assert r.status_code == 200 and r.json()["online_payment"] is True
    assert KEY not in r.text and SECRET not in r.text
    assert KEY not in (await client.get(f"/api/shop/{tenant.slug}")).text
    r = await client.delete("/api/tenant/inpay", headers=headers)
    assert r.json()["online_payment"] is False


async def test_online_order_needs_connected_shop(client, owner, provider):
    tenant, _ = owner
    customer, order = await shop(client, tenant)
    r = await client.post(f"/api/shop/{tenant.slug}/orders", json=order, headers=customer)
    assert r.status_code == 422 and r.json()["detail"]["code"] == "online_unavailable"


async def test_checkout_webhook_and_amount_change(client, owner, provider):
    payments, keys = provider
    tenant, headers = owner
    await connect(client, headers)
    customer, body = await shop(client, tenant)
    base = f"/api/shop/{tenant.slug}"
    order = (await client.post(f"{base}/orders", json=body, headers=customer)).json()
    pay = f"{base}/orders/{order['id']}/pay"

    first = (await client.post(pay, headers=customer)).json()
    assert first == {"paid": False, "url": "https://inpay.uz/checkout/pay1"}
    assert (await client.post(pay, headers=customer)).json() == first and len(payments) == 1
    assert set(keys) == {KEY}

    # Yetkazish haqi qo'shilsa eski havola yopiladi va yangi summaga ochiladi
    r = await client.patch(f"/api/orders/{order['id']}", json={"delivery_fee": 5000}, headers=headers)
    assert r.status_code == 200
    assert payments["pay1"]["status"] == "canceled"
    second = (await client.post(pay, headers=customer)).json()
    assert second["url"].endswith("pay2") and payments["pay2"]["amount"] == 33_000

    def signed(secret=SECRET):
        raw = json.dumps({"data": {"object": {"id": "pay2"}}}).encode()
        stamp = int(time.time())
        sign = hmac.new(secret.encode(), f"{stamp}.".encode() + raw, hashlib.sha256).hexdigest()
        return {"content": raw, "headers": {"X-Inpay-Signature": f"t={stamp},v1={sign}"}}

    async def state() -> str:
        r = await client.get(f"/api/orders/{order['id']}", headers=headers)
        return r.json()["payment_status"]

    hook = f"{base}/payments/webhook"
    assert (await client.post(hook, **signed("x"))).status_code == 403
    assert (await client.post(hook, **signed())).status_code == 200
    assert await state() == "unpaid"
    payments["pay2"].update(status="succeeded", amount=1000)
    await client.post(hook, **signed())
    assert await state() == "unpaid"
    payments["pay2"]["amount"] = 33_000
    await client.post(hook, **signed())
    assert await state() == "paid"
    assert (await client.post(pay, headers=customer)).json() == {"paid": True, "url": None}


async def test_courier_cannot_mark_online_order_paid(client, owner, provider):
    tenant, headers = owner
    await connect(client, headers)
    await make_user(tenant, "+998907776622", [Role.OPERATOR])
    operator = await login(client, "90 777 66 22")
    customer, body = await shop(client, tenant)
    r = await client.post(f"/api/shop/{tenant.slug}/orders", json=body, headers=customer)
    url = f"/api/orders/{r.json()['id']}"
    r = await client.patch(url, json={"payment_status": "paid"}, headers=operator)
    assert r.status_code == 403
    assert (await client.patch(url, json={"payment_status": "paid"}, headers=headers)).status_code == 200


async def test_payment_is_isolated_between_shops_and_customers(client, owner, provider):
    tenant, headers = owner
    await connect(client, headers)
    customer, body = await shop(client, tenant)
    base = f"/api/shop/{tenant.slug}"
    order = (await client.post(f"{base}/orders", json=body, headers=customer)).json()
    await client.post(f"{base}/orders/{order['id']}/pay", headers=customer)

    stranger, _ = await shop(client, tenant, tg_id=6)
    r = await client.post(f"{base}/orders/{order['id']}/pay", headers=stranger)
    assert r.status_code == 404
    other = await make_tenant("boshqa", inpay_api_key=KEY)
    their, _ = await shop(client, other)
    r = await client.post(f"/api/shop/{other.slug}/orders/{order['id']}/pay", headers=their)
    assert r.status_code == 404
    # Boshqa do'kon webhook'i bu buyurtmaga tegmaydi
    provider[0]["pay1"]["status"] = "succeeded"
    r = await client.post(
        f"/api/shop/{other.slug}/payments/webhook", json={"data": {"object": {"id": "pay1"}}}
    )
    assert r.status_code == 200
    r = await client.get(f"/api/orders/{order['id']}", headers=headers)
    assert r.json()["payment_status"] == "unpaid"


async def test_platform_kassa_needs_owner_consent_and_tracks_debt(client, owner, provider, monkeypatch):
    payments, keys = provider
    tenant, headers = owner
    monkeypatch.setattr(get_settings(), "inpay_api_key", "sk_live_" + "p" * 32)
    monkeypatch.setattr(get_settings(), "inpay_webhook_secret", None)
    customer, body = await shop(client, tenant)
    base = f"/api/shop/{tenant.slug}"
    # Rozilik berilmaguncha Tezdukon kassasi ishlatilmaydi
    assert (await client.post(f"{base}/orders", json=body, headers=customer)).status_code == 422
    await make_user(tenant, "+998907776633", [Role.ADMIN])
    admin = await login(client, "90 777 66 33")
    r = await client.patch("/api/tenant", json={"platform_payments": True}, headers=admin)
    assert r.status_code == 403
    r = await client.patch("/api/tenant", json={"platform_payments": True}, headers=headers)
    assert r.json()["online_payment"] is True and r.json()["own_inpay"] is False

    order = (await client.post(f"{base}/orders", json=body, headers=customer)).json()
    await client.post(f"{base}/orders/{order['id']}/pay", headers=customer)
    assert keys[-1] == get_settings().inpay_api_key
    payments["pay1"]["status"] = "succeeded"
    r = await client.post(f"{base}/payments/webhook", json={"data": {"object": {"id": "pay1"}}})
    assert r.status_code == 200
    due = (await client.get("/api/tenant/payouts", headers=headers)).json()
    assert due == {"orders": 1, "total": 28_000, "commission": 1_680, "due": 26_320}

    other = await make_tenant("boshqa")
    await make_user(other, "+998907776644", [Role.OWNER])
    theirs = await login(client, "90 777 66 44")
    assert (await client.get("/api/tenant/payouts", headers=theirs)).json()["orders"] == 0


async def test_platform_kassa_expires_after_grace_with_warnings(client, owner, provider, monkeypatch):
    payments, _ = provider
    tenant, headers = owner
    monkeypatch.setattr(get_settings(), "inpay_api_key", "sk_live_" + "p" * 32)
    monkeypatch.setattr(get_settings(), "inpay_webhook_secret", None)
    texts: list[str] = []

    async def deliver(_session, _tenant, text):
        texts.append(text)

    monkeypatch.setattr(platform_grace, "_deliver", deliver)
    await client.patch("/api/tenant", json={"platform_payments": True}, headers=headers)
    customer, body = await shop(client, tenant)
    base = f"/api/shop/{tenant.slug}"
    order = (await client.post(f"{base}/orders", json=body, headers=customer)).json()
    await client.post(f"{base}/orders/{order['id']}/pay", headers=customer)

    async def state() -> dict:
        return (await client.get("/api/auth/me", headers=headers)).json()["tenant"]

    assert (await state())["platform_until"] is None
    payments["pay1"]["status"] = "succeeded"
    await client.post(f"{base}/payments/webhook", json={"data": {"object": {"id": "pay1"}}})
    until = datetime.fromisoformat((await state())["platform_until"])
    assert timedelta(days=9, hours=23) < until - datetime.now(UTC) <= timedelta(days=10)

    assert await platform_grace.warn_due() == 1
    assert await platform_grace.warn_due() == 0
    for left, expected in [(timedelta(days=5), 0), (timedelta(days=3), 1), (timedelta(hours=20), 1)]:
        assert await platform_grace.warn_due(until - left) == expected
    assert await platform_grace.warn_due(until + timedelta(seconds=1)) == 1
    assert await platform_grace.warn_due(until + timedelta(days=2)) == 0
    assert len(texts) == 4 and "o'chdi" in texts[-1]

    async with SessionLocal() as s:
        row = await s.get(Tenant, tenant.id)
        row.platform_since -= timedelta(days=11)
        await s.commit()
    assert (await state())["online_payment"] is False
    r = await client.post(f"{base}/orders", json=body, headers=customer)
    assert r.status_code == 422
    # O'z kassasi ulansa onlayn to'lov qaytadi
    assert (await connect(client, headers)).json()["online_payment"] is True
