from types import SimpleNamespace

import pytest
from aiogram.exceptions import TelegramUnauthorizedError

from app.bot import runtime
from app.core.config import get_settings
from app.models import Role
from tests.conftest import login, make_tenant, make_user

NEW_TOKEN = "111111111:AAAA-brand-new-token-1234"
BAD_TOKEN = "000000000:AAAA-this-token-is-invalid"
SHARED_TOKEN = "222222222:AAAA-already-used-token12"


class _FakeBot:
    def __init__(self, token: str, username: str):
        self.token = token
        self.username = username
        self.webhook_deleted = False
        self.webhook_set_url = None
        self.menu_button_set = False

    async def get_me(self):
        if self.token == BAD_TOKEN:
            raise TelegramUnauthorizedError(method=None, message="Unauthorized")
        return SimpleNamespace(username=self.username)

    async def delete_webhook(self):
        self.webhook_deleted = True

    async def set_webhook(self, url, **kw):
        self.webhook_set_url = url

    async def set_chat_menu_button(self, **kw):
        self.menu_button_set = True


@pytest.fixture(autouse=True)
def _fake_telegram_bots(monkeypatch):
    bots: dict[str, _FakeBot] = {}

    def fake_get_bot(token: str) -> _FakeBot:
        if token not in bots:
            bots[token] = _FakeBot(token, username=f"bot_{len(bots)}")
        return bots[token]

    monkeypatch.setattr(runtime, "get_bot", fake_get_bot)
    return bots


async def test_set_bot_connects_new_token(client, owner):
    _, headers = owner
    r = await client.post("/api/tenant/bot", json={"token": NEW_TOKEN}, headers=headers)
    assert r.status_code == 200, r.text
    assert r.json()["bot_username"] == "bot_0"


async def test_set_bot_replaces_old_webhook(client, owner, _fake_telegram_bots):
    tenant, headers = owner
    r = await client.post("/api/tenant/bot", json={"token": NEW_TOKEN}, headers=headers)
    assert r.status_code == 200, r.text
    old_bot = _fake_telegram_bots[tenant.bot_token]
    assert old_bot.webhook_deleted
    new_bot = _fake_telegram_bots[NEW_TOKEN]
    assert new_bot.webhook_set_url == f"{get_settings().public_url.rstrip('/')}/tg/{tenant.slug}"
    assert new_bot.menu_button_set


async def test_set_bot_rejects_invalid_token(client, owner):
    _, headers = owner
    r = await client.post("/api/tenant/bot", json={"token": BAD_TOKEN}, headers=headers)
    assert r.status_code == 422


async def test_set_bot_rejects_token_used_by_other_tenant(client, owner):
    _, headers = owner
    other = await make_tenant("other", bot_token=SHARED_TOKEN)
    r = await client.post("/api/tenant/bot", json={"token": SHARED_TOKEN}, headers=headers)
    assert r.status_code == 409
    assert other.bot_token == SHARED_TOKEN


async def test_set_bot_requires_admin_role(client, owner):
    tenant, _ = owner
    await make_user(tenant, "+998905550001", [Role.OPERATOR])
    headers = await login(client, "+998905550001")
    r = await client.post("/api/tenant/bot", json={"token": NEW_TOKEN}, headers=headers)
    assert r.status_code == 403
