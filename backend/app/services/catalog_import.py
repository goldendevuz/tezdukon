"""
Mahsulot katalogini CSV'dan import qilish (DoctorSales "Товар" eksporti formati).

Ustunlar: ID, Название, Категория, Штрих-код, Сортировка, Объём, Вес,
Кол-во товаров в блоке, Дата создания, Фото.

Eksportdagi "Категория" aslida brend/guruh aralashmasi, shuning uchun B2C do'kon
uchun toifa nomdan kalit so'zlar bo'yicha aniqlanadi. Narx eksportda yo'q —
narxi qo'yilmagan mahsulot Mini App'da ko'rinmaydi. Qayta import xavfsiz:
`external_id` bo'yicha mavjud mahsulot yangilanadi (narx va ko'rinish o'zgarmaydi).
"""

import csv
import json
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Brand, Category, Product, Tenant, Unit

#: (kalit, name_uz, name_ru, kalit so'zlar) — birinchi mos kelgani olinadi
CATEGORY_RULES: list[tuple[str, str, str, tuple[str, ...]]] = [
    ("other", "Boshqa", "Прочее", ("ящик", "коробка", "заказ торт")),
    (
        "cakes",
        "Tort va shirinliklar",
        "Торты и сладости",
        ("торт", "пирож", "стаканчик", "печенье", "майда пир", "медовик", "сухой 60"),
    ),
    (
        "sausage",
        "Kolbasa va sosiskalar",
        "Колбасы и сосиски",
        ("колбаса", "сосиск", "сардел", "ветчина", "окорочка", "думба", "azizon", "hayrat"),
    ),
    ("drinks", "Ichimliklar", "Напитки", ("напит", "лимонад", "дюшес", "мохито", "базилик", "кофе")),
    ("snacks", "Gazaklar va muzlatilgan", "Снеки и заморозка", ("чипсы", "картофель фри")),
    (
        "cheese",
        "Pishloqlar",
        "Сыры",
        (
            "сыр",
            "моцарелла",
            "брынза",
            "фетакса",
            "чечил",
            "cream cheese",
            "фрико",
            "дилбах",
            "тамим",
            "челак",
            "топ ",
            "лабне",
            "сырок",
        ),
    ),
    ("dairy", "Sut mahsulotlari", "Молочные продукты", ()),
]

#: Do'konda toifalar tartibi (aniqlash tartibidan farq qiladi)
DISPLAY_ORDER = ["dairy", "cheese", "sausage", "drinks", "snacks", "cakes", "other"]

#: Nomda uchrasa — brend (ustunlik bilan)
NAME_BRANDS = {
    "azizon": "Azizon",
    "hayrat": "Hayrat",
    "golden max": "Golden Max",
    "frico": "Frico",
    "gunaydin": "Gunaydin",
    "peynur": "Peynur",
    "al-safi": "Al-Safi",
    "alsafi": "Al-Safi",
}
#: Eksport "Категория" ustunidagi brendlar
GROUP_BRANDS = {
    "ДОБРОЕ": "Доброе",
    "АК-СУТ": "Ак-Сут",
    "AL-SAFI": "Al-Safi",
    "BNF": "Al-Safi",
    "MELEK": "Melek",
    "Cream CHEESE": "Cream Cheese",
    "Белая река": "Белая река",
}


@dataclass
class ImportStats:
    created: int = 0
    updated: int = 0
    categories: dict[str, int] = field(default_factory=dict)


def classify(name: str, group: str) -> str:
    hay = f"{name} {group}".lower()
    for key, _, _, words in CATEGORY_RULES:
        if not words or any(w in hay for w in words):
            return key
    return "dairy"


def detect_brand(name: str, group: str) -> str | None:
    low = name.lower()
    for word, brand in NAME_BRANDS.items():
        if word in low:
            return brand
    return GROUP_BRANDS.get(group)


def _barcode(raw: str) -> str | None:
    raw = raw.strip()
    if not raw:
        return None
    try:
        codes = json.loads(raw)
        return str(codes[0]) if codes else None
    except (json.JSONDecodeError, IndexError):
        return raw[:64]


def _decimal(raw: str) -> Decimal | None:
    try:
        v = Decimal(raw.replace(",", "."))
    except (InvalidOperation, AttributeError):
        return None
    return v if v > 0 else None


async def import_csv(session: AsyncSession, tenant: Tenant, path: str | Path) -> ImportStats:
    stats = ImportStats()

    cats: dict[str, Category] = {}
    existing_cats = {
        c.name_ru: c for c in await session.scalars(select(Category).where(Category.tenant_id == tenant.id))
    }
    for key, uz, ru, _ in CATEGORY_RULES:
        cat = existing_cats.get(ru)
        if cat is None:
            cat = Category(tenant_id=tenant.id, name_uz=uz, name_ru=ru, sort=DISPLAY_ORDER.index(key) * 10)
            session.add(cat)
        cats[key] = cat

    brands = {b.name: b for b in await session.scalars(select(Brand).where(Brand.tenant_id == tenant.id))}
    products = {
        p.external_id: p
        for p in await session.scalars(
            select(Product).where(Product.tenant_id == tenant.id, Product.external_id.is_not(None))
        )
    }
    await session.flush()

    with open(path, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            ext_id = row["ID"].strip()
            name = " ".join(row["Название"].split())
            group = row["Категория"].strip()
            if not ext_id or not name:
                continue

            key = classify(name, group)
            stats.categories[key] = stats.categories.get(key, 0) + 1

            brand = None
            if brand_name := detect_brand(name, group):
                brand = brands.get(brand_name)
                if brand is None:
                    brand = Brand(tenant_id=tenant.id, name=brand_name)
                    session.add(brand)
                    await session.flush()
                    brands[brand_name] = brand

            low = name.lower()
            values = dict(
                category_id=cats[key].id,
                brand_id=brand.id if brand else None,
                name_ru=name,
                barcode=_barcode(row.get("Штрих-код", "")),
                unit=Unit.KG if (", кг" in low or "(кг)" in low) else Unit.PCS,
                pack_size=max(1, int(_decimal(row.get("Кол-во товаров в блоке", "")) or 1)),
                weight_kg=_decimal(row.get("Вес", "")),
            )
            product = products.get(ext_id)
            if product is None:
                session.add(
                    Product(
                        tenant_id=tenant.id,
                        external_id=ext_id,
                        name_uz=name,
                        show_in_shop=key != "other",
                        **values,
                    )
                )
                stats.created += 1
            else:
                for k, v in values.items():
                    setattr(product, k, v)
                stats.updated += 1

    await session.flush()
    return stats
