from datetime import date, timedelta
from uuid import uuid4

from app.models import Role
from app.services import hr
from tests.conftest import login, make_tenant, make_user
from tests.test_flow import _order_body, _product

PHONE_CASHIER = "+998905550030"
PHONE_COURIER = "+998905550031"


async def _month_and_days(client, staff, n=13) -> tuple[str, list[date]]:
    me = (await client.get("/api/auth/me", headers=staff)).json()
    assert me["tenant"]["work_days_per_month"] == 26
    today = hr.today_of(type("T", (), {"timezone": me["tenant"]["timezone"]})())
    first = today.replace(day=1)
    return first.strftime("%Y-%m"), [first + timedelta(days=i) for i in range(n)]


async def test_check_in_and_out_flow(client, owner):
    tenant, staff = owner
    await make_user(tenant, PHONE_COURIER, [Role.COURIER])
    me = await login(client, PHONE_COURIER)

    assert (await client.get("/api/attendance/today", headers=me)).json()["check_in"] is None
    assert (await client.post("/api/attendance/check-out", headers=me)).status_code == 409
    r = await client.post("/api/attendance/check-in", headers=me)
    assert r.status_code == 200 and r.json()["check_in"]
    assert (await client.post("/api/attendance/check-in", headers=me)).status_code == 409
    r = await client.post("/api/attendance/check-out", headers=me)
    assert r.status_code == 200 and r.json()["check_out"]
    assert (await client.post("/api/attendance/check-out", headers=me)).status_code == 409


async def test_attendance_visibility_and_manual_edit(client, owner):
    tenant, staff = owner
    courier = await make_user(tenant, PHONE_COURIER, [Role.COURIER])
    await make_user(tenant, PHONE_CASHIER, [Role.CASHIER])
    c = await login(client, PHONE_COURIER)
    cash = await login(client, PHONE_CASHIER)
    month, days = await _month_and_days(client, staff, 2)

    body = {
        "user_id": str(courier.id),
        "work_date": days[0].isoformat(),
        "check_in": "09:00",
        "check_out": "18:30",
    }
    assert (await client.put("/api/attendance", json=body, headers=c)).status_code == 403
    r = await client.put("/api/attendance", json=body, headers=staff)
    assert r.status_code == 200, r.text
    rec = r.json()
    # Tenant vaqti (UTC+5) bo'yicha 09:00 → 04:00 UTC
    assert rec["check_in"].startswith(f"{days[0].isoformat()}T04:00")
    bad = body | {"check_in": "18:00", "check_out": "09:00"}
    assert (await client.put("/api/attendance", json=bad, headers=staff)).status_code == 422

    mine = (await client.get(f"/api/attendance?month={month}", headers=c)).json()
    assert [a["user_id"] for a in mine] == [str(courier.id)]
    # Boshqa xodim yozuvini oddiy xodim ko'ra olmaydi
    assert (
        await client.get(f"/api/attendance?month={month}&user_id={uuid4()}", headers=cash)
    ).status_code == 403
    assert len((await client.get(f"/api/attendance?month={month}", headers=staff)).json()) == 1
    assert (await client.get("/api/attendance?month=2026-13", headers=staff)).status_code == 422

    assert (await client.delete(f"/api/attendance/{rec['id']}", headers=c)).status_code == 403
    assert (await client.delete(f"/api/attendance/{rec['id']}", headers=staff)).status_code == 204


