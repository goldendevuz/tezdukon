"""Platforma administratori paneli: ruxsat, moderatsiya, obuna, foydalanuvchilar, xabar."""

from uuid import uuid4

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.core.db import SessionLocal
from app.models import Moderation, Role, Tenant, User
from app.services import broadcast
from tests.conftest import login, make_tenant, make_user

ADMIN_TG = 77001


@pytest.fixture
def admin_ids(monkeypatch):
    monkeypatch.setattr(get_settings(), "platform_admin_ids", [ADMIN_TG])


@pytest.fixture
async def admin(client, admin_ids):
    """Platforma administratori: o'z do'koni bor, Telegram ID bog'langan."""
    tenant = await make_tenant("platform")
    user = await make_user(tenant, "+998900000001", [Role.OWNER])
    async with SessionLocal() as s:
        db_user = await s.get(User, user.id)
        db_user.platform_telegram_id = ADMIN_TG
        await s.commit()
    return await login(client, "90 000 00 01")


@pytest.fixture
async def shops():
    """Uch do'kon: ariza, tasdiqlangan, bloklangan. Har birida egasi bor."""
    pending = await make_tenant("pending-shop", moderation=Moderation.PENDING, self_registered=True)
    approved = await make_tenant("approved-shop", moderation=Moderation.APPROVED)
    blocked = await make_tenant("blocked-shop", moderation=Moderation.REJECTED, is_active=False)
    for i, t in enumerate((pending, approved, blocked)):
        await make_user(t, f"+99890111000{i}", [Role.OWNER])
    return pending, approved, blocked


async def test_non_admin_is_forbidden(client, owner):
    _, headers = owner
    r = await client.get("/api/admin/stats", headers=headers)
    assert r.status_code == 403
    assert r.json()["detail"] == "not_platform_admin"
    me = await client.get("/api/admin/me", headers=headers)
    assert me.json() == {"is_platform_admin": False}


async def test_anonymous_is_unauthorized(client):
    assert (await client.get("/api/admin/stats")).status_code == 401


async def test_admin_sees_all_tenants_and_filters(client, admin, shops, admin_ids):
    me = await client.get("/api/admin/me", headers=admin)
    assert me.json() == {"is_platform_admin": True}

    stats = (await client.get("/api/admin/stats", headers=admin)).json()
    assert stats["tenants"]["pending"] == 1
    assert stats["tenants"]["approved"] == 2  # platform + approved-shop
    assert stats["tenants"]["blocked"] == 1
    assert stats["users"] == 4

    everyone = (await client.get("/api/admin/tenants", headers=admin)).json()
    assert {t["slug"] for t in everyone} >= {"pending-shop", "approved-shop", "blocked-shop"}
    pending = (await client.get("/api/admin/tenants?status=pending", headers=admin)).json()
    assert [t["slug"] for t in pending] == ["pending-shop"]
    assert pending[0]["owner"]["phone"] == "+998901110000"
    blocked = (await client.get("/api/admin/tenants?status=blocked", headers=admin)).json()
    assert [t["slug"] for t in blocked] == ["blocked-shop"]


async def test_search_by_name_and_owner_phone(client, admin, shops):
    by_name = (await client.get("/api/admin/tenants?q=approved", headers=admin)).json()
    assert [t["slug"] for t in by_name] == ["approved-shop"]
    by_phone = (await client.get("/api/admin/tenants?q=901110002", headers=admin)).json()
    assert [t["slug"] for t in by_phone] == ["blocked-shop"]


async def test_approve_pending_shop(client, admin, shops):
    pending, *_ = shops
    r = await client.post(
        f"/api/admin/tenants/{pending.id}/moderate", json={"action": "approve"}, headers=admin
    )
    assert r.status_code == 200, r.text
    assert r.json()["moderation"] == Moderation.APPROVED
    async with SessionLocal() as s:
        assert (await s.get(Tenant, pending.id)).moderation == Moderation.APPROVED


