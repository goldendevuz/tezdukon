import io
from pathlib import Path

from PIL import Image

from app.core.config import get_settings
from app.models import Role
from tests.conftest import login, make_tenant, make_user


def _image_bytes(fmt: str = "PNG", size=(1600, 900)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, (104, 73, 228)).save(buf, fmt)
    return buf.getvalue()


async def _product(client, headers) -> dict:
    r = await client.post(
        "/api/products", json={"name_uz": "Sut", "name_ru": "Молоко", "price": 9000}, headers=headers
    )
    return r.json()


def _file_of(url: str) -> Path:
    return Path(get_settings().media_root) / url.removeprefix("/media/")


async def test_upload_resizes_to_webp_and_replaces_old(client, owner):
    _, staff = owner
    p = await _product(client, staff)

    r = await client.post(
        f"/api/products/{p['id']}/image",
        files={"file": ("a.png", _image_bytes(), "image/png")},
        headers=staff,
    )
    assert r.status_code == 200, r.text
    first = r.json()["image_url"]
    assert first.startswith("/media/products/") and first.endswith(".webp")
    with Image.open(_file_of(first)) as img:
        assert img.format == "WEBP" and max(img.size) == 1200

    served = await client.get(first)
    assert served.status_code == 200 and served.headers["content-type"] == "image/webp"

    shop = (await client.get("/api/shop/azizon/catalog")).json()["products"]
    assert shop[0]["image_url"] == first

    r = await client.post(
        f"/api/products/{p['id']}/image",
        files={"file": ("b.jpg", _image_bytes("JPEG"), "image/jpeg")},
        headers=staff,
    )
    assert r.status_code == 200
    assert not _file_of(first).exists()

    r = await client.delete(f"/api/products/{p['id']}/image", headers=staff)
    assert r.json()["image_url"] is None


async def test_upload_rejects_non_images_and_foreign_tenant(client, owner):
    _, staff = owner
    p = await _product(client, staff)
    r = await client.post(
        f"/api/products/{p['id']}/image",
        files={"file": ("x.png", b"<?php echo 1; ?>", "image/png")},
        headers=staff,
    )
    assert r.status_code == 422

    other = await make_tenant("boshqa")
    await make_user(other, "+998907770001", [Role.OWNER])
    foreign = await login(client, "+998907770001")
    r = await client.post(
        f"/api/products/{p['id']}/image",
        files={"file": ("a.png", _image_bytes(), "image/png")},
        headers=foreign,
    )
    assert r.status_code == 404