async def test_payroll_computation(client, owner):
    tenant, staff = owner
    courier = await make_user(tenant, PHONE_COURIER, [Role.COURIER])
    c = await login(client, PHONE_COURIER)
    month, days = await _month_and_days(client, staff, 13)

    r = await client.patch(
        f"/api/users/{courier.id}",
        json={"base_salary": 2_600_000, "per_delivery_bonus": 5000, "revenue_percent": "1.0"},
        headers=staff,
    )
    assert r.status_code == 200, r.text
    for d in days:
        r = await client.put(
            "/api/attendance",
            json={
                "user_id": str(courier.id),
                "work_date": d.isoformat(),
                "check_in": "09:00",
                "check_out": "17:00",
            },
            headers=staff,
        )
        assert r.status_code == 200

    # Ikkita yetkazilgan buyurtma: har biri 2 × 15 000 = 30 000
    p = await _product(client, staff, price=15000)
    await client.post(
        "/api/stock/movements",
        json={"product_id": p["id"], "kind": "receipt", "qty": "10"},
        headers=staff,
    )
    for _ in range(2):
        order = (
            await client.post(
                "/api/orders", json=_order_body(p["id"]) | {"payment_method": "cash"}, headers=staff
            )
        ).json()
        await client.post(f"/api/orders/{order['id']}/status", json={"status": "confirmed"}, headers=staff)
        await client.patch(f"/api/orders/{order['id']}", json={"courier_id": str(courier.id)}, headers=staff)
        r = await client.post(f"/api/orders/{order['id']}/status", json={"status": "delivered"}, headers=c)
        assert r.status_code == 200, r.text

    for kind, amount in (("bonus", 50_000), ("penalty", 20_000), ("advance", 100_000)):
        r = await client.post(
            "/api/payroll/entries",
            json={"user_id": str(courier.id), "month": month, "kind": kind, "amount": amount},
            headers=staff,
        )
        assert r.status_code == 201, r.text

    data = (await client.get(f"/api/payroll?month={month}", headers=staff)).json()
    row = next(x for x in data["rows"] if x["user_id"] == str(courier.id))
    assert row["days_worked"] == 13 and row["hours_worked"] == 104.0
    assert row["base_earned"] == 1_300_000  # 2 600 000 × 13 / 26
    assert row["deliveries"] == 2 and row["delivered_revenue"] == 60_000
    assert row["kpi"] == 10_600  # 2 × 5 000 + 1% × 60 000
    assert row["total_earned"] == 1_340_600 and row["due"] == 1_240_600
    assert data["total_due"] == sum(x["due"] for x in data["rows"])

    # Oy oxirida to'liq to'lov: qarz nolga tushadi
    await client.post(
        "/api/payroll/entries",
        json={"user_id": str(courier.id), "month": month, "kind": "payout", "amount": 1_240_600},
        headers=staff,
    )
    row = next(
        x
        for x in (await client.get(f"/api/payroll?month={month}", headers=staff)).json()["rows"]
        if x["user_id"] == str(courier.id)
    )
    assert row["due"] == 0

    # Xodim faqat o'zini ko'radi; umumiy ro'yxat va tuzatishlar yopiq
    assert (await client.get(f"/api/payroll?month={month}", headers=c)).status_code == 403
    assert (
        await client.post(
            "/api/payroll/entries",
            json={"user_id": str(courier.id), "month": month, "kind": "bonus", "amount": 1},
            headers=c,
        )
    ).status_code == 403
    mine = (await client.get(f"/api/payroll/me?month={month}", headers=c)).json()
    assert mine["user_id"] == str(courier.id) and mine["total_earned"] == 1_340_600


async def test_payroll_entries_tenant_isolation(client, owner):
    _, staff = owner
    other = await make_tenant("boshqa")
    foreign_user = await make_user(other, "+998907770009", [Role.COURIER])
    month, _ = await _month_and_days(client, staff, 1)
    r = await client.post(
        "/api/payroll/entries",
        json={"user_id": str(foreign_user.id), "month": month, "kind": "bonus", "amount": 1000},
        headers=staff,
    )
    assert r.status_code == 404
    r = await client.patch(f"/api/users/{foreign_user.id}", json={"base_salary": 5}, headers=staff)
    assert r.status_code == 404


async def test_expenses_and_daily_report(client, owner):
    tenant, staff = owner
    courier = await make_user(tenant, PHONE_COURIER, [Role.COURIER])
    await make_user(tenant, PHONE_CASHIER, [Role.CASHIER])
    c = await login(client, PHONE_COURIER)
    cash = await login(client, PHONE_CASHIER)

    p = await _product(client, staff, price=15000)
    order = (
        await client.post(
            "/api/orders", json=_order_body(p["id"]) | {"payment_method": "cash"}, headers=staff
        )
    ).json()
    await client.post(f"/api/orders/{order['id']}/status", json={"status": "confirmed"}, headers=staff)
    await client.patch(f"/api/orders/{order['id']}", json={"courier_id": str(courier.id)}, headers=staff)
    await client.post(f"/api/orders/{order['id']}/status", json={"status": "delivered"}, headers=c)
    await client.patch(f"/api/orders/{order['id']}", json={"payment_status": "paid"}, headers=c)
    await client.post("/api/attendance/check-in", headers=c)

    r = await client.post(
        "/api/expenses", json={"category": "fuel", "amount": 12_000, "note": "Benzin"}, headers=cash
    )
    assert r.status_code == 201, r.text
    exp_id = r.json()["id"]
    assert (await client.post("/api/expenses", json={"amount": 1}, headers=c)).status_code == 403
    assert (await client.post("/api/expenses", json={"amount": 0}, headers=cash)).status_code == 422

    rep = (await client.get("/api/reports/daily", headers=cash)).json()
    assert rep["orders_created"] == 1 and rep["delivered"] == 1
    assert rep["revenue_delivered"] == 30_000 and rep["cash_collected"] == 30_000
    assert rep["expenses_total"] == 12_000 and rep["net_cash"] == 18_000
    assert rep["couriers"][0]["delivered"] == 1 and rep["couriers"][0]["cash"] == 30_000
    assert rep["present"] == 1 and rep["staff_total"] == 3
    assert (await client.get("/api/reports/daily", headers=c)).status_code == 403

    assert (await client.delete(f"/api/expenses/{exp_id}", headers=cash)).status_code == 204
    rep = (await client.get("/api/reports/daily", headers=cash)).json()
    assert rep["expenses_total"] == 0 and rep["net_cash"] == 30_000
