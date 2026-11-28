"""inPAY API v2 mijozi (https://inpay.uz/api/v2/). Obuna va do'kon to'lovlari shu orqali."""

import hashlib
import hmac
import logging
import time

import httpx

from app.core.config import get_settings

log = logging.getLogger(__name__)

SIGNATURE_TTL = 300


class InpayError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


async def request(method: str, path: str, *, key: str, **kw) -> dict:
    headers = {"Authorization": f"Bearer {key}", **kw.pop("headers", {})}
    try:
        async with httpx.AsyncClient(base_url=get_settings().inpay_base_url, timeout=15) as client:
            response = await client.request(method, path, headers=headers, **kw)
        body = response.json()
    except (httpx.HTTPError, ValueError) as e:
        raise InpayError("provider_unavailable") from e
    if response.is_error or not body.get("success"):
        log.warning("inPAY %s %s: %s %s", method, path, response.status_code, body.get("error"))
        raise InpayError("provider_error")
    return body["data"]


def accepted_mode(data: dict) -> bool:
    """Sinov to'lovi production'da pul hisoblanmaydi."""
    return bool(data.get("livemode")) or get_settings().env == "dev"


def valid_signature(header: str, body: bytes, secret: str, now: float | None = None) -> bool:
    """`X-Inpay-Signature: t=<unix>,v1=<HMAC-SHA256("t.tana")>`."""
    parts = dict(p.split("=", 1) for p in header.split(",") if "=" in p)
    stamp, sign = parts.get("t", ""), parts.get("v1", "")
    if not stamp.isdigit() or abs((now or time.time()) - int(stamp)) > SIGNATURE_TTL:
        return False
    expected = hmac.new(secret.encode(), f"{stamp}.".encode() + body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected.encode(), sign.encode())
