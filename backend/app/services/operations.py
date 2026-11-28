"""
Offline navbat uchun: takrorlanmaydigan qabul va amalning haqiqiy vaqti.

Qurilma har amalga `Idempotency-Key` beradi. Kalit amalning o'zi bilan bitta
tranzaksiyada yoziladi: amal bekor bo'lsa, kalit ham saqlanmaydi va qayta
yuborish mumkin. Chaqiruvchi `begin` dan keyin ishni bajaradi, `finish` va
`commit` qiladi.

Vaqt qurilma soatiga bog'liq emas: server faqat `X-Sent-At - X-Occurred-At`
farqini (amal navbatda qancha turganini) oladi va o'z vaqtidan ayiradi.
"""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ids import uuid7
from app.models.sync import AppliedOperation

#: Bundan eski amal qabul qilinmaydi — xodim uni qo'lda qayta kiritadi
MAX_AGE = timedelta(days=14)
#: Bundan yosh amal «hozir» bajarilgan hisoblanadi (oddiy tarmoq kechikishi)
FRESH = timedelta(minutes=1)
#: Bundan eski bo'lsa, mijozga oraliq holat haqida xabar yuborilmaydi
STALE = timedelta(minutes=15)


class OperationError(Exception):
    def __init__(self, code: str):
        self.code = code
        super().__init__(code)


@dataclass
class OfflineMeta:
    key: UUID | None = None
    occurred_at: datetime | None = None
    sent_at: datetime | None = None


@dataclass
class Operation:
    #: Navbatda kutib qolgan amalning vaqti; None — hozir
    occurred_at: datetime | None = None
    record: AppliedOperation | None = None
    #: Amal avval bajarilgan bo'lsa — o'shanda saqlangan natija
    replay: dict | None = None

    @property
    def stale(self) -> bool:
        return self.occurred_at is not None and datetime.now(UTC) - self.occurred_at > STALE

    def finish(self, **result) -> None:
        if self.record is not None:
            self.record.result = result


def _occurred_at(meta: OfflineMeta) -> datetime | None:
    if meta.occurred_at is None or meta.sent_at is None:
        return None
    if meta.occurred_at.tzinfo is None or meta.sent_at.tzinfo is None:
        raise OperationError("bad_operation_time")
    age = meta.sent_at - meta.occurred_at
    if age > MAX_AGE:
        raise OperationError("operation_too_old")
    return datetime.now(UTC) - age if age > FRESH else None


async def begin(
    session: AsyncSession, *, tenant_id: UUID, user_id: UUID, meta: OfflineMeta, name: str
) -> Operation:
    if meta.key is None:
        return Operation()
    # Parallel yuborilgan bir xil kalit birinchi tranzaksiya tugaguncha shu yerda kutadi
    new_id = await session.scalar(
        insert(AppliedOperation)
        .values(id=uuid7(), tenant_id=tenant_id, user_id=user_id, key=meta.key, name=name)
        .on_conflict_do_nothing(index_elements=["tenant_id", "key"])
        .returning(AppliedOperation.id)
    )
    if new_id is None:
        done = await session.scalar(
            select(AppliedOperation).where(
                AppliedOperation.tenant_id == tenant_id, AppliedOperation.key == meta.key
            )
        )
        assert done is not None
        if done.user_id != user_id or done.name != name:
            raise OperationError("idempotency_key_reused")
        return Operation(replay=done.result or {})
    return Operation(occurred_at=_occurred_at(meta), record=await session.get(AppliedOperation, new_id))
