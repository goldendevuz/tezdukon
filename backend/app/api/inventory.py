from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select

from app.api.deps import Session, Staff, StaffCtx, require_roles
from app.models import MovementKind, Product, Role, StockLevel, StockMovement
from app.schemas import MovementIn, MovementOut, StockRow
from app.services import inventory

router = APIRouter(prefix="/api/stock", tags=["inventory"])
keeper = require_roles(Role.ADMIN, Role.WAREHOUSE)


@router.get("", response_model=list[StockRow])
async def stock_levels(ctx: Staff, session: Session):
    qty = func.coalesce(func.sum(StockLevel.qty), 0).label("qty")
    rows = await session.execute(
        select(Product, qty)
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
        )
        for p, q in rows.unique()
    ]


@router.get("/movements", response_model=list[MovementOut])
async def movements(
    ctx: Staff, session: Session, product_id: int | None = None, limit: int = Query(100, le=500)
):
    query = select(StockMovement).where(StockMovement.tenant_id == ctx.tenant.id)
    if product_id:
        query = query.where(StockMovement.product_id == product_id)
    return await session.scalars(query.order_by(StockMovement.id.desc()).limit(limit))


@router.post("/movements", response_model=MovementOut, status_code=201)
async def create_movement(body: MovementIn, session: Session, ctx: StaffCtx = keeper):
    product = await session.get(Product, body.product_id)
    if product is None or product.tenant_id != ctx.tenant.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    wh = await inventory.default_warehouse(session, ctx.tenant.id)

    if body.kind == MovementKind.ADJUSTMENT:
        # Inventarizatsiya: sanalgan qoldiq bilan hozirgi qoldiq farqini yozamiz
        current = (
            await session.scalar(
                select(StockLevel.qty).where(
                    StockLevel.warehouse_id == wh.id, StockLevel.product_id == product.id
                )
            )
            or 0
        )
        delta = body.qty - current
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
        )
    except inventory.InsufficientStock as e:
        raise HTTPException(status.HTTP_409_CONFLICT, "insufficient_stock") from e

    if body.kind == MovementKind.RECEIPT and body.unit_cost:
        product.cost_price = body.unit_cost
    await session.commit()
    return movement
