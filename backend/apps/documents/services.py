"""
§19 Hujjat servislari — validatsiya, checksum, signed URL, ruxsat.

Sandbox eslatmasi: haqiqiy antivirus va object storage o'rniga
`scan_status` va imzolangan token (TTL bilan) ishlatiladi. Interfeys real
ClamAV / S3 signed URL bilan almashtirishga tayyor.
"""

import hashlib
import hmac
import logging
import time

from django.conf import settings
from django.core.signing import BadSignature, TimestampSigner
from rest_framework.exceptions import ValidationError

from apps.documents.models import (
    ALLOWED_MIME_TYPES,
    MAX_FILE_SIZE,
    SENSITIVE_TYPES,
    Document,
    ScanStatus,
)

logger = logging.getLogger(__name__)

_signer = TimestampSigner(salt="document-download")

#: Signed URL amal qilish muddati (soniya) — §19.4 qisqa TTL
DOWNLOAD_URL_TTL = 300


def validate_upload(uploaded_file, document_type: str) -> dict:
    """§19.2 & §19.4 — MIME, kengaytma va hajm tekshiruvi. Metama'lumot qaytaradi."""
    if uploaded_file.size > MAX_FILE_SIZE:
        raise ValidationError(
            f"Fayl hajmi {MAX_FILE_SIZE // (1024 * 1024)} MB dan oshmasligi kerak."
        )
    if uploaded_file.size == 0:
        raise ValidationError("Bo'sh fayl yuklab bo'lmaydi.")

    mime = getattr(uploaded_file, "content_type", "") or ""
    if mime not in ALLOWED_MIME_TYPES:
        shown = mime or "noma'lum"
        raise ValidationError(
            f"Ruxsat etilmagan format: {shown}. "
            "Ruxsat: PDF, DOCX, XLSX, CSV, JPG, PNG, HEIC."
        )

    # Kengaytma MIME bilan mos kelishi kerak (§19.4)
    expected_ext = ALLOWED_MIME_TYPES[mime]
    name = (uploaded_file.name or "").lower()
    if not name.endswith(expected_ext):
        # HEIC/JPG kabi holatlarda ba'zi brauzerlar .jpeg beradi — yumshoq tekshiruv
        alt = {".jpg": (".jpeg",)}.get(expected_ext, ())
        if not any(name.endswith(a) for a in alt):
            raise ValidationError(
                f"Fayl kengaytmasi ({name.rsplit('.', 1)[-1]}) turi bilan mos kelmaydi."
            )

    # Checksum — faylni oqim bilan o'qib SHA-256
    sha = hashlib.sha256()
    for chunk in uploaded_file.chunks():
        sha.update(chunk)
    uploaded_file.seek(0)

    return {
        "mime_type": mime,
        "size_bytes": uploaded_file.size,
        "checksum": sha.hexdigest(),
    }


def scan_document(document: Document) -> str:
    """
    §19.4 Virus/malware skan (sandbox stub).
    Real muhitda ClamAV chaqiriladi; hozircha barcha fayllar 'toza' deb belgilanadi,
    lekin interfeys va status oqimi to'liq.
    """
    document.scan_status = ScanStatus.CLEAN
    document.save(update_fields=["scan_status", "updated_at"])
    return document.scan_status


def is_sensitive_type(document_type: str) -> bool:
    return document_type in SENSITIVE_TYPES


def generate_download_token(document_id: int, user_id: int) -> str:
    """§19.4 Signed URL — qisqa TTL bilan imzolangan token."""
    return _signer.sign(f"{document_id}:{user_id}")


def verify_download_token(token: str) -> tuple[int, int]:
    """Tokenni tekshiradi. -> (document_id, user_id) yoki xato."""
    try:
        raw = _signer.unsign(token, max_age=DOWNLOAD_URL_TTL)
    except BadSignature:
        raise ValidationError("Yuklab olish havolasi yaroqsiz yoki muddati o'tgan.")
    doc_id, user_id = raw.split(":")
    return int(doc_id), int(user_id)


# ─────────────────────────────────────────────────────────────
# Ruxsat mantiqi (§19.4)
# ─────────────────────────────────────────────────────────────


def can_access_document(user, document: Document) -> bool:
    """
    Foydalanuvchi hujjatni ko'ra/yuklab ola oladimi.

    - Maxfiy (tibbiy/shaxsiy) hujjat: faqat maxsus ruxsatli xodim yoki
      bog'langan bolaning o'z ota-onasi.
    - Oddiy hujjat: to'liq huquqli xodim, filial xodimi (o'z filiali),
      yoki bog'langan obyektning ota-onasi.
    """
    from apps.common.permissions import MEDICAL_STAFF_ROLES
    from apps.users.models import UserRole

    if user.has_full_access:
        return True

    if document.is_sensitive:
        if user.role in MEDICAL_STAFF_ROLES:
            return True
        if user.role == UserRole.PARENT:
            return _is_parents_child_doc(user, document)
        return False

    # Oddiy hujjat
    if user.role == UserRole.PARENT:
        return _is_parents_child_doc(user, document)
    if user.role == UserRole.BRANCH_ADMIN:
        return document.branch_id == user.branch_id
    # Boshqa xodimlar filial doirasida
    return document.branch_id == user.branch_id if document.branch_id else False


def _is_parents_child_doc(user, document: Document) -> bool:
    """Hujjat shu ota-onaning farzandiga tegishlimi."""
    if document.owner_type != "student" or not document.owner_id:
        return False
    from apps.students.models import Student

    return Student.objects.filter(
        id=document.owner_id, parent__user=user,
    ).exists()
