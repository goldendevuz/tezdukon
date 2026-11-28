"""Offline navbat: takror yuborish, amal vaqti, ziddiyatlar va tenant izolyatsiyasi."""

from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import func, select

from app.core.db import SessionLocal
from app.core.ids import uuid7
from app.models import Attendance, Order, Product, Role, StockLevel, StockMovement
from tests.conftest import login, make_tenant, make_user


def queued(headers: dict, *, ago: timedelta = timedelta(), key=None, skew: timedelta = timedelta()) -> dict:
    """Navbatdan yuborilgan so'rov sarlavhalari; `skew` — qurilma soatining xatosi."""
    sent = datetime.now(UTC) + skew
    return {
        **headers,
        "Idempotency-Key": str(key or uuid7()),
        "X-Occurred-At": (sent - ago).isoformat(),
        "X-Sent-At": sent.isoformat(),
    }


async def make_product(tenant, price=10_000) -> Product:
    async with SessionLocal() as s:
        p = Product(tenant_id=tenant.id, name_uz="Pishloq", name_ru="Сыр", price=price)
        s.add(p)
        await s.commit()
        return p


async def level(product) -> Decimal:
    async with SessionLocal() as s:
        return await s.scalar(select(StockLevel.qty).where(StockLevel.product_id == product.id)) or 0


async def count(model) -> int:
    async with SessionLocal() as s:
        return await s.scalar(select(func.count()).select_from(model))


def order_body(product, qty="2", **kw) -> dict:
    return {
        "items": [{"product_id": str(product.id), "qty": qty}],
        "contact_name": "Ali",
        "contact_phone": "+998901234567",
        "address": "Qo'qon",
        **kw,
    }


async def test_resending_an_order_creates_it_once(client, owner):
    tenant, staff = owner
    p = await make_product(tenant)
    headers = queued(staff, ago=timedelta(hours=3))
    first = await client.post("/api/orders", json=order_body(p), headers=headers)
    second = await client.post("/api/orders", json=order_body(p), headers=headers)
    assert first.status_code == 201, first.text
    assert second.status_code == 201, second.text
    assert first.json()["id"] == second.json()["id"]
    assert await count(Order) == 1


async def test_order_keeps_the_time_it_was_taken_despite_a_wrong_device_clock(client, owner):
    tenant, staff = owner
    p = await make_product(tenant)
    headers = queued(staff, ago=timedelta(hours=5), skew=timedelta(days=-400))
    r = await client.post("/api/orders", json=order_body(p), headers=headers)
    assert r.status_code == 201, r.text
    taken = datetime.fromisoformat(r.json()["created_at"])
    assert abs(datetime.now(UTC) - taken - timedelta(hours=5)) < timedelta(minutes=1)


async def test_too_old_operation_is_refused(client, owner):
    tenant, staff = owner
    p = await make_product(tenant)
    r = await client.post("/api/orders", json=order_body(p), headers=queued(staff, ago=timedelta(days=15)))
    assert r.status_code == 422
    assert r.json()["detail"] == "operation_too_old"
    assert await count(Order) == 0


async def test_changed_price_is_reported_and_the_key_stays_usable(client, owner):
    tenant, staff = owner
    p = await make_product(tenant, price=12_000)
    headers = queued(staff, ago=timedelta(hours=1))
    r = await client.post("/api/orders", json=order_body(p, expected_total=20_000), headers=headers)
    assert r.status_code == 409
    assert r.json()["detail"] == {"code": "price_changed", "detail": "24000"}
    assert await count(Order) == 0
    # Operator yangi narxni tasdiqlaydi — shu kalit bilan qayta yuboriladi
    r = await client.post("/api/orders", json=order_body(p, expected_total=24_000), headers=headers)
    assert r.status_code == 201, r.text


async def test_key_cannot_be_reused_for_another_operation(client, owner):
    tenant, staff = owner
    p = await make_product(tenant)
    key = uuid7()
    await client.post("/api/orders", json=order_body(p), headers=queued(staff, key=key))
    r = await client.post("/api/attendance/check-in", headers=queued(staff, key=key))
    assert r.status_code == 409
    assert r.json()["detail"] == "idempotency_key_reused"


async def test_same_key_in_another_tenant_is_independent(client, owner):
    tenant, staff = owner
    p = await make_product(tenant)
    other = await make_tenant("other", bot_token=None)
    await make_user(other, "+998907770001", [Role.OWNER])
    other_staff = await login(client, "+998907770001")
    other_product = await make_product(other)
    key = uuid7()
    mine = await client.post("/api/orders", json=order_body(p), headers=queued(staff, key=key))
    theirs = await client.post(
        "/api/orders", json=order_body(other_product), headers=queued(other_staff, key=key)
    )
    assert theirs.status_code == 201, theirs.text
    assert theirs.json()["id"] != mine.json()["id"]
    url = f"/api/orders/{mine.json()['id']}/status"
    r = await client.post(url, json={"status": "confirmed"}, headers=queued(other_staff))
    assert r.status_code == 404


