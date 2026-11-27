from decimal import Decimal

from sqlalchemy import func, select

from app.core.db import SessionLocal
from app.models import Role, StockMovement
from tests.conftest import login, make_tenant, make_user
from tests.test_flow import _order_body, _product

KEEPER = "+998905550040"
HELPER = "+998905550041"


async def _tasks(client, headers) -> dict[str, dict]:
    r = await client.get("/api/tasks", headers=headers)
    assert r.status_code == 200, r.text
    return {t["key"]: t for t in r.json()}


async def _products(client, staff, n=3, *, priced=True) -> list[dict]:
    return [
        await _product(
            client,
            staff,
            name_uz=f"Mahsulot {i}",
            name_ru=f"Товар {i}",
            price=1000 * (i + 1) if priced else 0,
        )
        for i in range(n)
    ]


async def test_owner_sees_all_with_bilingual_steps_and_auto_progress(client, owner):
    _, staff = owner
    await _products(client, staff, 4, priced=False)
    tasks = await _tasks(client, staff)

    assert {"fill_stock", "fill_prices", "connect_bot", "add_staff", "first_order"} <= set(tasks)
    stock = tasks["fill_stock"]
    assert len(stock["steps"]["uz"]) >= 5 and len(stock["steps"]["ru"]) == len(stock["steps"]["uz"])
    assert stock["progress"] == {"done": 0, "total": 4} and stock["status"] == "open"
    assert tasks["fill_prices"]["progress"] == {"done": 0, "total": 4}
    # Test tenantda bot tokeni bor, lekin username yo'q → hali ulanmagan
    assert tasks["connect_bot"]["status"] == "open"


async def test_auto_completion_is_archived_and_reopens_on_regression(client, owner):
    _, staff = owner
    prods = await _products(client, staff, 2, priced=False)
    for p in prods:
        await client.patch(f"/api/products/{p['id']}", json={"price": 5000}, headers=staff)
    t = (await _tasks(client, staff))["fill_prices"]
    assert t["status"] == "done" and t["completed_at"] and t["progress"] == {"done": 2, "total": 2}

    # Narxsiz yangi mahsulot qo'shildi → vazifa qayta ochiladi
    await _product(client, staff, name_ru="Yangi", price=0)
    t = (await _tasks(client, staff))["fill_prices"]
    assert t["status"] == "open" and t["progress"] == {"done": 2, "total": 3} and t["completed_at"] is None


async def test_manual_complete_dismiss_reopen_never_deletes(client, owner):
    _, staff = owner
    r = await client.post("/api/tasks/delivery_settings/complete", headers=staff)
    assert r.status_code == 200
    done = r.json()
    assert done["status"] == "done" and done["completed_by"] and done["completed_at"]
    assert "delivery_settings" in await _tasks(client, staff)  # arxivda ham ro'yxatda

    r = await client.post("/api/tasks/delivery_settings/dismiss", headers=staff)
    assert r.json()["status"] == "dismissed"
    r = await client.post("/api/tasks/delivery_settings/reopen", headers=staff)
    assert r.json()["status"] == "open" and r.json()["completed_at"] is None
    assert (await client.post("/api/tasks/nope/complete", headers=staff)).status_code == 404


