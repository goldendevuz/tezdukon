"""Brauzerdagi vitrina: yoqilgan do'konda mehmon buyurtmasi, chegaralar va izolyatsiya."""

from app.core.db import SessionLocal
from app.models import Product
from app.services import web_store
from tests.conftest import make_tenant


async def product(tenant) -> str:
    async with SessionLocal() as s:
        p = Product(tenant_id=tenant.id, name_uz="Kefir", name_ru="Кефир", price=14_000)
        s.add(p)
        await s.commit()
        return str(p.id)


async def guest(client, slug) -> dict:
    r = await client.post(f"/api/shop/{slug}/auth/guest")
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def body(pid: str, phone="+998901234567") -> dict:
    return {"items": [{"product_id": pid, "qty": "1"}], "contact_name": "Ali", "contact_phone": phone}


async def test_disabled_by_default(client):
    await make_tenant()
    assert (await client.post("/api/shop/azizon/auth/guest")).status_code == 403
    assert (await client.get("/api/shop/azizon")).json()["web_store_enabled"] is False


async def test_guest_orders_and_sees_only_own(client):
    tenant = await make_tenant(web_store_enabled=True)
    pid = await product(tenant)
    first = await guest(client, "azizon")
    url = "/api/shop/azizon/orders"
    r = await client.post(url, json=body(pid, ""), headers=first)
    assert r.status_code == 422 and r.json()["detail"] == "phone_required"
    r = await client.post(url, json=body(pid, "90 123 45 67"), headers=first)
    assert r.status_code == 201 and r.json()["contact_phone"] == "+998901234567"
    # Xuddi shu raqamni yozgan boshqa mehmon bu buyurtmani ko'rmaydi
    second = await guest(client, "azizon")
    assert (await client.get(url, headers=second)).json() == []
    assert len((await client.get(url, headers=first)).json()) == 1


async def test_limits_and_tenant_isolation(client, monkeypatch):
    monkeypatch.setattr(web_store, "PER_PHONE_HOURLY", 2)
    tenant = await make_tenant(web_store_enabled=True)
    other = await make_tenant("boshqa", web_store_enabled=True)
    pid = await product(tenant)
    headers = await guest(client, "azizon")
    for _ in range(2):
        r = await client.post("/api/shop/azizon/orders", json=body(pid), headers=headers)
        assert r.status_code == 201
    r = await client.post("/api/shop/azizon/orders", json=body(pid), headers=headers)
    assert r.status_code == 429
    r = await client.post(f"/api/shop/{other.slug}/orders", json=body(pid), headers=headers)
    assert r.status_code == 401
    their = await guest(client, other.slug)
    r = await client.post(f"/api/shop/{other.slug}/orders", json=body(pid), headers=their)
    assert r.status_code == 422


async def test_turning_off_stops_guest_orders(client, owner):
    tenant, staff = owner
    pid = await product(tenant)
    await client.patch("/api/tenant", json={"web_store_enabled": True}, headers=staff)
    headers = await guest(client, tenant.slug)
    await client.patch("/api/tenant", json={"web_store_enabled": False}, headers=staff)
    r = await client.post(f"/api/shop/{tenant.slug}/orders", json=body(pid), headers=headers)
    assert r.status_code == 422 and r.json()["detail"] == "web_store_disabled"
