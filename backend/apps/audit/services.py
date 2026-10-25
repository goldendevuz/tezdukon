"""Audit log yozish servisi."""

import logging
from typing import Optional

logger = logging.getLogger(__name__)


def log_action(
    *,
    user,
    action: str,
    obj=None,
    before_data: Optional[dict] = None,
    after_data: Optional[dict] = None,
    extra: Optional[dict] = None,
    request=None,
):
    """
    Audit log yozadi.
    Transaction ichida chaqirilishi mumkin — shuning uchun try/except bilan.
    """
    try:
        from apps.audit.models import AuditLog

        ip_address = None
        user_agent = ""
        if request:
            ip_address = _get_client_ip(request)
            user_agent = request.META.get("HTTP_USER_AGENT", "")[:500]

        object_type = ""
        object_id = None
        object_repr = ""
        if obj is not None:
            object_type = type(obj).__name__
            object_id = getattr(obj, "pk", None)
            object_repr = str(obj)[:300]

        AuditLog.objects.create(
            user=user,
            action=action,
            object_type=object_type,
            object_id=object_id,
            object_repr=object_repr,
            before_data=before_data,
            after_data=after_data,
            ip_address=ip_address,
            user_agent=user_agent,
            extra=extra or {},
        )
    except Exception as exc:
        # Audit log xato bo'lsa asosiy operatsiyani to'xtatmaymiz
        logger.error(f"Audit log yozishda xato: {exc}")


def _get_client_ip(request) -> Optional[str]:
    x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if x_forwarded_for:
        return x_forwarded_for.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")
