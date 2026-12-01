"""Egasi naqd to'lovni o'chirib qo'yishi: sozlama, huquq va buyurtma tekshiruvi."""

from app.models import Role
from tests.conftest import init_data, login, make_user


async def _customer(client, tg_id=801) -> dict[str, str]:
    data = init_data({"id": tg_id, "first_name": "Ali", "language_code": "uz"})
    r = await client.post("/api/shop/azizon/auth", json={"init_data": data})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _body(product_id: str, method: str) -> dict:
    return {
        "items": [{"product_id": product_id, "qty": "1"}],
        "contact_name": "Ali",
        "contact_phone": "+998901234567",
        "address": "Qo'qon, Turkiston ko'chasi 5",
        "payment_method": method,
    }


async def test_owner_toggles_cash_and_shop_sees_it(client, owner):
    _, headers = owner
    r = await client.patch("/api/tenant", json={"cash_disabled": True}, headers=headers)
    assert r.status_code == 200, r.text
    assert r.json()["cash_disabled"] is True
    shop = (await client.get("/api/shop/azizon")).json()
    assert shop["cash_disabled"] is True
    await client.patch("/api/tenant", json={"cash_disabled": False}, headers=headers)
    assert (await client.get("/api/shop/azizon")).json()["cash_disabled"] is False


async def test_admin_cannot_change_cash_setting(client, owner):
    tenant, _ = owner
    await make_user(tenant, "+998901112299", [Role.ADMIN])
    admin = await login(client, "90 111 22 99")
    r = await client.patch("/api/tenant", json={"cash_disabled": True}, headers=admin)
    assert r.status_code == 403
    assert r.json()["detail"] == "only_owner_can_change_payments"


async def test_cash_order_rejected_when_disabled(client, owner):
    _, staff = owner
    r = await client.post(
        "/api/products", json={"name_uz": "Sut", "name_ru": "Молоко", "price": 12000}, headers=staff
    )
    product_id = r.json()["id"]
    await client.patch("/api/tenant", json={"cash_disabled": True}, headers=staff)
    cust = await _customer(client)
    r = await client.post("/api/shop/azizon/orders", json=_body(product_id, "cash"), headers=cust)
    assert r.status_code == 422
    assert r.json()["detail"]["code"] == "cash_unavailable"
    # Karta bilan buyurtma bu tekshiruvga tushmaydi (qoldiq xatosi bo'lishi mumkin, lekin naqd xatosi emas)
    r = await client.post("/api/shop/azizon/orders", json=_body(product_id, "card_transfer"), headers=cust)
    detail = r.json().get("detail")
    assert not (isinstance(detail, dict) and detail.get("code") == "cash_unavailable")


async def test_address_request_defaults_on_and_admin_can_turn_it_off(client, owner):
    tenant, staff = owner
    shop = (await client.get("/api/shop/azizon")).json()
    assert shop["ask_address"] is True
    await make_user(tenant, "+998901112288", [Role.ADMIN])
    admin = await login(client, "90 111 22 88")
    r = await client.patch("/api/tenant", json={"ask_address": False}, headers=admin)
    assert r.status_code == 200, r.text
    assert (await client.get("/api/shop/azizon")).json()["ask_address"] is False
