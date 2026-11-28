"""Parol xeshlash, JWT va Telegram Mini App initData tekshiruvi."""

import base64
import hashlib
import hmac
import json
import time
from datetime import UTC, datetime, timedelta
from typing import Any, Literal
from urllib.parse import parse_qsl
from uuid import UUID

import bcrypt
import jwt

from app.core.config import get_settings

ALGORITHM = "HS256"

#: "staff" — panel foydalanuvchisi (xodim), "customer" — Mini App mijozi
Subject = Literal["staff", "customer"]


def normalize_phone(phone: str) -> str:
    """'+998 (90) 123-45-67' -> '+998901234567'. 9 xonali mahalliy raqamga +998 qo'shiladi."""
    digits = "".join(ch for ch in phone if ch.isdigit())
    if len(digits) == 9:
        digits = "998" + digits
    return "+" + digits


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode(), hashed.encode())


def subject_id(data: dict[str, Any]) -> UUID:
    """Token egasi. Eski (raqamli) tokenlar hech kimga mos kelmaydigan nol UUID beradi."""
    try:
        return UUID(str(data.get("sub")))
    except ValueError:
        return UUID(int=0)


def create_token(
    sub_id: UUID,
    kind: Subject,
    tenant_id: UUID | None,
    *,
    refresh: bool = False,
    ttl: timedelta | None = None,
) -> str:
    s = get_settings()
    default = timedelta(days=s.refresh_token_days) if refresh else timedelta(minutes=s.access_token_minutes)
    ttl = ttl or default
    payload = {
        "sub": str(sub_id),
        "kind": kind,
        "tid": str(tenant_id) if tenant_id else None,
        "typ": "refresh" if refresh else "access",
        "exp": datetime.now(UTC) + ttl,
    }
    return jwt.encode(payload, s.secret_key, algorithm=ALGORITHM)


def decode_token(token: str) -> dict[str, Any]:
    return jwt.decode(token, get_settings().secret_key, algorithms=[ALGORITHM])


def _link_sig(user_id: UUID, exp: int) -> str:
    key = get_settings().secret_key.encode()
    digest = hmac.new(key, f"tg_link:{user_id}:{exp}".encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(digest)[:16].decode()


def make_link_code(user_id: UUID, ttl: int = 15 * 60) -> str:
    """
    Xodimni botga bog'lash kodi. Telegram start parametri ≤64 belgi, shuning uchun JWT emas:
    22 belgi (UUID, base64url) + "_" + muddat + "_" + 16 belgi imzo.
    """
    exp = int(time.time()) + ttl
    uid = base64.urlsafe_b64encode(user_id.bytes).decode().rstrip("=")
    return f"{uid}_{exp}_{_link_sig(user_id, exp)}"


def read_link_code(code: str) -> UUID | None:
    # base64url ichida ham "_" bo'lishi mumkin, shuning uchun qat'iy uzunlik bo'yicha kesamiz
    uid, rest = code[:22], code[23:]
    try:
        exp, sig = rest.split("_", 1)
        user_id, exp_i = UUID(bytes=base64.urlsafe_b64decode(uid + "==")), int(exp)
    except ValueError:
        return None
    if exp_i < time.time() or not hmac.compare_digest(sig, _link_sig(user_id, exp_i)):
        return None
    return user_id


class InitDataError(ValueError):
    pass


def validate_init_data(init_data: str, bot_token: str, ttl: int) -> dict[str, Any]:
    """
    Telegram WebApp initData imzosini tekshiradi va `user` obyektini qaytaradi.

    https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
    """
    pairs = dict(parse_qsl(init_data, keep_blank_values=True))
    received = pairs.pop("hash", None)
    if not received:
        raise InitDataError("hash yo'q")

    check_string = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
    secret = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
    expected = hmac.new(secret, check_string.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, received):
        raise InitDataError("imzo noto'g'ri")

    auth_date = int(pairs.get("auth_date", "0"))
    if time.time() - auth_date > ttl:
        raise InitDataError("initData eskirgan")

    try:
        return json.loads(pairs["user"])
    except (KeyError, json.JSONDecodeError) as e:
        raise InitDataError("user maydoni yo'q") from e
