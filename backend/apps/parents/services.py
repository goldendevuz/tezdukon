"""
Ota-ona akkaunti servisi (§17.5 — ota-onani taklif qilish).

Ota-onaga PARENT rolidagi User yaratadi va profilga bog'laydi.
Login: ota-onaning telefon raqami.
"""

import re
import secrets
import string

from django.db import transaction

from apps.parents.models import Parent
from apps.users.models import User, UserRole


def generate_password(length: int = 10) -> str:
    """O'qish oson, xavfsiz vaqtinchalik parol."""
    alphabet = string.ascii_lowercase + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length))


def _split_name(full_name: str) -> tuple[str, str]:
    """'Abdullayev Farrux' -> ('Farrux', 'Abdullayev')"""
    parts = full_name.strip().split()
    if len(parts) >= 2:
        return parts[1], parts[0]  # first_name, last_name
    return (parts[0] if parts else "Ota-ona"), ""


def _normalize_phone(phone: str) -> str:
    return re.sub(r"[\s\-()]", "", phone or "").strip()


class ParentAccountError(Exception):
    """Akkaunt yaratib bo'lmadi."""


@transaction.atomic
def create_parent_account(parent: Parent, password: str | None = None) -> tuple[User, bool, str | None]:
    """
    Ota-onaga User akkaunti yaratadi (yoki mavjudini bog'laydi).

    -> (user, created, raw_password)
       raw_password faqat yangi akkaunt yaratilganda qaytariladi.
    """
    if parent.user_id:
        return parent.user, False, None

    phone = _normalize_phone(parent.phone)
    if not phone:
        raise ParentAccountError("Ota-onaning telefon raqami yo'q.")

    # Shu telefonli User allaqachon bormi?
    existing = User.objects.filter(phone=phone).first()
    if existing:
        if hasattr(existing, "parent_profile"):
            raise ParentAccountError(
                f"{phone} raqami boshqa ota-ona profiliga bog'langan."
            )
        if existing.role != UserRole.PARENT:
            raise ParentAccountError(
                f"{phone} raqami boshqa rol ({existing.get_role_display()}) uchun band."
            )
        parent.user = existing
        parent.save(update_fields=["user"])
        return existing, False, None

    raw_password = password or generate_password()
    first_name, last_name = _split_name(parent.full_name)

    user = User.objects.create_user(
        phone=phone,
        password=raw_password,
        first_name=first_name,
        last_name=last_name,
        role=UserRole.PARENT,
        is_active=True,
    )
    parent.user = user
    parent.save(update_fields=["user"])

    return user, True, raw_password