async def test_visibility_by_role_and_assignment(client, owner):
    tenant, staff = owner
    keeper_user = await make_user(tenant, KEEPER, [Role.WAREHOUSE])
    helper_user = await make_user(tenant, HELPER, [Role.COURIER])
    keeper = await login(client, KEEPER)
    helper = await login(client, HELPER)

    seen = await _tasks(client, keeper)
    assert "fill_stock" in seen and "connect_bot" not in seen and "fill_prices" not in seen
    assert "fill_stock" not in await _tasks(client, helper)

    # Administrator yordamchi tayinlaydi → u shu vazifani ko'radi va yopa oladi
    r = await client.put(
        "/api/tasks/fill_stock/assignees",
        json={"user_ids": [str(helper_user.id), str(keeper_user.id)]},
        headers=staff,
    )
    assert r.status_code == 200 and {a["id"] for a in r.json()["assignees"]} == {
        str(helper_user.id),
        str(keeper_user.id),
    }
    mine = (await _tasks(client, helper))["fill_stock"]
    assert mine["assigned_to_me"] is True

    # Ruxsatlar: oddiy xodim tayinlay, qayta ochish yoki rad etish olmaydi
    assert (
        await client.put("/api/tasks/fill_stock/assignees", json={"user_ids": []}, headers=keeper)
    ).status_code == 403
    assert (await client.post("/api/tasks/fill_stock/dismiss", headers=keeper)).status_code == 403
    assert (await client.post("/api/tasks/fill_stock/reopen", headers=keeper)).status_code == 403
    # Ko'rmaydigan vazifani yopa olmaydi
    assert (await client.post("/api/tasks/connect_bot/complete", headers=keeper)).status_code == 403
    assert (await client.post("/api/tasks/fill_stock/complete", headers=helper)).status_code == 200

    # Boshqa tenant xodimi tayinlanmaydi
    other = await make_tenant("boshqa")
    foreign = await make_user(other, "+998907770020", [Role.WAREHOUSE])
    r = await client.put(
        "/api/tasks/fill_stock/assignees", json={"user_ids": [str(foreign.id)]}, headers=staff
    )
    assert r.status_code == 422


async def test_per_user_telegram_task_is_not_shared(client, owner):
    tenant, staff = owner
    await make_user(tenant, KEEPER, [Role.CASHIER])
    cashier = await login(client, KEEPER)
    assert (await _tasks(client, cashier))["link_telegram"]["status"] == "open"
    me = (await client.get("/api/users", headers=staff)).json()
    cashier_id = next(u["id"] for u in me if u["phone"] == KEEPER)
    await client.patch(f"/api/users/{cashier_id}", json={"telegram_id": 12345}, headers=staff)
    assert (await _tasks(client, cashier))["link_telegram"]["status"] == "done"
    assert (await _tasks(client, staff))["link_telegram"]["status"] == "open"
    assert (await client.post("/api/tasks/link_telegram/complete", headers=staff)).status_code == 409


async def test_task_state_is_per_tenant(client, owner):
    _, staff = owner
    await client.post("/api/tasks/delivery_settings/complete", headers=staff)
    other = await make_tenant("boshqa")
    await make_user(other, "+998907770021", [Role.OWNER])
    theirs = await login(client, "+998907770021")
    assert (await _tasks(client, theirs))["delivery_settings"]["status"] == "open"


async def test_first_order_task_completes_after_order(client, owner):
    _, staff = owner
    p = (await _products(client, staff, 1))[0]
    assert (await _tasks(client, staff))["first_order"]["status"] == "open"
    await client.post("/api/orders", json=_order_body(p["id"]), headers=staff)
    assert (await _tasks(client, staff))["first_order"]["status"] == "done"


# ─── Ombor: progress va ommaviy kiritish ──────────────────────


async def test_bulk_count_sets_stock_marks_zero_as_counted_and_drives_progress(client, owner):
    _, staff = owner
    a, b, c = await _products(client, staff, 3)

    r = await client.post(
        "/api/stock/bulk",
        json={
            "mode": "count",
            "items": [{"product_id": a["id"], "qty": "12.5"}, {"product_id": b["id"], "qty": "0"}],
        },
        headers=staff,
    )
    assert r.status_code == 200, r.text
    assert r.json() == {"saved": 1, "unchanged": 1}  # 0 → harakat yozilmaydi, lekin «sanalgan»

    rows = {
        x["product_id"]: Decimal(x["qty"]) for x in (await client.get("/api/stock", headers=staff)).json()
    }
    assert rows[a["id"]] == Decimal("12.5") and rows[b["id"]] == 0
    flags = {x["product_id"]: x["counted"] for x in (await client.get("/api/stock", headers=staff)).json()}
    assert flags == {a["id"]: True, b["id"]: True, c["id"]: False}
    prog = (await client.get("/api/stock/progress", headers=staff)).json()
    assert prog["total"] == 3 and prog["counted"] == 2
    assert (await _tasks(client, staff))["fill_stock"]["progress"] == {"done": 2, "total": 3}

    # Qayta sanash faqat farqni yozadi
    await client.post(
        "/api/stock/bulk",
        json={"mode": "count", "items": [{"product_id": a["id"], "qty": "10"}]},
        headers=staff,
    )
    async with SessionLocal() as s:
        deltas = list(
            await s.scalars(
                select(StockMovement.qty)
                .where(StockMovement.product_id == a["id"])
                .order_by(StockMovement.id)
            )
        )
    assert deltas == [Decimal("12.5"), Decimal("-2.5")]

    await client.post(
        "/api/stock/bulk",
        json={"mode": "count", "items": [{"product_id": c["id"], "qty": "3"}]},
        headers=staff,
    )
    t = (await _tasks(client, staff))["fill_stock"]
    assert t["status"] == "done" and t["progress"] == {"done": 3, "total": 3}


