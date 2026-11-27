from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field


class ProgressOut(BaseModel):
    done: int
    total: int


class AssigneeOut(BaseModel):
    id: UUID
    full_name: str


class TaskOut(BaseModel):
    key: str
    link: str
    title: dict[str, str]
    summary: dict[str, str]
    steps: dict[str, list[str]]
    tips: dict[str, list[str]]
    status: Literal["open", "done", "dismissed"]
    #: Tizim progressni o'zi hisoblasa — to'ldirilgan, aks holda None
    progress: ProgressOut | None
    auto: bool
    per_user: bool
    completed_at: datetime | None
    completed_by: str | None
    assignees: list[AssigneeOut]
    assigned_to_me: bool


class AssigneesIn(BaseModel):
    user_ids: list[UUID] = Field(max_length=50)


# ─── Ombor: progress va ommaviy kiritish ──────────────────────


class CategoryProgress(BaseModel):
    category_id: UUID | None
    name_uz: str
    name_ru: str
    total: int
    counted: int


class StockProgressOut(BaseModel):
    total: int
    counted: int
    categories: list[CategoryProgress]


class BulkItem(BaseModel):
    product_id: UUID
    qty: Decimal = Field(ge=0, le=10_000_000)
    unit_cost: int | None = Field(None, ge=0)
    expires_on: date | None = None


class BulkIn(BaseModel):
    #: count — sanalgan qoldiq (boshlang'ich/inventarizatsiya); receipt — kirim (qo'shiladi)
    mode: Literal["count", "receipt"]
    items: list[BulkItem] = Field(min_length=1, max_length=500)
    note: str | None = Field(None, max_length=300)


class BulkOut(BaseModel):
    saved: int
    unchanged: int
