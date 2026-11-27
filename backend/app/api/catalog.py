from uuid import UUID

from fastapi import APIRouter, File, HTTPException, Query, UploadFile, status
from sqlalchemy import func, or_, select

from app.api.deps import Session, Staff, StaffCtx, require_roles
from app.models import Brand, Category, Product, Role, StockLevel
from app.schemas import (
    BrandOut,
    CategoryIn,
    CategoryOut,
    Page,
    ProductIn,
    ProductOut,
    ProductPatch,
)
from app.services.media import MAX_UPLOAD_BYTES, ImageError, delete_media, save_product_image

router = APIRouter(prefix="/api", tags=["catalog"])
editor = require_roles(Role.ADMIN, Role.WAREHOUSE)


@router.get("/categories", response_model=list[CategoryOut])
async def list_categories(ctx: Staff, session: Session):
    return await session.scalars(
        select(Category).where(Category.tenant_id == ctx.tenant.id).order_by(Category.sort, Category.id)
    )


@router.post("/categories", response_model=CategoryOut, status_code=201)
async def create_category(body: CategoryIn, session: Session, ctx: StaffCtx = editor):
    cat = Category(tenant_id=ctx.tenant.id, **body.model_dump())
    session.add(cat)
    await session.commit()
    return cat


@router.patch("/categories/{cat_id}", response_model=CategoryOut)
async def update_category(cat_id: UUID, body: CategoryIn, session: Session, ctx: StaffCtx = editor):
    cat = await session.get(Category, cat_id)
    if cat is None or cat.tenant_id != ctx.tenant.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    for k, v in body.model_dump().items():
        setattr(cat, k, v)
    await session.commit()
    return cat


@router.get("/brands", response_model=list[BrandOut])
async def list_brands(ctx: Staff, session: Session):
    return await session.scalars(select(Brand).where(Brand.tenant_id == ctx.tenant.id).order_by(Brand.name))


@router.get("/products", response_model=Page[ProductOut])
async def list_products(
    ctx: Staff,
    session: Session,
    q: str | None = None,
    category_id: UUID | None = None,
    no_price: bool = False,
    limit: int = Query(50, le=500),
    offset: int = 0,
):
    stock = (
        select(StockLevel.product_id, func.sum(StockLevel.qty).label("qty"))
        .where(StockLevel.tenant_id == ctx.tenant.id)
        .group_by(StockLevel.product_id)
        .subquery()
    )
    query = (
        select(Product, stock.c.qty)
        .outerjoin(stock, stock.c.product_id == Product.id)
        .where(Product.tenant_id == ctx.tenant.id)
    )
    if q:
        like = f"%{q}%"
        query = query.where(
            or_(Product.name_uz.ilike(like), Product.name_ru.ilike(like), Product.barcode == q)
        )
    if category_id:
        query = query.where(Product.category_id == category_id)
    if no_price:
        query = query.where(Product.price == 0)

    total = await session.scalar(select(func.count()).select_from(query.subquery()))
    rows = await session.execute(query.order_by(Product.sort, Product.name_ru).limit(limit).offset(offset))
    items = []
    for product, qty in rows:
        out = ProductOut.model_validate(product)
        out.stock = qty
        items.append(out)
    return Page(items=items, total=total or 0)


async def _get_product(session: Session, ctx: StaffCtx, product_id: UUID) -> Product:
    p = await session.get(Product, product_id)
    if p is None or p.tenant_id != ctx.tenant.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return p


async def _check_refs(session: Session, ctx: StaffCtx, category_id: UUID | None, brand_id: UUID | None):
    for model, ref in ((Category, category_id), (Brand, brand_id)):
        if ref is not None:
            obj = await session.get(model, ref)
            if obj is None or obj.tenant_id != ctx.tenant.id:
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "bad_reference")


@router.post("/products", response_model=ProductOut, status_code=201)
async def create_product(body: ProductIn, session: Session, ctx: StaffCtx = editor):
    await _check_refs(session, ctx, body.category_id, body.brand_id)
    p = Product(tenant_id=ctx.tenant.id, **body.model_dump())
    session.add(p)
    await session.commit()
    return p


@router.patch("/products/{product_id}", response_model=ProductOut)
async def update_product(product_id: UUID, body: ProductPatch, session: Session, ctx: StaffCtx = editor):
    p = await _get_product(session, ctx, product_id)
    data = body.model_dump(exclude_unset=True)
    await _check_refs(session, ctx, data.get("category_id"), data.get("brand_id"))
    for k, v in data.items():
        setattr(p, k, v)
    await session.commit()
    return p


@router.post("/products/{product_id}/image", response_model=ProductOut)
async def upload_product_image(
    product_id: UUID, session: Session, file: UploadFile = File(...), ctx: StaffCtx = editor
):
    p = await _get_product(session, ctx, product_id)
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    try:
        url = save_product_image(ctx.tenant.id, data)
    except ImageError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(e)) from e
    old, p.image_url = p.image_url, url
    await session.commit()
    delete_media(old)
    return p


@router.delete("/products/{product_id}/image", response_model=ProductOut)
async def delete_product_image(product_id: UUID, session: Session, ctx: StaffCtx = editor):
    p = await _get_product(session, ctx, product_id)
    old, p.image_url = p.image_url, None
    await session.commit()
    delete_media(old)
    return p
