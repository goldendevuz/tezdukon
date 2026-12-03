from datetime import UTC, datetime, time, timedelta

import pytest

from app.models import Role
from tests.conftest import login, make_tenant, make_user
from tests.test_flow import _customer


@pytest.fixture
async def owner(client):
    """Bu fayldagi testlar sartaroshxona turidagi tenantda ishlaydi."""
    tenant = await make_tenant(business_type="barbershop")
    await make_user(tenant, "+998901112233", [Role.OWNER])
    return tenant, await login(client, "90 111 22 33")


PHONE_BARBER = "+998905550040"
PHONE_BARBER2 = "+998905550041"


def _future_day(days=7):
    return (datetime.now(UTC) + timedelta(days=days)).date()


async def _setup(client, owner):
    """Xizmat (30 daqiqa) va ikki sartarosh; ikkalasi ertangi kunga 09:00–12:00 ishlaydi."""
    tenant, staff = owner
    b1 = await make_user(tenant, PHONE_BARBER, [Role.BARBER])
    b2 = await make_user(tenant, PHONE_BARBER2, [Role.BARBER])
    day = _future_day()
    r = await client.post(
        "/api/booking/services",
        json={"name": "Soch olish", "duration_min": 30, "price": 50000},
        headers=staff,
    )
    assert r.status_code == 201, r.text
    for b in (b1, b2):
        r = await client.put(
            f"/api/booking/staff/{b.id}/hours",
            json=[{"weekday": day.weekday(), "start_time": "09:00", "end_time": "12:00"}],
            headers=staff,
        )
        assert r.status_code == 200, r.text
    return (
        tenant,
        staff,
        b1,
        b2,
        r.json(),
        day,
        (await client.get("/api/booking/services", headers=staff)).json()[0],
    )


async def _slots(client, b, service, day):
    r = await client.get(
        "/api/shop/azizon/booking/slots",
        params={"staff_id": str(b.id), "service_id": service["id"], "day": day.isoformat()},
    )
    assert r.status_code == 200, r.text
    return r.json()["slots"]


async def test_slots_follow_hours_and_duration(client, owner):
    _, _, b1, _, _, day, service = await _setup(client, owner)
    slots = await _slots(client, b1, service, day)
    # 09:00–12:00, 30 daqiqalik xizmat, 15 daqiqa qadam: 09:00 … 11:30 = 11 ta
    assert len(slots) == 11
    other_day = day + timedelta(days=1)  # jadvalda yo'q kun
    assert await _slots(client, b1, service, other_day) == []


async def test_booking_blocks_overlap_but_not_other_barber(client, owner):
    _, _, b1, b2, _, day, service = await _setup(client, owner)
    cust = await _customer(client)
    slots = await _slots(client, b1, service, day)
    first = slots[0]
    body = {"staff_id": str(b1.id), "service_id": service["id"], "starts_at": first}
    r = await client.post("/api/shop/azizon/booking/appointments", json=body, headers=cust)
    assert r.status_code == 201, r.text
    assert r.json()["price"] == 50000 and r.json()["status"] == "booked"

    # xuddi shu vaqt va ustma-ust tushadigan vaqt band
    again = await client.post("/api/shop/azizon/booking/appointments", json=body, headers=cust)
    assert again.status_code == 409 and again.json()["detail"] == "slot_unavailable"
    left = await _slots(client, b1, service, day)
    assert first not in left and slots[1] not in left and slots[2] in left

    # boshqa sartarosh o'sha vaqtda bo'sh
    body2 = {**body, "staff_id": str(b2.id)}
    assert (
        await client.post("/api/shop/azizon/booking/appointments", json=body2, headers=cust)
    ).status_code == 201


async def test_cannot_book_outside_hours_or_in_past(client, owner):
    _, _, b1, _, _, day, service = await _slots_ctx(client, owner)
    cust = await _customer(client)
    start = datetime.combine(day, time(8, 0), tzinfo=UTC).isoformat()
    body = {"staff_id": str(b1.id), "service_id": service["id"], "starts_at": start}
    assert (
        await client.post("/api/shop/azizon/booking/appointments", json=body, headers=cust)
    ).status_code == 409
    naive = {**body, "starts_at": "2030-01-01T10:00:00"}
    assert (
        await client.post("/api/shop/azizon/booking/appointments", json=naive, headers=cust)
    ).status_code == 422


