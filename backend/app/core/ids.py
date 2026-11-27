"""
UUIDv7 identifikatorlar: taxmin qilib bo'lmaydi, lekin yaratilish vaqti bo'yicha tartiblanadi
(`order_by(id)` avvalgidek ishlaydi). Python 3.14'da standart kutubxonaga o'tish mumkin.
"""

import secrets
import threading
import time
from uuid import UUID

_lock = threading.Lock()
_last = 0


def uuid7() -> UUID:
    global _last
    with _lock:
        # Millisekund va 12 bitli hisoblagich bitta o'suvchi sonda
        _last = max(time.time_ns() * 4096 // 1_000_000, _last + 1)
        ms, seq = divmod(_last, 4096)
    return UUID(int=(ms << 80) | (7 << 76) | (seq << 64) | (0b10 << 62) | secrets.randbits(62))
