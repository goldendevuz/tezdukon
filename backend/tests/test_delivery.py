from app.core.db import SessionLocal
from app.models import Order, Role, Tenant
from tests.conftest import login, make_user


def test_free_radius_stops_the_automatic_delivery_fee():
    assert Tenant(delivery_fee=15000, free_delivery_km=None).order_delivery_fee == 15000
    assert Tenant(delivery_fee=15000, free_delivery_km=5).order_delivery_fee == 0


async def test_owner_sets_and_clears_the_free_radius(client, owner):
    _, staff = owner
    r = await client.patch("/api/tenant", json={"free_delivery_km": 5}, headers=staff)
    assert r.status_code == 200, r.text
    assert (await client.get("/api/shop/azizon")).json()["free_delivery_km"] == 5
    r = await client.patch("/api/tenant", json={"free_delivery_km": None}, headers=staff)
    assert r.json()["free_delivery_km"] is None
    bad = await client.patch("/api/tenant", json={"free_delivery_km": 0}, headers=staff)
    assert bad.status_code == 422


def test_written_delivery_terms_stop_the_automatic_fee():
    assert Tenant(delivery_fee=15000, delivery_note_uz="Shahar ichida bepul").order_delivery_fee == 0


async def test_operator_records_the_agreed_delivery_fee(client, owner):
    tenant, staff = owner
    async with SessionLocal() as s:
        order = Order(
            tenant_id=tenant.id,
            number=1,
            contact_name="Ali",
            contact_phone="+998901234567",
            address="",
            payment_method="cash",
            subtotal=20000,
            total=20000,
        )
        s.add(order)
        await s.commit()
    url = f"/api/orders/{order.id}"
    r = await client.patch(url, json={"delivery_fee": 15000}, headers=staff)
    assert r.status_code == 200, r.text
    assert (r.json()["delivery_fee"], r.json()["total"]) == (15000, 35000)

    driver = await make_user(tenant, "+998907770031", [Role.COURIER])
    await client.patch(url, json={"courier_id": str(driver.id)}, headers=staff)
    courier = await login(client, "+998907770031")
    assert (await client.patch(url, json={"delivery_fee": 0}, headers=courier)).status_code == 403
    assert (await client.patch(url, json={"delivery_fee": -1}, headers=staff)).status_code == 422
    await client.patch(url, json={"payment_status": "paid"}, headers=staff)
    assert (await client.patch(url, json={"delivery_fee": 1}, headers=staff)).status_code == 409