async def _slots_ctx(client, owner):
    return await _setup(client, owner)


async def test_customer_cancel_rules(client, owner):
    _, _, b1, _, _, day, service = await _setup(client, owner)
    cust = await _customer(client)
    other = await _customer(client, tg_id=888)
    first = (await _slots(client, b1, service, day))[0]
    body = {"staff_id": str(b1.id), "service_id": service["id"], "starts_at": first}
    appt = (await client.post("/api/shop/azizon/booking/appointments", json=body, headers=cust)).json()

    assert (
        await client.post(f"/api/shop/azizon/booking/appointments/{appt['id']}/cancel", headers=other)
    ).status_code == 404
    r = await client.post(f"/api/shop/azizon/booking/appointments/{appt['id']}/cancel", headers=cust)
    assert r.status_code == 200 and r.json()["status"] == "cancelled"
    # bekor qilingan vaqt yana bo'sh
    assert first in await _slots(client, b1, service, day)
    assert (
        await client.post(f"/api/shop/azizon/booking/appointments/{appt['id']}/cancel", headers=cust)
    ).status_code == 409


async def test_staff_flow_and_visibility(client, owner):
    tenant, staff, b1, b2, _, day, service = await _setup(client, owner)
    cust = await _customer(client)
    slots = await _slots(client, b1, service, day)
    body = {"staff_id": str(b1.id), "service_id": service["id"], "starts_at": slots[0]}
    appt = (await client.post("/api/shop/azizon/booking/appointments", json=body, headers=cust)).json()

    local_day = datetime.fromisoformat(appt["starts_at"]).astimezone().date()
    mine = await login(client, PHONE_BARBER)
    theirs = await login(client, PHONE_BARBER2)
    day_param = {"day": datetime.fromisoformat(slots[0]).astimezone(UTC).date().isoformat()}
    r = await client.get("/api/booking/appointments", params=day_param, headers=mine)
    assert r.status_code == 200 and [a["id"] for a in r.json()] == [appt["id"]], (r.text, local_day)
    assert (await client.get("/api/booking/appointments", params=day_param, headers=theirs)).json() == []
    assert len((await client.get("/api/booking/appointments", params=day_param, headers=staff)).json()) == 1

    url = f"/api/booking/appointments/{appt['id']}/status"
    assert (await client.post(url, json={"status": "done"}, headers=mine)).status_code == 409
    assert (await client.post(url, json={"status": "in_service"}, headers=theirs)).status_code == 403
    assert (await client.post(url, json={"status": "in_service"}, headers=mine)).status_code == 200
    done = await client.post(url, json={"status": "done", "payment_method": "cash"}, headers=mine)
    assert done.json()["status"] == "done"
    assert (await client.post(url, json={"status": "nonsense"}, headers=mine)).status_code == 422


async def test_tenant_isolation(client, owner):
    _, _, b1, _, _, day, service = await _setup(client, owner)
    other = await make_tenant("melek", business_type="barbershop")
    await make_user(other, "+998905550099", [Role.OWNER])
    other_staff = await login(client, "+998905550099")

    assert (await client.get("/api/booking/services", headers=other_staff)).json() == []
    assert (await client.get("/api/shop/melek/booking/barbers")).json() == []
    # boshqa do'kon orqali bizning xodim yoki xizmatni ko'rib bo'lmaydi
    r = await client.get(
        "/api/shop/melek/booking/slots",
        params={"staff_id": str(b1.id), "service_id": service["id"], "day": day.isoformat()},
    )
    assert r.status_code == 404


