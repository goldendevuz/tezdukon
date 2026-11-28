import asyncio
import json
from decimal import Decimal
from itertools import count

import pytest
from aiogram import Bot
from sqlalchemy import select

from app.bot import handlers, runtime
from app.core.config import get_settings
from app.core.db import SessionLocal
from app.models import AIConversation, AIUsage, MovementKind, Product, Tenant
from app.services import ai, ai_seller, inventory
from tests.conftest import make_tenant

_ids = count(1)
SECRET = "webhook-secret"


async def _product(tenant, name_uz: str, name_ru: str, price: int, **kw) -> Product:
    async with SessionLocal() as s:
        p = Product(
            tenant_id=tenant.id,
            name_uz=name_uz,
            name_ru=name_ru,
            price=price,
            **{"image_url": "/media/p.webp"} | kw,
        )
        s.add(p)
        await s.commit()
        return p


async def _stock(tenant, product, qty: str) -> None:
    async with SessionLocal() as s:
        wh = await inventory.default_warehouse(s, tenant.id)
        await inventory.apply_movement(
            s,
            tenant,
            warehouse_id=wh.id,
            product_id=product.id,
            kind=MovementKind.ADJUSTMENT,
            qty=Decimal(qty),
        )
        await s.commit()


async def _search(tenant, query: str) -> list[str]:
    result = await ai_seller.Toolbox(tenant).run("search_products", json.dumps({"query": query}))
    return [p["name_uz"] for p in result["products"]]


def _call(name: str, **arguments) -> dict:
    function = {"name": name, "arguments": json.dumps(arguments)}
    return {
        "role": "assistant",
        "content": None,
        "tool_calls": [{"id": "c1", "type": "function", "function": function}],
    }


def _say_text(content: str) -> dict:
    return {"role": "assistant", "content": content}


@pytest.fixture
def model(monkeypatch):
    """Soxta model: `answers` ro'yxatidagi javoblarni navbat bilan qaytaradi va so'rovlarni yozib boradi."""

    class Model:
        answers: list = []
        requests: list[tuple[str, list[dict]]] = []

    fake = Model()
    fake.answers, fake.requests = [], []

    async def chat(messages, tools, name):
        fake.requests.append((name, json.loads(json.dumps(messages))))
        answer = fake.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer, 10

    monkeypatch.setattr(get_settings(), "ai_base_url", "http://ai.test/v1")
    monkeypatch.setattr(get_settings(), "ai_api_key", "test")
    monkeypatch.setattr(ai, "chat", chat)
    return fake


async def _shop(slug="azizon", **kw) -> Tenant:
    return await make_tenant(slug, **{"ai_seller_enabled": True, "webhook_secret": SECRET} | kw)


# ─── Tool'lar ─────────────────────────────────────────────────


async def test_tools_never_see_another_tenants_catalog():
    mine, other = await _shop(), await _shop("boshqa", bot_token="2:other")
    await _product(mine, "Qatiq", "Катык", 12000)
    theirs = await _product(other, "Qatiq boshqa", "Катык чужой", 99000)

    toolbox = ai_seller.Toolbox(mine)
    found = await toolbox.run("search_products", '{"query": "qatiq"}')
    assert [p["name_uz"] for p in found["products"]] == ["Qatiq"]
    arguments = json.dumps({"product_id": str(theirs.id)})
    assert await toolbox.run("get_product", arguments) == {"error": "not_found"}
    assert await toolbox.run("check_stock", arguments) == {"available": False}
    assert 99000 not in toolbox.prices


async def test_search_understands_both_languages_scripts_and_typos():
    tenant = await _shop()
    await _product(tenant, "Kefir 1 l", "Кефир 1 л", 14000)
    await _product(tenant, "Kolbasa pishlog'i", "Колбасный сыр", 52000)
    assert await _search(tenant, "кефир") == ["Kefir 1 l"]
    assert await _search(tenant, "KEFIR bormi") == ["Kefir 1 l"]
    assert await _search(tenant, "pishloq") == ["Kolbasa pishlog'i"]
    assert await _search(tenant, "колбасный сыр") == ["Kolbasa pishlog'i"]
    assert await _search(tenant, "mashina") == []
    assert len(await _search(tenant, "")) == 2


async def test_uzbek_words_find_russian_only_names():
    tenant = await _shop()
    for name in ("Сметана 20%", "Молоко 1 л, Ак-сут", "Йогурт, Ак-сут", "Масло сливочное"):
        await _product(tenant, name, name, 10000)
    assert await _search(tenant, "qaymoq") == ["Сметана 20%"]
    assert await _search(tenant, "қаймоқ") == ["Сметана 20%"]
    assert await _search(tenant, "sariyog'") == ["Масло сливочное"]
    assert await _search(tenant, "sut") == ["Молоко 1 л, Ак-сут"]