async def test_resent_stock_receipt_is_added_once(client, owner):
    tenant, staff = owner
    p = await make_product(tenant)
    body = {"mode": "receipt", "items": [{"product_id": str(p.id), "qty": "10"}]}
    headers = queued(staff, ago=timedelta(hours=1))
    first = await client.post("/api/stock/bulk", json=body, headers=headers)
    second = await client.post("/api/stock/bulk", json=body, headers=headers)
    assert first.json() == second.json() == {"saved": 1, "unchanged": 0}
    assert await level(p) == 10
    single = queued(staff)
    body = {"product_id": str(p.id), "kind": "writeoff", "qty": "3"}
    a = await client.post("/api/stock/movements", json=body, headers=single)
    b = await client.post("/api/stock/movements", json=body, headers=single)
    assert a.status_code == b.status_code == 201, a.text
    assert a.json()["id"] == b.json()["id"]
    assert await level(p) == 7


async def test_offline_count_keeps_sales_made_after_it(client, owner):
    tenant, staff = owner
    p = await make_product(tenant)
    receipt = {"mode": "receipt", "items": [{"product_id": str(p.id), "qty": "20"}]}
    await client.post("/api/stock/bulk", json=receipt, headers=queued(staff, ago=timedelta(hours=3)))
    # Sanashdan keyin 4 dona chiqib ketdi, keyin sanash natijasi serverga yetib keldi
    await client.post(
        "/api/stock/movements",
        json={"product_id": str(p.id), "kind": "writeoff", "qty": "4"},
        headers=staff,
    )
    body = {"mode": "count", "items": [{"product_id": str(p.id), "qty": "18"}]}
    r = await client.post("/api/stock/bulk", json=body, headers=queued(staff, ago=timedelta(hours=1)))
    assert r.status_code == 200, r.text
    assert await level(p) == 14
    single = {"product_id": str(p.id), "kind": "adjustment", "qty": "18"}
    await client.post("/api/stock/movements", json=single, headers=staff)
    assert await level(p) == 18


async def test_queued_status_changes_apply_once_and_deduct_stock_once(client, owner):
    tenant, staff = owner
    p = await make_product(tenant)
    order = (await client.post("/api/orders", json=order_body(p), headers=staff)).json()
    url = f"/api/orders/{order['id']}/status"
    for _ in range(2):  # ikki qurilma bir xil holatni navbatdan yuboradi
        r = await client.post(url, json={"status": "confirmed"}, headers=queued(staff))
        assert r.status_code == 200, r.text
    assert await level(p) == -2
    assert await count(StockMovement) == 1
    # Navbatsiz takror avvalgidek rad etiladi
    r = await client.post(url, json={"status": "confirmed"}, headers=staff)
    assert r.status_code == 422
    await client.post(url, json={"status": "cancelled"}, headers=staff)
    late = await client.post(url, json={"status": "delivered"}, headers=queued(staff))
    assert late.status_code == 422
    assert late.json()["detail"]["code"] == "bad_transition"


async def test_offline_attendance_uses_the_real_time_and_is_marked(client, owner):
    _, staff = owner
    came = queued(staff, ago=timedelta(minutes=40))
    first = await client.post("/api/attendance/check-in", headers=came)
    again = await client.post("/api/attendance/check-in", headers=came)
    assert first.status_code == again.status_code == 200, first.text
    assert first.json() == again.json()
    left = await client.post("/api/attendance/check-out", headers=queued(staff, ago=timedelta(minutes=10)))
    assert left.status_code == 200, left.text
    async with SessionLocal() as s:
        rec = await s.scalar(select(Attendance))
    assert rec.note == "Offline qayd etilgan"
    assert abs((rec.check_out - rec.check_in) - timedelta(minutes=30)) < timedelta(minutes=1)


async def test_courier_who_took_an_order_can_resend_it(client, owner):
    tenant, _ = owner
    p = await make_product(tenant)
    await make_user(tenant, "+998907770002", [Role.COURIER])
    headers = queued(await login(client, "+998907770002"))
    first = await client.post("/api/orders", json=order_body(p), headers=headers)
    second = await client.post("/api/orders", json=order_body(p), headers=headers)
    assert first.status_code == second.status_code == 201, second.text
    assert first.json()["id"] == second.json()["id"]
