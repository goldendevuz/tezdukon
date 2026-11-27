from app.bot import platform
from app.core.config import get_settings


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
    for lang, texts in platform.TEXTS.items():
        assert "Tezdukon" in texts["welcome"]
        for row in platform.keyboard(lang).inline_keyboard:
            for button in row:
                assert "t=azizon" not in str(button)
