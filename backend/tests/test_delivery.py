from app.models import Tenant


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
