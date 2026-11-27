from uuid import uuid4

from app.core.ids import uuid7
from app.core.security import create_token
from app.models import Base


def test_uuid7_is_unique_and_time_ordered():
    ids = [uuid7() for _ in range(5000)]
    assert len(set(ids)) == len(ids) and ids == sorted(ids)
    assert {i.version for i in ids} == {7}


def test_no_table_uses_a_sequential_primary_key():
    for table in Base.metadata.tables.values():
        assert table.c.id.type.python_type.__name__ == "UUID", table.name


async def test_tokens_issued_for_numeric_ids_are_rejected(client):
    for kind_id in (1, uuid4()):
        token = create_token(kind_id, "staff", None)
        r = await client.get("/api/users", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 401
        refresh = create_token(kind_id, "staff", None, refresh=True)
        r = await client.post("/api/auth/refresh", json={"refresh_token": refresh})
        assert r.status_code == 401