async def test_reminder_sent_once_and_only_in_window(client, owner, monkeypatch):
    from app.services import booking_reminders as br

    sent: list[tuple[int, str]] = []

    async def fake_send(_bot, chat_id, text):
        sent.append((chat_id, text))

    monkeypatch.setattr(br, "_send", fake_send)
    _, _, b1, _, _, day, service = await _setup(client, owner)
    cust = await _customer(client, tg_id=4242)
    first = (await _slots(client, b1, service, day))[0]
    body = {"staff_id": str(b1.id), "service_id": service["id"], "starts_at": first}
    assert (
        await client.post("/api/shop/azizon/booking/appointments", json=body, headers=cust)
    ).status_code == 201
    start = datetime.fromisoformat(first)

    # navbatgacha 5 soat bor: hali eslatilmaydi
    assert await br.remind_due(now=start - timedelta(hours=5)) == 0
    # 1,5 soat qoldi: bir marta yuboriladi, ikkinchi chaqiruvda takrorlanmaydi
    assert await br.remind_due(now=start - timedelta(minutes=90)) == 1
    assert await br.remind_due(now=start - timedelta(minutes=80)) == 0
    assert len(sent) == 1 and sent[0][0] == 4242
    assert "Soch olish" in sent[0][1] or "Стрижка" in sent[0][1] or "Soch" in sent[0][1]


async def test_reminder_skips_cancelled_and_late_bookings(client, owner, monkeypatch):
    from app.services import booking_reminders as br

    async def fake_send(*_a):
        raise AssertionError("yuborilmasligi kerak edi")

    monkeypatch.setattr(br, "_send", fake_send)
    _, _, b1, _, _, day, service = await _setup(client, owner)
    cust = await _customer(client)
    first = (await _slots(client, b1, service, day))[0]
    body = {"staff_id": str(b1.id), "service_id": service["id"], "starts_at": first}
    appt = (await client.post("/api/shop/azizon/booking/appointments", json=body, headers=cust)).json()
    await client.post(f"/api/shop/azizon/booking/appointments/{appt['id']}/cancel", headers=cust)
    assert await br.remind_due(now=datetime.fromisoformat(first) - timedelta(minutes=90)) == 0


async def _booked(client, owner):
    tenant, staff, b1, b2, _, day, service = await _setup(client, owner)
    cust = await _customer(client)
    slots = await _slots(client, b1, service, day)
    out = []
    for s in slots[:3:2]:  # ikki alohida navbat
        body = {"staff_id": str(b1.id), "service_id": service["id"], "starts_at": s}
        out.append(
            (await client.post("/api/shop/azizon/booking/appointments", json=body, headers=cust)).json()
        )
    return staff, b1, out, {"day": datetime.fromisoformat(slots[0]).date().isoformat()}


async def test_done_requires_payment_method(client, owner):
    staff, b1, appts, _ = await _booked(client, owner)
    mine = await login(client, PHONE_BARBER)
    url = f"/api/booking/appointments/{appts[0]['id']}/status"
    await client.post(url, json={"status": "in_service"}, headers=mine)
    r = await client.post(url, json={"status": "done"}, headers=mine)
    assert r.status_code == 422 and r.json()["detail"] == "payment_required"
    r = await client.post(url, json={"status": "done", "payment_method": "bitcoin"}, headers=mine)
    assert r.status_code == 422
    r = await client.post(url, json={"status": "done", "payment_method": "cash"}, headers=mine)
    assert r.status_code == 200 and r.json()["payment_method"] == "cash"


async def test_cashbox_counts_only_paid(client, owner):
    staff, b1, appts, day = await _booked(client, owner)
    mine = await login(client, PHONE_BARBER)
    first, second = appts
    url = lambda a: f"/api/booking/appointments/{a['id']}/status"  # noqa: E731
    await client.post(url(first), json={"status": "in_service"}, headers=mine)
    await client.post(url(first), json={"status": "done", "payment_method": "card_transfer"}, headers=mine)

    box = (await client.get("/api/booking/cashbox", params=day, headers=staff)).json()
    # birinchisi to'langan (50 000), ikkinchisi hali kutilmoqda
    assert box["collected_total"] == 50000 and box["by_method"] == {"card_transfer": 50000}
    assert box["done_count"] == 1 and box["expected_total"] == 50000
    assert box["by_barber"][0]["staff_name"] == b1.full_name and box["by_barber"][0]["total"] == 50000

    other = await login(client, PHONE_BARBER2)  # boshqa sartarosh o'zining nolini ko'radi
    nobox = (await client.get("/api/booking/cashbox", params=day, headers=other)).json()
    assert nobox["collected_total"] == 0 and nobox["by_barber"] == []

    await client.post(url(second), json={"status": "no_show"}, headers=mine)
    box = (await client.get("/api/booking/cashbox", params=day, headers=staff)).json()
    assert box["expected_total"] == 0 and box["no_show_count"] == 1


