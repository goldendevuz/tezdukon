"""
Mahsulot rasmlari: yuklangan faylni tekshiradi, kichraytiradi va WebP'ga o'giradi.

Qayta kodlash xavfsizlik uchun ham kerak: EXIF (GPS va h.k.) va rasm ichiga
yashirilgan ma'lumotlar tashlab yuboriladi. Fayl nomi tasodifiy — eski URL
keshda qolsa ham yangi rasm darhol ko'rinadi.
"""

import io
import secrets
from pathlib import Path
from uuid import UUID

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import get_settings

MAX_UPLOAD_BYTES = 8 * 1024 * 1024
MAX_SIDE = 1200
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
# Dekompressiya bombasidan himoya (~40 megapiksel)
Image.MAX_IMAGE_PIXELS = 40_000_000


class ImageError(ValueError):
    pass


def media_root() -> Path:
    root = Path(get_settings().media_root)
    root.mkdir(parents=True, exist_ok=True)
    return root


def save_product_image(tenant_id: UUID, data: bytes) -> str:
    """Rasmni saqlaydi va uning ochiq URL yo'lini qaytaradi (/media/...)."""
    if len(data) > MAX_UPLOAD_BYTES:
        raise ImageError("too_large")
    try:
        with Image.open(io.BytesIO(data)) as probe:
            if probe.format not in ALLOWED_FORMATS:
                raise ImageError("unsupported_format")
            probe.verify()
        img = Image.open(io.BytesIO(data))
        img = ImageOps.exif_transpose(img)
        img.thumbnail((MAX_SIDE, MAX_SIDE))
        if img.mode not in ("RGB", "RGBA"):
            img = img.convert("RGBA" if "transparency" in img.info else "RGB")
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError) as e:
        raise ImageError("invalid_image") from e

    rel = Path("products") / str(tenant_id) / f"{secrets.token_urlsafe(12)}.webp"
    path = media_root() / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, "WEBP", quality=82, method=6)
    return f"/media/{rel.as_posix()}"


def delete_media(url: str | None) -> None:
    """Faqat o'zimiz saqlagan /media/ fayllarini o'chiradi (tashqi URL'larga tegmaydi)."""
    if not url or not url.startswith("/media/"):
        return
    root = media_root().resolve()
    path = (root / url.removeprefix("/media/")).resolve()
    if root in path.parents and path.is_file():
        path.unlink()
