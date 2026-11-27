from decimal import Decimal
from pathlib import Path
from uuid import uuid4

from sqlalchemy import func, select

from app.core.db import SessionLocal
from app.core.security import make_link_code, read_link_code
from app.models import Product, Role
from app.services.catalog_import import import_csv
from tests.conftest import init_data, login, make_tenant, make_user

CSV = Path(__file__).parent.parent / "data" / "catalog_azizon_quqon.csv"


async def _product(client, headers, **kw) -> dict:
    body = {"name_uz": "Sut 1 l", "name_ru": "Молоко 1 л", "price": 12000} | kw
    r = await client.post("/api/products", json=body, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()


async def _customer(client, tg_id=777) -> dict[str, str]:
    data = init_data({"id": tg_id, "first_name": "Ali", "language_code": "ru"})
    r = await client.post("/api/shop/azizon/auth", json={"init_data": data})
    assert r.status_code == 200, r.text
    assert r.json()["customer"]["locale"] == "ru"
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _order_body(product_id: int, qty="2") -> dict:
    return {
        "items": [{"product_id": product_id, "qty": qty}],
        "contact_name": "Ali",
        "contact_phone": "+998901234567",
        "address": "Qo'qon, Turkiston ko'chasi 5",
        "payment_method": "card_transfer",
    }


async def test_login_and_me(client, owner):
    _, headers = owner
    r = await client.get("/api/auth/me", headers=headers)
    assert r.status_code == 200
    assert r.json()["user"]["roles"] == ["owner"]
    bad = await client.post("/api/auth/login", json={"phone": "+998901112233", "password": "x"})
    assert bad.status_code == 401


async def test_roles_restrict_editing(client, owner):
    tenant, _ = owner
    await make_user(tenant, "+998905550000", [Role.COURIER])
    courier = await login(client, "+998905550000")
    r = await client.post("/api/products", json={"name_uz": "a", "name_ru": "a"}, headers=courier)
    assert r.status_code == 403


async def test_full_order_flow(client, owner):
    _, staff = owner
    p = await _product(client, staff)
    hidden = await _product(client, staff, name_ru="Без цены", price=0)
    # Do'konda faqat rasmi bor mahsulot ko'rinadi
    await client.patch(
        f"/api/products/{p['id']}", json={"image_url": "/media/products/1/test.webp"}, headers=staff
    )

    r = await client.post(
        "/api/stock/movements",
        json={"product_id": p["id"], "kind": "receipt", "qty": "10", "unit_cost": 9000},
        headers=staff,
    )
    assert r.status_code == 201, r.text

    cust = await _customer(client)
    cat = (await client.get("/api/shop/azizon/catalog")).json()
    ids = {x["id"] for x in cat["products"]}
    assert p["id"] in ids and hidden["id"] not in ids

    r = await client.post("/api/shop/azizon/orders", json=_order_body(p["id"]), headers=cust)
    assert r.status_code == 201, r.text
    order = r.json()
    assert order["number"] == 1 and order["total"] == 24000 and order["status"] == "new"

    mine = (await client.get("/api/shop/azizon/orders", headers=cust)).json()
    assert [o["id"] for o in mine] == [order["id"]]

    r = await client.post(f"/api/orders/{order['id']}/status", json={"status": "confirmed"}, headers=staff)
    assert r.status_code == 200, r.text
    stock = {
        row["product_id"]: Decimal(row["qty"])
        for row in (await client.get("/api/stock", headers=staff)).json()
    }
    assert stock[p["id"]] == Decimal("8")

    r = await client.post(f"/api/orders/{order['id']}/status", json={"status": "cancelled"}, headers=staff)
    assert r.status_code == 200
    stock = {
        row["product_id"]: Decimal(row["qty"])
        for row in (await client.get("/api/stock", headers=staff)).json()
    }
    assert stock[p["id"]] == Decimal("10")

    r = await client.post(f"/api/orders/{order['id']}/status", json={"status": "confirmed"}, headers=staff)
    assert r.status_code == 422

    dash = (await client.get("/api/dashboard", headers=staff)).json()
    assert dash["products_without_price"] == 1


async def test_insufficient_stock_when_negative_disallowed(client, owner):
    _, staff = owner
    await client.patch("/api/tenant", json={"allow_negative_stock": False}, headers=staff)
    p = await _product(client, staff)
    cust = await _customer(client)
    order = (await client.post("/api/shop/azizon/orders", json=_order_body(p["id"]), headers=cust)).json()
    r = await client.post(f"/api/orders/{order['id']}/status", json={"status": "confirmed"}, headers=staff)
    assert r.status_code == 409
    assert r.json()["detail"]["code"] == "insufficient_stock"


async def test_inventory_adjustment_sets_counted_qty(client, owner):
    _, staff = owner
    p = await _product(client, staff)
    for kind, qty in (("receipt", "5"), ("adjustment", "3.5"), ("writeoff", "0.5")):
        r = await client.post(
            "/api/stock/movements",
            json={"product_id": p["id"], "kind": kind, "qty": qty},
            headers=staff,
        )
        assert r.status_code == 201, r.text
    rows = (await client.get("/api/stock", headers=staff)).json()
    assert Decimal(rows[0]["qty"]) == Decimal("3")
    moves = (await client.get(f"/api/stock/movements?product_id={p['id']}", headers=staff)).json()
    assert [Decimal(m["qty"]) for m in moves] == [Decimal("-0.5"), Decimal("-1.5"), Decimal("5")]


async def test_tenant_isolation(client, owner):
    _, staff_a = owner
    p = await _product(client, staff_a)
    other = await make_tenant("boshqa")
    await make_user(other, "+998907770000", [Role.OWNER])
    staff_b = await login(client, "+998907770000")

    assert (await client.get("/api/products", headers=staff_b)).json()["total"] == 0
    r = await client.patch(f"/api/products/{p['id']}", json={"price": 1}, headers=staff_b)
    assert r.status_code == 404

    cust_a = await _customer(client)
    r = await client.get("/api/shop/boshqa/orders", headers=cust_a)
    assert r.status_code == 401


async def test_bad_init_data_rejected(client, owner):
    data = init_data({"id": 1}, token="999:other")
    r = await client.post("/api/shop/azizon/auth", json={"init_data": data})
    assert r.status_code == 401
    old = init_data({"id": 1}, auth_date=1)
    assert (await client.post("/api/shop/azizon/auth", json={"init_data": old})).status_code == 401


async def test_webhook_requires_secret(client, owner):
    r = await client.post("/tg/azizon", json={"update_id": 1})
    assert r.status_code == 403


async def test_link_code_roundtrip():
    user_id = uuid4()
    code = make_link_code(user_id)
    assert len(f"staff_{code}") <= 64  # Telegram start parametri chegarasi
    assert len("staff_" + code) <= 64
    assert read_link_code(code) == user_id
    assert read_link_code(code[:-1] + ("A" if code[-1] != "A" else "B")) is None


async def test_catalog_import_idempotent():
    tenant = await make_tenant()
    async with SessionLocal() as s:
        t = await s.get(type(tenant), tenant.id)
        first = await import_csv(s, t, CSV)
        await s.commit()
        second = await import_csv(s, t, CSV)
        await s.commit()
        count = await s.scalar(select(func.count(Product.id)))
    assert first.created == 297 and second.updated == 297 and count == 297
    assert first.categories["sausage"] >= 30


async def test_owner_can_change_staff_phone(client, owner):
    tenant, staff = owner
    await make_user(tenant, "+998905550001", [Role.COURIER])
    users = (await client.get("/api/users", headers=staff)).json()
    courier = next(u for u in users if u["phone"] == "+998905550001")
    r = await client.patch(f"/api/users/{courier['id']}", json={"phone": "90 555 00 02"}, headers=staff)
    assert r.status_code == 200 and r.json()["phone"] == "+998905550002"
    await login(client, "+998905550002")
    r = await client.patch(f"/api/users/{courier['id']}", json={"phone": "+998901112233"}, headers=staff)
    assert r.status_code == 409


async def test_operator_enters_phone_order(client, owner):
    tenant, staff = owner
    p = await _product(client, staff, price=15000, unit="kg")
    await make_user(tenant, "+998905550010", [Role.OPERATOR])
    operator = await login(client, "+998905550010")
    body = _order_body(p["id"], qty="1.5") | {"payment_method": "cash"}
    r = await client.post("/api/orders", json=body, headers=operator)
    assert r.status_code == 201, r.text
    order = r.json()
    assert order["channel"] == "panel" and order["total"] == 22500 and order["number"] == 1

    await make_user(tenant, "+998905550011", [Role.WAREHOUSE])
    keeper = await login(client, "+998905550011")
    assert (await client.post("/api/orders", json=body, headers=keeper)).status_code == 403


async def test_courier_sees_and_handles_only_own_orders(client, owner):
    tenant, staff = owner
    p = await _product(client, staff)
    cust = await _customer(client)
    mine = (await client.post("/api/shop/azizon/orders", json=_order_body(p["id"]), headers=cust)).json()
    other = (await client.post("/api/shop/azizon/orders", json=_order_body(p["id"]), headers=cust)).json()
    courier_user = await make_user(tenant, "+998905550020", [Role.COURIER])
    courier = await login(client, "+998905550020")

    for o in (mine, other):
        await client.post(f"/api/orders/{o['id']}/status", json={"status": "confirmed"}, headers=staff)
    await client.patch(f"/api/orders/{mine['id']}", json={"courier_id": str(courier_user.id)}, headers=staff)

    listed = (await client.get("/api/orders", headers=courier)).json()["items"]
    assert [o["id"] for o in listed] == [mine["id"]]
    assert (await client.get(f"/api/orders/{other['id']}", headers=courier)).status_code == 404
    owner_mine = (await client.get("/api/orders?mine=true", headers=staff)).json()["total"]
    assert owner_mine == 0

    # Kuryer tasdiqlash/bekor qila olmaydi, kuryer almashtira olmaydi
    r = await client.post(f"/api/orders/{mine['id']}/status", json={"status": "cancelled"}, headers=courier)
    assert r.status_code == 403
    r = await client.patch(f"/api/orders/{mine['id']}", json={"courier_id": None}, headers=courier)
    assert r.status_code == 403

    for st in ("delivering", "delivered"):
        r = await client.post(f"/api/orders/{mine['id']}/status", json={"status": st}, headers=courier)
        assert r.status_code == 200, r.text
    r = await client.patch(f"/api/orders/{mine['id']}", json={"payment_status": "paid"}, headers=courier)
    assert r.status_code == 200 and r.json()["payment_status"] == "paid"
