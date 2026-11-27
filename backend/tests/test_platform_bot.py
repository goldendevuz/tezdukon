from itertools import count

import pytest
from aiogram import Bot
from sqlalchemy import select

from app.bot import platform
from app.bot.platform_texts import TEXTS
from app.core.config import get_settings
from app.core.db import SessionLocal
from app.models import ShopApplication
from tests.conftest import init_data

OWNER_PHONE = "+998901112233"
_ids = count(1)


async def test_platform_webhook_rejects_wrong_secret(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "platform_bot_token", "1:test")
    r = await client.post("/tg/platform/webhook", json={"update_id": 1})
    assert r.status_code == 403
    r = await client.post(
        "/tg/platform/webhook", json={"update_id": 1}, headers={"X-Telegram-Bot-Api-Secret-Token": "x"}
    )
    assert r.status_code == 403


async def test_platform_webhook_accepts_own_secret(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "platform_bot_token", "1:test")
    r = await client.post(
        "/tg/platform/webhook",
        json={"update_id": 1},
        headers={"X-Telegram-Bot-Api-Secret-Token": platform.webhook_secret()},
    )
    assert r.status_code == 200


def test_platform_bot_speaks_about_tezdukon_not_a_shop():
    assert platform.locale("ru-RU") == "ru"
    assert platform.locale("de") == "en"
    for lang, texts in TEXTS.items():
        assert "Tezdukon" in texts["welcome"]
        assert texts.keys() == TEXTS["uz"].keys()
        for row in platform.guest_keyboard(lang).inline_keyboard:
            for button in row:
                assert "t=azizon" not in str(button)


PLATFORM_TOKEN = "999:platform"


@pytest.fixture
def sent(monkeypatch):
    """Bot Telegram'ga chiqmaydi: yuborilgan metodlar ro'yxatga yig'iladi."""
    methods: list = []

    async def call(self, method, request_timeout=None):
        methods.append(method)
        return True

    monkeypatch.setattr(Bot, "__call__", call)
    monkeypatch.setattr(get_settings(), "platform_bot_token", PLATFORM_TOKEN)
    monkeypatch.setattr(get_settings(), "platform_admin_ids", [42])
    return methods


async def _say(client, user_id: int, **message) -> None:
    update = {
        "update_id": next(_ids),
        "message": {
            "message_id": next(_ids),
            "date": 0,
            "chat": {"id": user_id, "type": "private"},
            "from": {"id": user_id, "is_bot": False, "first_name": "Ali", "language_code": "uz"},
            **message,
        },
    }
    await _send(client, update)


async def _press(client, user_id: int, data: str) -> None:
    sender = {"id": user_id, "is_bot": False, "first_name": "Ali", "language_code": "uz"}
    message = {"message_id": 1, "date": 0, "chat": {"id": user_id, "type": "private"}}
    query = {"id": "1", "from": sender, "chat_instance": "1", "data": data, "message": message}
    await _send(client, {"update_id": next(_ids), "callback_query": query})


async def _send(client, update: dict) -> None:
    headers = {"X-Telegram-Bot-Api-Secret-Token": platform.webhook_secret()}
    r = await client.post("/tg/platform/webhook", json=update, headers=headers)
    assert r.status_code == 200, r.text


def _contact(phone: str, user_id: int) -> dict:
    return {"phone_number": phone, "first_name": "Ali", "user_id": user_id}


async def _telegram_login(client, user_id: int):
    data = init_data({"id": user_id, "first_name": "Ali"}, token=PLATFORM_TOKEN)
    return await client.post("/api/auth/telegram", json={"init_data": data})


async def test_owner_links_by_own_contact_and_signs_in_without_password(client, owner, sent):
    assert (await _telegram_login(client, 100)).status_code == 401
    await _say(client, 100, contact=_contact(OWNER_PHONE, 100))
    assert any("Azizon" in getattr(m, "text", "") and "tushum" in m.text for m in sent)
    r = await _telegram_login(client, 100)
    assert r.status_code == 200, r.text
    headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert (await client.get("/api/auth/me", headers=headers)).json()["user"]["phone"] == OWNER_PHONE
    await _press(client, 100, "logout")
    assert (await _telegram_login(client, 100)).status_code == 401


async def test_someone_elses_contact_does_not_link(client, owner, sent):
    await _say(client, 200, contact=_contact(OWNER_PHONE, 100))
    await _say(client, 200, contact={"phone_number": OWNER_PHONE, "first_name": "x"})
    assert (await _telegram_login(client, 200)).status_code == 401


async def test_shop_bot_signature_cannot_open_the_panel(client, owner, sent):
    await _say(client, 100, contact=_contact(OWNER_PHONE, 100))
    data = init_data({"id": 100, "first_name": "Ali"})
    r = await client.post("/api/auth/telegram", json={"init_data": data})
    assert r.status_code == 401


async def test_application_is_saved_and_admins_are_told(client, sent):
    await _press(client, 300, "apply")
    await _say(client, 300, text="Baraka <market>")
    await _press(client, 300, "kind:grocery")
    await _say(client, 300, text="Qo'qon")
    await _say(client, 300, text="90 123 45 67")
    async with SessionLocal() as s:
        saved = await s.scalar(select(ShopApplication))
    assert (saved.business_name, saved.business_type, saved.phone) == (
        "Baraka <market>",
        "grocery",
        "+998901234567",
    )
    note = next(m for m in sent if getattr(m, "chat_id", None) == 42)
    assert "Baraka &lt;market&gt;" in note.text