async def test_shop_type_has_no_booking(client):
    """Do'kon turidagi biznesda navbat bo'limi yo'q: ham mijoz, ham xodim tomonida."""
    tenant = await make_tenant("dukon")
    await make_user(tenant, "+998905550077", [Role.OWNER])
    staff = await login(client, "+998905550077")
    r = await client.get("/api/booking/services", headers=staff)
    assert r.status_code == 404 and r.json()["detail"] == "not_available"
    assert (await client.get("/api/shop/dukon/booking/services")).status_code == 404
    assert (await client.get("/api/shop/dukon")).json()["business_type"] == "shop"


async def test_register_chooses_business_type(client):
    body = {
        "shop_name": "Usta Aziz",
        "slug": "usta-aziz",
        "full_name": "Aziz",
        "phone": "+998905550088",
        "password": "secret123",
        "business_type": "barbershop",
    }
    r = await client.post("/api/auth/register", json=body)
    assert r.status_code == 201, r.text
    me = (
        await client.get("/api/auth/me", headers={"Authorization": f"Bearer {r.json()['access_token']}"})
    ).json()
    assert me["tenant"]["business_type"] == "barbershop"
    body2 = {**body, "slug": "oddiy-dukon", "phone": "+998905550089"}
    del body2["business_type"]
    r = await client.post("/api/auth/register", json=body2)
    me = (
        await client.get("/api/auth/me", headers={"Authorization": f"Bearer {r.json()['access_token']}"})
    ).json()
    assert me["tenant"]["business_type"] == "shop"


async def test_barber_sets_price_and_sends_invoice(client, owner, monkeypatch):
    from app.services import booking_reminders as br

    sent: list[tuple[int, str]] = []

    async def fake_send(_bot, chat_id, text):
        sent.append((chat_id, text))

    monkeypatch.setattr(br, "_send", fake_send)
    _, _, b1, b2, _, day, service = await _setup(client, owner)
    cust = await _customer(client, tg_id=5151)
    first = (await _slots(client, b1, service, day))[0]
    body = {"staff_id": str(b1.id), "service_id": service["id"], "starts_at": first}
    appt = (await client.post("/api/shop/azizon/booking/appointments", json=body, headers=cust)).json()
    mine, theirs = await login(client, PHONE_BARBER), await login(client, PHONE_BARBER2)
    url = f"/api/booking/appointments/{appt['id']}/invoice"

    assert (await client.post(url, json={"price": 70000}, headers=theirs)).status_code == 403
    assert (await client.post(url, json={"price": -5}, headers=mine)).status_code == 422
    r = await client.post(url, json={"price": 70000}, headers=mine)
    assert r.status_code == 200 and r.json()["price"] == 70000
    assert len(sent) == 1 and sent[0][0] == 5151 and "70 000" in sent[0][1]

    # kassa sartarosh belgilagan narxni oladi
    s = f"/api/booking/appointments/{appt['id']}/status"
    await client.post(s, json={"status": "in_service"}, headers=mine)
    await client.post(s, json={"status": "done", "payment_method": "cash"}, headers=mine)
    box = (await client.get("/api/booking/cashbox", params={"day": first[:10]}, headers=mine)).json()
    assert box["collected_total"] == 70000
    # yopilgan navbatda narx o'zgarmaydi
    assert (await client.post(url, json={"price": 1}, headers=mine)).status_code == 409