async def test_only_products_the_shop_shows_are_offered():
    tenant = await _shop()
    await _product(tenant, "Sut bor", "Молоко", 10000)
    await _product(tenant, "Sut narxsiz", "Молоко", 0)
    await _product(tenant, "Sut rasmsiz", "Молоко", 10000, image_url=None)
    await _product(tenant, "Sut yashirin", "Молоко", 10000, show_in_shop=False)
    await _product(tenant, "Sut nofaol", "Молоко", 10000, is_active=False)
    gone = await _product(tenant, "Sut tugagan", "Молоко", 10000)
    await _stock(tenant, gone, "0.001")
    await _stock(tenant, gone, "-0.001")
    assert await _search(tenant, "sut") == ["Sut bor"]


async def test_bad_tool_arguments_are_rejected():
    toolbox = ai_seller.Toolbox(await _shop())
    for name, arguments in [
        ("drop_table", "{}"),
        ("search_products", "not json"),
        ("search_products", '{"query": 5}'),
        ("get_product", "[]"),
    ]:
        assert await toolbox.run(name, arguments) == {"error": "bad_arguments"}
    assert await toolbox.run("get_product", '{"product_id": "1 OR 1=1"}') == {"error": "not_found"}


@pytest.mark.parametrize(
    "reply",
    [
        "Qatiq 12 000 so'm",
        "Qatiq narxi: 12000.",
        "Катык стоит 12 000 сум",
        "Qatiq 12 ming so‘m",
        "Minimal buyurtma 50 000 so'm, yetkazish 15 000 so'm",
        "Qatiq 900 g bor",
        "Sumka kerak emas, 2 dona oling",
        "2 somsa va 3 сумки",
    ],
)
def test_catalog_amounts_are_accepted(reply):
    toolbox = ai_seller.Toolbox(Tenant(min_order_total=50000, delivery_fee=15000))
    toolbox.prices.add(12000)
    toolbox.numbers.add(900)
    assert not toolbox.invented(reply)


@pytest.mark.parametrize(
    "reply",
    [
        "Qatiq 10 000 so'm",
        "Narxi 24000",
        "Atigi 500 so'm",
        "900 so'm turadi",
        "Qatiq 10 ming",
        "Цена 12,5 тыс. сум",
        "1 mln so'm",
        "700 somdan boshlab",
    ],
)
def test_invented_amounts_are_detected(reply):
    toolbox = ai_seller.Toolbox(Tenant(min_order_total=0, delivery_fee=0))
    toolbox.prices.add(12000)
    toolbox.numbers.add(900)
    assert toolbox.invented(reply)


def test_phone_and_card_numbers_are_masked():
    text = ai_seller.mask("Tel +998 (90) 123-45-67, karta 8600 1234 5678 9012, 2 kg, 12 000")
    assert text == "Tel [raqam], karta [raqam], 2 kg, 12 000"


def test_model_markup_is_removed():
    assert ai_seller.plain("<think>x</think>**Bor**\n* Sut\n# Narx") == "Bor\n• Sut\nNarx"


# ─── Suhbat ───────────────────────────────────────────────────


async def test_an_answer_uses_the_catalog_and_is_remembered(model):
    tenant = await _shop()
    await _product(tenant, "Qatiq", "Катык", 12000)
    model.answers = [_call("search_products", query="qatiq"), _say_text("**Qatiq** — 12 000 so'm")]

    outcome = await ai_seller.respond(tenant.id, 555001, "Qatiq bormi? Tel: +998901234567", "uz")
    assert (outcome.kind, outcome.text, outcome.first) == ("answer", "Qatiq — 12 000 so'm", True)
    sent = json.dumps([m for _, m in model.requests], ensure_ascii=False)
    assert "998901234567" not in sent and "555001" not in sent
    tool = model.requests[1][1][-1]
    assert tool["role"] == "tool" and '"price_som": 12000' in tool["content"]
    async with SessionLocal() as s:
        talk = await s.scalar(select(AIConversation).where(AIConversation.tenant_id == tenant.id))
        assert [m["role"] for m in talk.messages] == ["user", "assistant"]
        assert "[raqam]" in talk.messages[0]["content"]
        usage = await s.scalar(select(AIUsage).where(AIUsage.tenant_id == tenant.id))
        assert (usage.requests, usage.tokens) == (1, 20)

    model.answers = [_say_text("Marhamat!")]
    again = await ai_seller.respond(tenant.id, 555001, "Rahmat", "uz")
    assert not again.first
    assert model.requests[-1][1][1]["content"] == talk.messages[0]["content"]


async def test_only_the_last_messages_are_kept(model):
    tenant = await _shop()
    for n in range(8):
        model.answers = [_say_text("Salom")]
        await ai_seller.respond(tenant.id, 1, f"savol {n}", "uz")
    async with SessionLocal() as s:
        talk = await s.scalar(select(AIConversation))
        assert len(talk.messages) == ai_seller.HISTORY
        assert talk.messages[-2]["content"] == "savol 7"


async def test_an_invented_price_is_corrected_once(model):
    tenant = await _shop()
    await _product(tenant, "Qatiq", "Катык", 12000)
    model.answers = [
        _call("search_products", query="qatiq"),
        _say_text("Qatiq 9 000 so'm"),
        _say_text("Qatiq 12 000 so'm"),
    ]
    outcome = await ai_seller.respond(tenant.id, 1, "qatiq", "uz")
    assert outcome.text == "Qatiq 12 000 so'm"
    assert model.requests[-1][1][-1]["content"] == ai_seller.CORRECTION


