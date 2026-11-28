<p align="center"><img src="frontend/public/logo.svg" width="72" alt="Tezdukon"></p>
<h1 align="center">Tezdukon</h1>
<p align="center"><b>Do‘koningiz Telegramda.</b><br>
Multi-tenant SaaS: har bir biznes o'z Telegram boti va Mini App do'koniga ega; ombor, buyurtma, yetkazib berish va xodimlar — bitta web panelda.</p>

---

## Tarkib

| Qism | Manzil | Kim uchun |
|---|---|---|
| Landing (SEO) | `tezdukon.uz/` | Potensial mijozlar (bizneslar) |
| Web panel (offline ham ishlaydi) | `tezdukon.uz/panel/` | Tenant xodimlari: egasi, operator, omborchi, kassir, kuryer |
| Mini App | `tezdukon.uz/app/?t=<slug>` | B2C xaridorlar — tenant boti ichida ochiladi |
| API | `tezdukon.uz/api/` | Panel va Mini App |
| Telegram webhook | `tezdukon.uz/tg/<slug>` | Har tenant boti |

**Stack:** FastAPI · SQLAlchemy 2 (async) · PostgreSQL · Alembic · aiogram 3 · React 19 · Vite · Tailwind 4 · TanStack Query · i18next (uz/ru) · Docker Compose · GitHub Actions.

```
backend/    FastAPI ilova, Telegram bot, migratsiyalar, testlar
frontend/   landing + panel + Mini App (bitta Vite loyiha, uch kirish nuqtasi)
desktop/    Windows ilova (Tauri 2)
docs/       brend, roadmap, offline rejim
```

## Lokal ishga tushirish

Kerak: Docker, [uv](https://docs.astral.sh/uv/), Node 20.19+.

```bash
cp .env.example .env              # SECRET_KEY'ni almashtiring
docker compose up -d postgres     # Postgres → localhost:5433

cd backend
uv sync
uv run alembic upgrade head
uv run python -m app.cli create-tenant azizon "Azizon Qo'qon" --owner-phone +998901234567 --owner-password demo1234
uv run python -m app.cli import-catalog azizon data/catalog_azizon_quqon.csv
uv run uvicorn app.main:app --reload --port 8000

cd ../frontend
npm install
npm run dev                       # http://localhost:5173  (API_URL=... bilan proxy manzilini o'zgartirish mumkin)
```

Panel: http://localhost:5173/panel/ — demo egasi telefoni va paroli bilan kiring.

### Telegram bot

```bash
# Tenant botini ulash (webhook PUBLIC_URL'ga o'rnatiladi, HTTPS shart)
uv run python -m app.cli set-bot azizon <BOT_TOKEN>
# Lokal sinov — webhooksiz:
uv run python -m app.cli set-bot azizon <BOT_TOKEN> --no-webhook
uv run python -m app.cli polling azizon
# Tezdukon platforma boti profili (nom, About, Description — uz/ru)
uv run python -m app.cli setup-platform-bot
```

Mini App faqat HTTPS orqali ochiladi. Lokal sinov uchun tunnel kerak (masalan, `cloudflared tunnel --url http://localhost:5173`) va `PUBLIC_URL` shu manzilga o'rnatiladi.

### AI sotuvchi (sinov bosqichi)

Do'kon botiga yozilgan savolga AI katalog bo'yicha javob beradi: mahsulot, narx, mavjudlik. Buyurtma Mini App orqali beriladi.

```bash
uv run python -m app.cli ai-seller azizon on   # standart holatda o'chiq
```

- `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` kerak (OpenAI bilan mos, tool chaqiruvini qo'llaydigan API).
- Yoqilgan do'konda mijoz yozgan matn AI provayderga yuboriladi; telefon va karta raqamlari niqoblanadi, ism va Telegram ID yuborilmaydi. Birinchi javobda mijoz bundan xabardor qilinadi.
- Javobdagi summalar katalog bilan tekshiriladi. Kunlik chegaralar: `AI_DAILY_LIMIT_PER_TENANT`, `AI_DAILY_LIMIT_PER_USER`.

## Testlar va sifat

```bash
cd backend && uv run ruff check . && uv run ruff format --check . && uv run pytest
cd frontend && npm run build      # tsc + vite build
```

CI (`.github/workflows/ci.yml`) har push'da backend testlarini (Postgres bilan), migratsiyalarni, frontend build'ni va Docker image'larni tekshiradi.

## Production

```bash
docker compose --profile full up -d --build
```

`web` (nginx) statik fayllarni beradi va `/api`, `/tg` so'rovlarini `backend`'ga yo'naltiradi; backend ishga tushganda migratsiyalar avtomatik qo'llanadi. TLS — tashqi reverse-proxy yoki Caddy/Traefik orqali (`*.tezdukon.uz` wildcard sertifikati subdomenlar uchun).

`ENV=prod` bo'lsa, ilova kuchsiz `SECRET_KEY` bilan ishga tushmaydi.

## Arxitektura qoidalari

- **Tenant izolyatsiyasi:** har domen jadvalida `tenant_id`; har so'rov `ctx.tenant.id` bilan filtrlanadi. Testlar (`test_tenant_isolation`) buni tekshiradi.
- **Ombor:** `StockMovement` — faqat qo'shiladigan jurnal; qoldiq (`StockLevel`) faqat `services/inventory.apply_movement` orqali, qatorni qulflab o'zgartiriladi.
- **Buyurtma:** tasdiqlanganda ombordan chiqariladi, tasdiqlangan buyurtma bekor qilinsa qaytariladi. Narx va nom buyurtma satrida saqlanadi.
- **Pul:** butun so'mda (`BigInteger`). Miqdor — `Numeric(12,3)` (kg uchun).
- **Mini App auth:** Telegram `initData` HMAC bilan tenant boti tokeni orqali tekshiriladi.

- **Offline:** panel amallari qurilmada navbatga tushadi va takrorsiz yuboriladi — [docs/OFFLINE.md](docs/OFFLINE.md).

Batafsil: [docs/ROADMAP.md](docs/ROADMAP.md), [docs/BRAND.md](docs/BRAND.md).
