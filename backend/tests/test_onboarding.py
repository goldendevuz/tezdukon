"""O'zi ro'yxatdan o'tish va moderatsiya."""

from itertools import count

import pytest
from aiogram import Bot

from app.bot import platform
from app.core.config import get_settings
from app.core.db import SessionLocal
from app.models import Tenant
from app.services import onboarding

_ids = count(500)


def form(slug="gul-dokon", phone="+998901110000") -> dict:
    return {
        "shop_name": "Gul do'kon",
        "slug": slug,
        "full_name": "Ali Valiyev",
        "phone": phone,
        "password": "parol1234",
    }


@pytest.fixture
def sent(monkeypatch):
    methods: list = []

    async def call(self, method, request_timeout=None):
        methods.append(method)
        return True

    monkeypatch.setattr(Bot, "__call__", call)
    monkeypatch.setattr(get_settings(), "platform_bot_token", "999:platform")
    monkeypatch.setattr(get_settings(), "platform_admin_ids", [42])
    return methods


async def register(client, **kw) -> tuple[dict, dict]:
    r = await client.post("/api/auth/register", json=form(**kw))
    assert r.status_code == 201, r.text
    headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
    return headers, (await client.get("/api/auth/me", headers=headers)).json()["tenant"]


async def press(client, user_id: int, data: str):
    n = next(_ids)
    query = {
        "id": str(n),
        "chat_instance": "1",
        "data": data,
        "from": {"id": user_id, "is_bot": False, "first_name": "A"},
        "message": {"message_id": n, "date": 0, "chat": {"id": user_id, "type": "private"}},
    }
    r = await client.post(
        "/tg/platform/webhook",
        json={"update_id": n, "callback_query": query},
        headers={"X-Telegram-Bot-Api-Secret-Token": platform.webhook_secret()},
    )
    assert r.status_code == 200


async def test_pending_shop_works_but_paid_resources_wait(client, sent, monkeypatch):
    monkeypatch.setattr(get_settings(), "inpay_api_key", "sk_live_x")
    headers, tenant = await register(client)
    assert tenant["moderation"] == "pending" and tenant["web_store_enabled"] is True
    assert tenant["platform_available"] is False
    assert any("moderatsiyada" in getattr(m, "text", "") for m in sent)
    assert (await client.get("/api/shop/gul-dokon/catalog")).status_code == 200
    assert (await client.post("/api/shop/gul-dokon/auth/guest")).status_code == 200
    r = await client.patch("/api/tenant", json={"platform_payments": True}, headers=headers)
    assert r.json()["online_payment"] is False


async def test_validation_and_duplicates(client, owner):
    for slug, code in [("api", 409), ("azizon", 409), ("A b", 422), ("a--b", 422)]:
        r = await client.post("/api/auth/register", json=form(slug=slug))
        assert r.status_code == code, slug
    await register(client)
    r = await client.post("/api/auth/register", json=form(slug="boshqa"))
    assert r.status_code == 409 and r.json()["detail"] == "phone_has_pending"


async def test_hourly_cap(client, monkeypatch):
    monkeypatch.setattr(onboarding, "SIGNUPS_PER_HOUR", 1)
    await register(client)
    r = await client.post("/api/auth/register", json=form("ikkinchi", "+998901110001"))
    assert r.status_code == 429


async def test_only_platform_admin_moderates_reject_resubmit_approve(client, sent):
    headers, tenant = await register(client)
    tid = tenant["id"]
    await press(client, 7, f"mod:approve:{tid}")
    async with SessionLocal() as s:
        assert (await s.get(Tenant, __import__("uuid").UUID(tid))).moderation == "pending"

    await press(client, 42, f"mod:goods:{tid}")
    me = (await client.get("/api/auth/me", headers=headers)).json()["tenant"]
    assert me["moderation"] == "rejected" and "qoidalarimizga" in me["moderation_note"]
    r = await client.get("/api/shop/gul-dokon/catalog")
    assert r.status_code == 403 and r.json()["detail"] == "shop_unavailable"
    # Panel va ma'lumotlar egasida qoladi
    assert (await client.get("/api/orders", headers=headers)).status_code == 200

    r = await client.post("/api/tenant/resubmit", headers=headers)
    assert r.json()["moderation"] == "pending"
    assert (await client.post("/api/tenant/resubmit", headers=headers)).status_code == 409
    await press(client, 42, f"mod:approve:{tid}")
    me = (await client.get("/api/auth/me", headers=headers)).json()["tenant"]
    assert me["moderation"] == "approved" and me["moderation_note"] is None

    await press(client, 42, f"mod:block:{tid}")
    assert (await client.get("/api/orders", headers=headers)).status_code == 401
    assert (await client.get("/api/shop/gul-dokon")).status_code == 404


def test_reject_needs_reason():
    with pytest.raises(onboarding.OnboardingError):
        onboarding.moderate(Tenant(slug="x", name="x"), "reject", " ")
