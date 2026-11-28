from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select

from app.api.deps import Offline, Session, Staff, StaffCtx, begin_operation, require_roles
from app.models import Category, MovementKind, Product, Role, StockLevel, StockMovement
from app.schemas import MovementIn, MovementOut, StockRow
from app.schemas.tasks import BulkIn, BulkOut, CategoryProgress, StockProgressOut
from app.services import inventory

router = APIRouter(prefix="/api/stock", tags=["inventory"])
keeper = require_roles(Role.ADMIN, Role.WAREHOUSE)


@router.get("", response_model=list[StockRow])
async def stock_levels(ctx: Staff, session: Session):
    qty = func.coalesce(func.sum(StockLevel.qty), 0).label("qty")
    levels = func.count(StockLevel.id).label("levels")
    rows = await session.execute(
        select(Product, qty, levels)
        .outerjoin(StockLevel, StockLevel.product_id == Product.id)
        .where(Product.tenant_id == ctx.tenant.id, Product.is_active.is_(True))
        .group_by(Product.id)
        .order_by(Product.name_ru)
    )
    return [
        StockRow(
            product_id=p.id,
            name_uz=p.name_uz,
            name_ru=p.name_ru,
            category_id=p.category_id,
            unit=p.unit,
            qty=q,
            price=p.price,
            cost_price=p.cost_price,
            counted=n > 0,
            barcode=p.barcode,
        )
        for p, q, n in rows.unique()
    ]


@router.get("/movements", response_model=list[MovementOut])
async def movements(
    ctx: Staff, session: Session, product_id: UUID | None = None, limit: int = Query(100, le=500)
):
    query = select(StockMovement).where(StockMovement.tenant_id == ctx.tenant.id)
    if product_id:
        query = query.where(StockMovement.product_id == product_id)
    return await session.scalars(query.order_by(StockMovement.id.desc()).limit(limit))


@router.post("/movements", response_model=MovementOut, status_code=201)
async def create_movement(body: MovementIn, session: Session, meta: Offline, ctx: StaffCtx = keeper):
    op = await begin_operation(session, ctx, meta, "stock.movement")
    if op.replay is not None:
        done = await session.get(StockMovement, UUID(op.replay["movement_id"]))
        if done is None or done.tenant_id != ctx.tenant.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND)
        return done
    product = await session.get(Product, body.product_id)
    if product is None or product.tenant_id != ctx.tenant.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    wh = await inventory.default_warehouse(session, ctx.tenant.id)

    if body.kind == MovementKind.ADJUSTMENT:
        # Inventarizatsiya: sanalgan qoldiq bilan hozirgi qoldiq farqini yozamiz
        delta = await inventory.counted_delta(
            session, warehouse_id=wh.id, product_id=product.id, counted=body.qty, at=op.occurred_at
        )
    else:
        if body.qty <= 0:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "qty_must_be_positive")
        delta = body.qty if body.kind == MovementKind.RECEIPT else -body.qty

    try:
        movement = await inventory.apply_movement(
            session,
            ctx.tenant,
            warehouse_id=wh.id,
            product_id=product.id,
            kind=MovementKind(body.kind),
            qty=delta,
            unit_cost=body.unit_cost,
            expires_on=body.expires_on,
            note=body.note,
            user_id=ctx.user.id,
            occurred_at=op.occurred_at,
        )
    except inventory.InsufficientStock as e:
        raise HTTPException(status.HTTP_409_CONFLICT, "insufficient_stock") from e

    if body.kind == MovementKind.RECEIPT and body.unit_cost:
        product.cost_price = body.unit_cost
    await session.flush()
    op.finish(movement_id=str(movement.id))
    await session.commit()
    return movement