async def test_bulk_receipt_adds_with_cost_and_expiry(client, owner):
    _, staff = owner
    (a,) = await _products(client, staff, 1)
    body = {
        "mode": "receipt",
        "items": [{"product_id": a["id"], "qty": "5", "unit_cost": 800, "expires_on": "2027-01-31"}],
    }
    assert (await client.post("/api/stock/bulk", json=body, headers=staff)).status_code == 200
    assert (await client.post("/api/stock/bulk", json=body, headers=staff)).status_code == 200
    rows = (await client.get("/api/stock", headers=staff)).json()
    assert Decimal(rows[0]["qty"]) == 10 and rows[0]["cost_price"] == 800
    bad = {"mode": "receipt", "items": [{"product_id": a["id"], "qty": "0"}]}
    assert (await client.post("/api/stock/bulk", json=bad, headers=staff)).status_code == 422


async def test_bulk_is_atomic_and_validated(client, owner):
    tenant, staff = owner
    a, b = (await _products(client, staff, 2))[:2]
    other = await make_tenant("boshqa")
    await make_user(other, "+998907770022", [Role.OWNER])
    foreign = await login(client, "+998907770022")
    fp = await _product(client, foreign, name_ru="Чужой")

    # Boshqa tenant mahsuloti → hammasi rad, birinchi qator ham saqlanmaydi
    r = await client.post(
        "/api/stock/bulk",
        json={
            "mode": "count",
            "items": [{"product_id": a["id"], "qty": "9"}, {"product_id": fp["id"], "qty": "1"}],
        },
        headers=staff,
    )
    assert r.status_code == 404
    async with SessionLocal() as s:
        assert await s.scalar(select(func.count(StockMovement.id))) == 0

    dup = {
        "mode": "count",
        "items": [{"product_id": a["id"], "qty": "1"}, {"product_id": a["id"], "qty": "2"}],
    }
    assert (await client.post("/api/stock/bulk", json=dup, headers=staff)).status_code == 422
    assert (
        await client.post("/api/stock/bulk", json={"mode": "count", "items": []}, headers=staff)
    ).status_code == 422
    neg = {"mode": "count", "items": [{"product_id": b["id"], "qty": "-1"}]}
    assert (await client.post("/api/stock/bulk", json=neg, headers=staff)).status_code == 422

    await make_user(tenant, KEEPER, [Role.COURIER])
    courier = await login(client, KEEPER)
    ok = {"mode": "count", "items": [{"product_id": a["id"], "qty": "1"}]}
    assert (await client.post("/api/stock/bulk", json=ok, headers=courier)).status_code == 403


async def test_shop_hides_products_without_image(client, owner):
    _, staff = owner
    a, b = await _products(client, staff, 2)
    r = await client.patch(
        f"/api/products/{a['id']}", json={"image_url": "/media/products/1/x.webp"}, headers=staff
    )
    assert r.status_code == 200
    shown = {p["id"] for p in (await client.get("/api/shop/azizon/catalog")).json()["products"]}
    assert a["id"] in shown and b["id"] not in shown
