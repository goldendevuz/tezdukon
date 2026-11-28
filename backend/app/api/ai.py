from uuid import UUID

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func, or_, select

from app.api.catalog import editor
from app.api.deps import Session, Staff, StaffCtx
from app.models import Category, Product
from app.services import ai

router = APIRouter(prefix="/api/ai", tags=["ai"])

BATCH = 10


class AIStatus(BaseModel):
    enabled: bool
    #: Tarjima qilinmagan yoki tavsifsiz mahsulotlar soni
    pending: int


class SuggestionOut(BaseModel):
    product_id: UUID
    name_ru: str
    name_uz: str
    description_uz: str


def _pending(tenant_id: UUID):
    return (
        Product.tenant_id == tenant_id,
        Product.is_active.is_(True),
        or_(Product.description_uz.is_(None), Product.description_uz == ""),
    )


@router.get("/status", response_model=AIStatus)
async def ai_status(ctx: Staff, session: Session):
    pending = await session.scalar(select(func.count(Product.id)).where(*_pending(ctx.tenant.id)))
    return AIStatus(enabled=ai.enabled() and ctx.tenant.approved, pending=pending or 0)


@router.post("/products/suggest", response_model=list[SuggestionOut])
async def suggest_products(session: Session, ctx: StaffCtx = editor):
    """Navbatdagi mahsulotlar uchun takliflar. Avval do'konda ko'rinadiganlari."""
    if not ai.enabled():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "ai_disabled")
    if not ctx.tenant.approved:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "moderation_required")
    rows = (
        await session.execute(
            select(Product, Category.name_ru)
            .outerjoin(Category, Category.id == Product.category_id)
            .where(*_pending(ctx.tenant.id))
            .order_by((Product.image_url.is_(None)), Product.sort, Product.name_ru)
            .limit(BATCH)
        )
    ).all()
    if not rows:
        return []
    try:
        found = await ai.suggest([(p.name_ru, category or "") for p, category in rows])
    except ai.AIError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"ai_{e}") from e
    return [
        SuggestionOut(
            product_id=p.id,
            name_ru=p.name_ru,
            # Qo'lda tarjima qilingan (kirillsiz) nom saqlanib qoladi
            name_uz=found[n].name_uz
            if ai.CYRILLIC.search(p.name_uz) or p.name_uz == p.name_ru
            else p.name_uz,
            description_uz=found[n].description_uz,
        )
        for n, (p, _) in enumerate(rows, 1)
        if n in found
    ]