@router.get("/progress", response_model=StockProgressOut)
async def stock_progress(ctx: Staff, session: Session):
    """Qaysi toifada nechta mahsulot sanalgan — ombor to'ldirishni bo'lib olish uchun."""
    wh = await inventory.default_warehouse(session, ctx.tenant.id)
    counted_ids = set(
        await session.scalars(
            select(StockLevel.product_id).where(
                StockLevel.tenant_id == ctx.tenant.id, StockLevel.warehouse_id == wh.id
            )
        )
    )
    products = await session.execute(
        select(Product.id, Product.category_id).where(
            Product.tenant_id == ctx.tenant.id, Product.is_active.is_(True)
        )
    )
    per_cat: dict[int | None, list[int]] = {}
    for pid, cid in products:
        per_cat.setdefault(cid, []).append(pid)
    cats = {
        c.id: c
        for c in await session.scalars(
            select(Category).where(Category.tenant_id == ctx.tenant.id).order_by(Category.sort)
        )
    }
    out = []
    for cid, ids in per_cat.items():
        cat = cats.get(cid)
        out.append(
            CategoryProgress(
                category_id=cid,
                name_uz=cat.name_uz if cat else "Toifasiz",
                name_ru=cat.name_ru if cat else "Без категории",
                total=len(ids),
                counted=sum(1 for i in ids if i in counted_ids),
            )
        )
    out.sort(
        key=lambda c: (cats[c.category_id].sort if c.category_id in cats else 10**6, str(c.category_id or ""))
    )
    return StockProgressOut(
        total=sum(c.total for c in out), counted=sum(c.counted for c in out), categories=out
    )


@router.post("/bulk", response_model=BulkOut)
async def bulk_movements(body: BulkIn, session: Session, meta: Offline, ctx: StaffCtx = keeper):
    """
    Ko'p mahsulotni bir tranzaksiyada kiritadi: yo'q mahsulot bo'lsa hech narsa saqlanmaydi.
    `count` — sanalgan qoldiq (farq jurnalga yoziladi); `receipt` — kirim.
    """
    op = await begin_operation(session, ctx, meta, "stock.bulk")
    if op.replay is not None:
        return BulkOut(**op.replay)
    ids = [i.product_id for i in body.items]
    if len(set(ids)) != len(ids):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "duplicate_product")
    products = {
        p.id: p
        for p in await session.scalars(
            select(Product).where(Product.tenant_id == ctx.tenant.id, Product.id.in_(ids))
        )
    }
    if missing := set(ids) - set(products):
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, {"code": "product_not_found", "detail": str(sorted(missing)[0])}
        )
    if body.mode == "receipt" and any(i.qty <= 0 for i in body.items):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "qty_must_be_positive")

    wh = await inventory.default_warehouse(session, ctx.tenant.id)
    saved = unchanged = 0
    # Id tartibida — bir vaqtda ishlayotgan yordamchilar bir-birini qulflab qo'ymasligi uchun
    for item in sorted(body.items, key=lambda i: i.product_id):
        if body.mode == "receipt":
            delta, kind = item.qty, MovementKind.RECEIPT
        else:
            delta = await inventory.counted_delta(
                session,
                warehouse_id=wh.id,
                product_id=item.product_id,
                counted=item.qty,
                at=op.occurred_at,
            )
            kind = MovementKind.ADJUSTMENT
        if delta == 0:
            await inventory.ensure_level(session, ctx.tenant, warehouse_id=wh.id, product_id=item.product_id)
            unchanged += 1
            continue
        await inventory.apply_movement(
            session,
            ctx.tenant,
            warehouse_id=wh.id,
            product_id=item.product_id,
            kind=kind,
            qty=delta,
            unit_cost=item.unit_cost if body.mode == "receipt" else None,
            expires_on=item.expires_on if body.mode == "receipt" else None,
            note=body.note or ("Boshlang'ich qoldiq" if body.mode == "count" else None),
            user_id=ctx.user.id,
            occurred_at=op.occurred_at,
        )
        if body.mode == "receipt" and item.unit_cost:
            products[item.product_id].cost_price = item.unit_cost  # yagona kirim endpointi bilan bir xil
        saved += 1
    op.finish(saved=saved, unchanged=unchanged)
    await session.commit()
    return BulkOut(saved=saved, unchanged=unchanged)