async def test_reject_requires_reason(client, admin, shops):
    pending, *_ = shops
    r = await client.post(
        f"/api/admin/tenants/{pending.id}/moderate", json={"action": "reject"}, headers=admin
    )
    assert r.status_code == 422
    assert r.json()["detail"] == "reason_required"
    ok = await client.post(
        f"/api/admin/tenants/{pending.id}/moderate",
        json={"action": "reject", "note": "Ma'lumot yetarli emas"},
        headers=admin,
    )
    assert ok.json()["moderation"] == Moderation.REJECTED
    assert ok.json()["moderation_note"] == "Ma'lumot yetarli emas"


async def test_block_and_unblock(client, admin, shops):
    _, approved, _ = shops
    r = await client.post(
        f"/api/admin/tenants/{approved.id}/moderate",
        json={"action": "block", "note": "Qoidabuzarlik"},
        headers=admin,
    )
    assert r.json()["is_active"] is False
    r = await client.post(
        f"/api/admin/tenants/{approved.id}/moderate", json={"action": "approve"}, headers=admin
    )
    assert r.json()["is_active"] is True
    assert r.json()["moderation"] == Moderation.APPROVED


async def test_moderate_unknown_tenant(client, admin):
    r = await client.post(f"/api/admin/tenants/{uuid4()}/moderate", json={"action": "approve"}, headers=admin)
    assert r.status_code == 404


async def test_extend_subscription(client, admin, shops):
    _, approved, _ = shops
    r = await client.post(f"/api/admin/tenants/{approved.id}/extend", json={"days": 30}, headers=admin)
    assert r.status_code == 200, r.text
    assert r.json()["paid_until"] is not None
    bad = await client.post(f"/api/admin/tenants/{approved.id}/extend", json={"days": 0}, headers=admin)
    assert bad.status_code == 422


async def test_users_search_and_block(client, admin, shops):
    listing = (await client.get("/api/admin/users?q=901110001", headers=admin)).json()
    assert len(listing) == 1 and listing[0]["tenant_name"] == "Approved-Shop"
    target = listing[0]["id"]
    r = await client.post(f"/api/admin/users/{target}/active", json={"is_active": False}, headers=admin)
    assert r.json()["is_active"] is False
    # Blokdan chiqarish
    r = await client.post(f"/api/admin/users/{target}/active", json={"is_active": True}, headers=admin)
    assert r.json()["is_active"] is True


async def test_admin_cannot_block_self(client, admin):
    me = (await client.get("/api/auth/me", headers=admin)).json()
    r = await client.post(
        f"/api/admin/users/{me['user']['id']}/active", json={"is_active": False}, headers=admin
    )
    assert r.status_code == 422
    assert r.json()["detail"] == "cannot_block_self"


async def test_broadcast_counts_active_owner_chats(client, admin, shops, monkeypatch):
    sent: list = []

    async def fake_send(chats, text):
        sent.append((chats, text))
        return len(chats)

    monkeypatch.setattr(broadcast, "send", fake_send)
    async with SessionLocal() as s:
        # Faqat egasi (owner) va faol do'kon xabar oladi
        approved_owner = await s.scalar(select(User).where(User.phone == "+998901110001"))
        approved_owner.platform_telegram_id = 5001
        await s.commit()
    # Administratorning o'zi ham faol do'kon egasi, shuning uchun u ham oladi
    dry = await client.post("/api/admin/broadcast", json={"text": "Salom", "dry_run": True}, headers=admin)
    assert dry.json() == {"recipients": 2, "sent": False}
    assert sent == []
    real = await client.post("/api/admin/broadcast", json={"text": "Salom"}, headers=admin)
    assert real.json() == {"recipients": 2, "sent": True}
    assert sent == [([5001, ADMIN_TG], "Salom")]


async def test_tenant_api_is_not_exposed_to_admin_routes_for_others(client, owner):
    """Oddiy eganing do'koni boshqa do'konlarni admin orqali ko'ra olmaydi."""
    _, headers = owner
    assert (await client.get("/api/admin/tenants", headers=headers)).status_code == 403
    assert (await client.get("/api/admin/users", headers=headers)).status_code == 403
