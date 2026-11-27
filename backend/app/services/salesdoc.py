"""
Bot orqali kelgan buyurtmalarni SalesDoc CRM'ga yuborish (setClient + setOrder).
BackgroundTask sifatida ishlaydi — javob qaytgandan keyin chaqiriladi. Xato bo'lsa
log qilinadi, buyurtma oqimi to'xtamaydi (notify.py bilan bir xil naqsh).

To'lov (karta) ma'lumotlari bu yerda yuborilmaydi — SalesDoc tarafida keyinroq
qo'lda kiritiladi.
"""

import logging
from uuid import UUID

import httpx
from sqlalchemy import select

from app.core.db import SessionLocal
from app.models import Customer, Order, Product, Tenant

log = logging.getLogger(__name__)

BASE_URL = "https://yuni1.salesdoc.io/api/v2"


async def _call(client: httpx.AsyncClient, **body) -> dict:
    r = await client.post(BASE_URL, json=body, timeout=15)
    r.raise_for_status()
    data = r.json()
    if not data.get("status"):
        raise RuntimeError(f"SalesDoc xatosi: {data}")
    return data


async def push_order(order_id: UUID) -> None:
    session = SessionLocal()
    async with session:
        order = await session.get(Order, order_id)
        if not order:
            return
        tenant = await session.get(Tenant, order.tenant_id)
        if not tenant or not tenant.salesdoc_login or not tenant.salesdoc_password:
            return  # bu tenant SalesDoc'ga ulanmagan

        product_ids = [i.product_id for i in order.items if i.product_id]
        ext_ids = {
            p.id: p.external_id
            for p in (
                await session.scalars(select(Product).where(Product.id.in_(product_ids)))
                if product_ids
                else []
            )
        }
        order_products = [
            {"product": {"SD_id": ext_ids[i.product_id]}, "quantity": float(i.qty), "price": i.unit_price}
            for i in order.items
            if i.product_id and ext_ids.get(i.product_id)
        ]
        if not order_products:
            log.warning("Order %s: SalesDoc'ga yuborish uchun SD_id'li mahsulot topilmadi", order_id)
            return

        customer = await session.get(Customer, order.customer_id) if order.customer_id else None
        customer_code = (customer.legacy_id or customer.id.hex) if customer else None
        client_code = f"tg_{customer_code}" if order.customer_id else f"tel_{order.contact_phone}"
        code = order.salesdoc_code or f"tdk_{tenant.slug}_{order.id.hex}"

        try:
            async with httpx.AsyncClient() as client:
                auth_resp = await _call(
                    client,
                    method="login",
                    auth={"login": tenant.salesdoc_login, "password": tenant.salesdoc_password},
                )
                creds = auth_resp["result"]

                await _call(
                    client,
                    method="setClient",
                    auth=creds,
                    data={
                        "client": [
                            {
                                "code_1C": client_code,
                                "shortName": order.contact_name or "Telegram mijoz",
                                "tel": order.contact_phone or None,
                                "address": order.address or None,
                                "clientCategory": {"SD_id": tenant.salesdoc_client_category_sd},
                            }
                        ]
                    },
                )
                await _call(
                    client,
                    method="setOrder",
                    auth=creds,
                    data={
                        "order": [
                            {
                                "code_1C": code,
                                "status": 1,
                                "dateCreate": order.created_at.strftime("%Y-%m-%d %H:%M:%S"),
                                "comment": f"Tezdukon bot buyurtma #{order.number}",
                                "client": {"code_1C": client_code},
                                "agent": {"SD_id": tenant.salesdoc_agent_sd},
                                "priceType": {"SD_id": tenant.salesdoc_price_type_sd},
                                "warehouse": {"SD_id": tenant.salesdoc_warehouse_sd},
                                "orderProducts": order_products,
                            }
                        ]
                    },
                )
        except Exception:
            log.exception("Order %s: SalesDoc'ga yuborishda xato", order_id)
            return

        if not order.salesdoc_code:
            order.salesdoc_code = code
            await session.commit()
