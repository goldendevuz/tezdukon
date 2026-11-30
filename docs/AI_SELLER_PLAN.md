# AI sotuvchi — reja

Maqsad: Tezdukon tenantlari uchun o'zbek/rus tilida mijoz bilan gaplashadigan, katalog bo'yicha javob beradigan va buyurtma yig'adigan AI yordamchi. Birinchi bosqich — Telegram bot; Instagram keyin.

## Cheklovlar (server)
- i5-6500, 4 yadro, 22 GB RAM, GPU yo'q → lokal LLM **yo'q**. Model — Claude API (Haiku sinfi), server faqat orkestratsiya va ma'lumot.
- Tenant izolyatsiyasi majburiy: har AI so'rovi faqat o'z `tenant_id` katalogini ko'radi (CLAUDE.md qoidasi).
- Qoldiq faqat `services/inventory.apply_movement` orqali o'zgaradi — AI ombor holatini **o'zgartirmaydi**, faqat buyurtma *qoralamasi* yaratadi.
- Pul — butun so'm; AI narxni o'zi to'qimaydi, faqat katalogdan oladi.

## Arxitektura
```
Mijoz (Telegram) → bot/handlers.py (matn xabari, buyruq emas)
   → services/ai_seller.py  (tenant sozlamasi + suhbat tarixi + tool-use loop)
        tools: search_products, get_product, check_stock, create_order_draft, handoff_to_human
   → Claude API (tool use)  → javob mijozga
   → buyurtma qoralamasi → mavjud services/orders.py → xodimga bildirishnoma (services/notify.py)
```
Tool'lar mavjud servislarni chaqiradi; yangi biznes-mantiq yozilmaydi.

## Bosqichlar

### 1-hafta — yadro
- `core/config.py`: `anthropic_api_key`, `ai_model`, `ai_daily_limit_per_tenant`.
- `models/ai.py` + alembic migratsiya: `ai_conversations` (tenant_id, tg_user_id, messages JSON, status), `ai_usage` (tenant_id, kun, tokenlar).
- `services/ai_seller.py`: system prompt (do'kon nomi, ish vaqti, yetkazib berish qoidalari, ohang), tool-use sikli, tarixni oxirgi N xabarga qirqish.
- Tool'lar: `search_products` (nom/toifa bo'yicha, uz/ru, translit), `get_product`, `check_stock`.
- Testlar: tenant izolyatsiyasi (A tenant B katalogini ko'rmaydi), narx faqat katalogdan.

### 2-hafta — buyurtma va handoff
- `create_order_draft`: mijoz tasdiqlagach mavjud buyurtma oqimiga (`services/orders.py`) "yangi" holatda tushadi; operator panelda tasdiqlaydi.
- `handoff_to_human`: AI bilmasa yoki mijoz g'azablansa → suhbat `handoff` holatiga o'tadi, xodimga xabar, AI shu suhbatda jim.
- Panel: **Suhbatlar** sahifasi (ro'yxat, tarix, qo'lda javob berish, AI'ni o'chirish/yoqish).
- Sozlamalar: AI yoqish/o'chirish, ohang, "AI ekanligini aytish" matni (uz/ru locales).

### 3-hafta — pilot va xavfsizlik
- Pilot: Azizon (Qo'qon) + 4–9 tanish biznes, bepul.
- Limitlar: kuniga tenant bo'yicha token/xabar chegarasi, spamga qarshi (mijoz bo'yicha rate limit).
- Prompt-injection himoyasi: mijoz matni har doim *data*; tool argumentlari validatsiya qilinadi; AI hech qachon narx/chegirma/qoldiqni o'zgartira olmaydi.
- Logging: har javob uchun tool chaqiruvlari saqlanadi (nizo bo'lsa tekshirish uchun). Maxfiy ma'lumotlar loglarda yo'q.
- Sifat tekshiruvi: 50 ta haqiqiy savoldan (uz lotin/kirill, rus, aralash, imlo xatosi) iborat to'plam; har prompt o'zgarishida qayta yuritiladi.

### 4-hafta+ — pul va o'sish
- Tarif: bepul sinov (50 suhbat) → oyiga 150–300 ming so'm (v1.0 "Tarif rejalar" bilan birlashadi), Click/Payme.
- Kunlik xulosa xodimga: nechta suhbat, nechta buyurtma, javobsiz qolganlar.
- Javobsiz mijozga eslatma (24 soatdan keyin, bir marta).
- Instagram DM (Meta API) — Telegram barqaror bo'lgach.

## Ochiq savollar (pilotdan oldin hal qilish)
1. Mijoz AI bilan gaplashayotganini bilishi kerakmi (tavsiya: ha, birinchi xabarda).
2. Oqilona API xarajat chegarasi: bitta suhbatga o'rtacha necha tokenga ruxsat.
3. Audio xabarlar (voice) 1-versiyada yo'q; kerak bo'lsa alohida bosqich.

## Tayyor deb hisoblash mezoni
- Pilot tenantda 1 hafta: mijoz savollarining ≥70% i xodimsiz javob oladi.
- Noto'g'ri narx/qoldiq haqida **nol** shikoyat.
- `ruff`, `pytest`, CI yashil; yangi endpoint/tool uchun tenant izolyatsiya testi bor.