async def test_a_repeated_invented_price_is_replaced_with_catalog_prices(model):
    tenant = await _shop()
    await _product(tenant, "Qatiq", "Катык", 12000)
    model.answers = [
        _call("search_products", query="катык"),
        _say_text("9 000 сум"),
        _say_text("8 000 сум"),
    ]
    outcome = await ai_seller.respond(tenant.id, 1, "катык?", "ru")
    assert outcome.text == "Нашлось в каталоге:\n• Катык — 12 000 сум"


async def test_an_invented_price_without_a_catalog_lookup_is_never_sent(model):
    tenant = await _shop()
    model.answers = [_say_text("9 000 so'm")] * 4
    outcome = await ai_seller.respond(tenant.id, 1, "narx?", "uz")
    assert (outcome.kind, outcome.text) == ("unavailable", "")


async def test_the_second_model_is_tried_when_the_first_fails(model, monkeypatch):
    tenant = await _shop()
    monkeypatch.setattr(get_settings(), "ai_model", "fast, backup")
    model.answers = [ai.AIError("unavailable"), _say_text("Salom")]
    assert (await ai_seller.respond(tenant.id, 1, "salom", "uz")).text == "Salom"
    assert [name for name, _ in model.requests] == ["fast", "backup"]


async def test_a_broken_tool_call_does_not_crash(model):
    tenant = await _shop()
    model.answers = [{"role": "assistant", "tool_calls": [{"id": "x"}]}] * 2
    assert (await ai_seller.respond(tenant.id, 1, "salom", "uz")).kind == "unavailable"


async def test_a_disabled_shop_never_calls_the_model(model):
    tenant = await _shop(ai_seller_enabled=False)
    assert await ai_seller.respond(tenant.id, 1, "salom", "uz") is None
    assert model.requests == []


async def test_the_customer_limit_is_announced_once(model, monkeypatch):
    tenant = await _shop()
    monkeypatch.setattr(get_settings(), "ai_daily_limit_per_user", 2)
    model.answers = [_say_text("Salom")] * 3
    # Bir vaqtda kelgan xabarlar ham limitdan oshmaydi
    outcomes = await asyncio.gather(*(ai_seller.respond(tenant.id, 1, "salom", "uz") for _ in range(5)))
    assert [o and o.kind for o in outcomes] == ["answer", "answer", "limit", None, None]
    assert (await ai_seller.respond(tenant.id, 2, "salom", "uz")).kind == "answer"


async def test_the_shop_limit_is_shared_by_its_customers_only(model, monkeypatch):
    tenant, other = await _shop(), await _shop("boshqa", bot_token="2:other")
    monkeypatch.setattr(get_settings(), "ai_daily_limit_per_tenant", 1)
    model.answers = [_say_text("Salom")] * 2
    assert (await ai_seller.respond(tenant.id, 1, "salom", "uz")).kind == "answer"
    assert (await ai_seller.respond(tenant.id, 2, "salom", "uz")).kind == "limit"
    assert (await ai_seller.respond(other.id, 2, "salom", "uz")).kind == "answer"


# ─── Bot ──────────────────────────────────────────────────────


@pytest.fixture
def sent(monkeypatch):
    methods: list = []

    async def call(self, method, request_timeout=None):
        methods.append(method)
        return True

    monkeypatch.setattr(Bot, "__call__", call)
    runtime.setup()
    return methods


async def _message(client, text: str, chat_type="private") -> None:
    update = {
        "update_id": next(_ids),
        "message": {
            "message_id": next(_ids),
            "date": 0,
            "chat": {"id": 7, "type": chat_type},
            "from": {"id": 7, "is_bot": False, "first_name": "Ali", "language_code": "uz"},
            "text": text,
        },
    }
    r = await client.post("/tg/azizon", json=update, headers={"X-Telegram-Bot-Api-Secret-Token": SECRET})
    assert r.status_code == 200, r.text
    await asyncio.gather(*handlers.ai_tasks)


async def test_the_bot_answers_with_escaped_text_and_a_shop_button(client, model, sent):
    await _shop()
    model.answers = [_say_text("Narx <b> & boshqa")]
    await _message(client, "salom")
    reply = sent[-1]
    assert "AI yordamchisiman" in reply.text
    assert reply.text.endswith("Narx &lt;b&gt; &amp; boshqa")
    assert reply.reply_markup.inline_keyboard[0][0].web_app.url.endswith("/app/?t=azizon")


async def test_the_bot_ignores_commands_and_groups(client, model, sent):
    await _shop()
    await _message(client, "/nimadir")
    await _message(client, "salom", chat_type="group")
    assert sent == [] and model.requests == []


async def test_the_bot_stays_silent_when_the_seller_is_off(client, model, sent):
    await _shop(ai_seller_enabled=False)
    await _message(client, "salom")
    assert sent == [] and model.requests == []
