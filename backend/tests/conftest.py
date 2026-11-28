import hashlib
import hmac
import json
import os
import time
from urllib.parse import urlencode

TEST_DB = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+asyncpg://tezdukon:tezdukon@localhost:5433/tezdukon_test"
)
os.environ["DATABASE_URL"] = TEST_DB
import tempfile  # noqa: E402

os.environ["MEDIA_ROOT"] = tempfile.mkdtemp(prefix="tezdukon-media-")
os.environ.setdefault("SECRET_KEY", "test-secret-key-that-is-at-least-32-bytes")

import asyncpg  # noqa: E402
import pytest  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.core.db import SessionLocal, engine  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base, Role, Tenant, User  # noqa: E402

BOT_TOKEN = "123456:TEST-token"


async def _ensure_database() -> None:
    dsn = TEST_DB.replace("+asyncpg", "")
    base, name = dsn.rsplit("/", 1)
    conn = await asyncpg.connect(f"{base}/postgres")
    try:
        exists = await conn.fetchval("SELECT 1 FROM pg_database WHERE datname = $1", name)
        if not exists:
            await conn.execute(f'CREATE DATABASE "{name}"')
    finally:
        await conn.close()


@pytest.fixture(scope="session", autouse=True)
async def _schema():
    await _ensure_database()
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield
    await engine.dispose()


@pytest.fixture(autouse=True)
def _no_telegram(monkeypatch):
    """Testlarda Telegram API'ga tarmoq so'rovi ketmasin."""
    from app.services import notify

    async def noop(*_a, **_kw):
        return None

    for name in (
        "new_order_to_staff",
        "order_status_to_customer",
        "delivery_fee_to_customer",
        "order_to_courier",
        "receipt_to_staff",
        "online_payment",
    ):
        monkeypatch.setattr(notify, name, noop)


@pytest.fixture(autouse=True)
async def _clean():
    yield
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    async with engine.begin() as conn:
        await conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))


@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app), base_url="http://test") as c:
        yield c


async def make_tenant(slug: str = "azizon", **kw) -> Tenant:
    async with SessionLocal() as s:
        tenant = Tenant(slug=slug, name=slug.title(), **{"bot_token": BOT_TOKEN, **kw})
        s.add(tenant)
        await s.commit()
        return tenant


async def make_user(tenant: Tenant, phone: str, roles: list[Role], password="secret1") -> User:
    async with SessionLocal() as s:
        user = User(
            tenant_id=tenant.id,
            phone=phone,
            full_name=f"User {phone}",
            password_hash=hash_password(password),
            roles=[r.value for r in roles],
        )
        s.add(user)
        await s.commit()
        return user


async def login(client: AsyncClient, phone: str, password="secret1") -> dict[str, str]:
    r = await client.post("/api/auth/login", json={"phone": phone, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def init_data(tg_user: dict, token: str = BOT_TOKEN, auth_date: int | None = None) -> str:
    fields = {
        "auth_date": str(auth_date or int(time.time())),
        "query_id": "AAH",
        "user": json.dumps(tg_user, separators=(",", ":")),
    }
    check = "\n".join(f"{k}={v}" for k, v in sorted(fields.items()))
    secret = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    fields["hash"] = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    return urlencode(fields)


@pytest.fixture
async def owner(client):
    tenant = await make_tenant()
    await make_user(tenant, "+998901112233", [Role.OWNER])
    headers = await login(client, "90 111 22 33")
    return tenant, headers
