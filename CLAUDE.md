# Tezdukon

Multi-tenant SaaS: Telegram bot + Mini App do'kon + ombor/buyurtma/yetkazib berish web paneli. Brend: Tezdukon, domen tezdukon.uz. Birinchi tenant — Qo'qondagi diler (Azizon, Al-Safi, Melek, Cream Cheese...).

## Buyruqlar
- Postgres: `docker compose up -d postgres` (localhost:5433)
- Backend (`backend/`): `uv sync`, `uv run alembic upgrade head`, `uv run uvicorn app.main:app --reload`
- Tekshiruv: `uv run ruff check . && uv run ruff format --check . && uv run pytest` (testlar `tezdukon_test` bazasini o'zi yaratadi)
- Migratsiya: `uv run alembic revision --autogenerate -m "..."`, keyin faylni ko'zdan kechiring
- Frontend (`frontend/`): `npm run dev` (proxy `API_URL`, standart :8000), `npm run build` (tsc + vite)
- CLI: `uv run python -m app.cli --help` (create-tenant, set-bot, import-catalog, polling, setup-platform-bot)

## Qoidalar
- Kod har doim production/SEO/GitHub-ready: testlar, lint, CI yashil, maxfiy ma'lumot faqat `.env`'da (commit qilinmaydi).
- Barcha identifikatorlar UUIDv7 (`app/core/ids.py`); ketma-ket raqamli id qo'shilmaydi.
- Har domen so'rovi `tenant_id` bilan filtrlanadi; yangi endpoint uchun tenant izolyatsiyasi testi yoziladi.
- Qoldiq faqat `services/inventory.apply_movement` orqali o'zgaradi.
- Pul — butun so'm (int). Miqdor — Decimal.
- Barcha UI matnlari `frontend/src/locales/{uz,ru}.ts` da — ikkala tilga birdaniga qo'shiladi.
- Panel — Tezdukon brendi (binafsha #6849E4 → moviy #1784BC, Manrope). Mini App — marketplace uslubidagi vitrina, o'z palitrasi (`--mx-*`), Telegram'dan faqat yorug'/qorong'i rejim.
- Izohlar va hujjatlar o'zbek tilida.
