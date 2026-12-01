"""Bosh sahifa: tushum faqat to'langan buyurtmalar; to'lanmaganlari kutilayotgan summada."""

from tests.conftest import init_data
from tests.test_flow import _product


async def _customer(client) -> dict[str, str]:
    data = init_data({"id": 902, "first_name": "Ali", "language_code": "uz"})
    r = await client.post("/api/shop/azizon/auth", json={"init_data": data})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


async def test_unpaid_order_goes_to_expected_not_revenue(client, owner):
    _, staff = owner
    p = await _product(client, staff, price=12000)
    await client.patch(
        f"/api/products/{p['id']}", json={"image_url": "/media/products/1/t.webp"}, headers=staff
    )
    await client.post(
        "/api/stock/movements",
        json={"product_id": p["id"], "kind": "receipt", "qty": "10", "unit_cost": 9000},
        headers=staff,
    )
    cust = await _customer(client)
    body = {
        "items": [{"product_id": p["id"], "qty": "2"}],
        "contact_name": "Ali",
        "contact_phone": "+998901234567",
        "address": "Qo'qon, Turkiston ko'chasi 5",
        "payment_method": "card_transfer",
    }
    r = await client.post("/api/shop/azizon/orders", json=body, headers=cust)
    assert r.status_code == 201, r.text
    total = int(float(r.json()["total"]))

    dash = (await client.get("/api/dashboard", headers=staff)).json()
    assert dash["revenue_today"] == 0
    assert dash["expected_today"] == total
    assert dash["orders_today"] == 1
