import json

import pytest

from app.core.config import get_settings
from app.core.db import SessionLocal
from app.models import Product, Role
from app.services import ai
from tests.conftest import login, make_tenant, make_user


async def _product(tenant, name: str, **kw) -> Product:
    async with SessionLocal() as s:
        p = Product(tenant_id=tenant.id, name_ru=name, name_uz=kw.pop("name_uz", name), **kw)
        s.add(p)
        await s.commit()
        return p


@pytest.fixture
def fake_ai(monkeypatch):
    sent: list[str] = []

    async def complete(message: str, model: str) -> str:
        sent.append(message)
        rows = [{"n": r["n"], "name_uz": "Sut", "description_uz": "Yangi sut."} for r in json.loads(message)]
        return "```json\n" + json.dumps(rows) + "\n```"

    monkeypatch.setattr(get_settings(), "ai_base_url", "http://ai.test/v1")
    monkeypatch.setattr(get_settings(), "ai_api_key", "test")
    monkeypatch.setattr(ai, "complete", complete)
    return sent


def test_parse_skips_invalid_and_unknown_rows():
    text = '[{"n":1,"name_uz":"Sut","description_uz":"a"},{"n":9,"name_uz":"x","description_uz":""},{"n":2}]'
    assert list(ai.parse(text, 2)) == [1]
    with pytest.raises(ai.AIError):
        ai.parse("uzr, bajara olmayman", 2)


async def test_suggestions_are_tenant_scoped_and_not_saved(client, owner, fake_ai):
    tenant, staff = owner
    mine = await _product(tenant, "Молоко")
    translated = await _product(tenant, "Кефир", name_uz="Qatiq")
    await _product(tenant, "Сыр", description_uz="Tayyor")
    await _product(await make_tenant("boshqa"), "Чужой товар")

    r = await client.post("/api/ai/products/suggest", headers=staff)
    assert r.status_code == 200, r.text
    got = {row["product_id"]: row for row in r.json()}
    assert set(got) == {str(mine.id), str(translated.id)}
    assert got[str(translated.id)]["name_uz"] == "Qatiq"
    assert "Чужой" not in fake_ai[0]
    async with SessionLocal() as s:
        assert (await s.get(Product, mine.id)).description_uz is None


async def test_suggestions_need_editor_role_and_configuration(client, owner, monkeypatch):
    tenant, staff = owner
    monkeypatch.setattr(get_settings(), "ai_api_key", None)
    assert (await client.get("/api/ai/status", headers=staff)).json()["enabled"] is False
    assert (await client.post("/api/ai/products/suggest", headers=staff)).status_code == 503
    await make_user(tenant, "+998907770099", [Role.CASHIER])
    cashier = await login(client, "+998907770099")
    assert (await client.post("/api/ai/products/suggest", headers=cashier)).status_code == 403


async def test_a_failed_attempt_is_retried_with_the_next_model(monkeypatch):
    tried: list[str] = []

    async def complete(message: str, model: str) -> str:
        tried.append(model)
        if len(tried) == 1:
            raise ai.AIError("unavailable")
        return '[{"n":1,"name_uz":"Sut","description_uz":"a"}]'

    monkeypatch.setattr(get_settings(), "ai_model", "fast, backup")
    monkeypatch.setattr(ai, "complete", complete)
    assert list(await ai.suggest([("Молоко", "")])) == [1]
    assert tried == ["fast", "backup"]


def test_an_answer_with_no_usable_rows_is_a_failure():
    with pytest.raises(ai.AIError):
        ai.parse('[{"n":1}]', 1)


async def test_a_cyrillic_uzbek_name_is_replaced(client, owner, fake_ai):
    tenant, staff = owner
    # Importdan kelgan nom ruschadan faqat bitta probel bilan farq qiladi
    await _product(tenant, "Молоко", name_uz="Моло ко")
    r = await client.post("/api/ai/products/suggest", headers=staff)
    assert r.json()[0]["name_uz"] == "Sut"


def test_an_untranslated_name_is_rejected():
    rows = '[{"n":1,"name_uz":"Молоко","description_uz":"a"},{"n":2,"name_uz":"Sut","description_uz":"a"}]'
    assert list(ai.parse(rows, 2)) == [2]
