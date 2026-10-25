# Tezdukon — nomlar, domenlar va matnlar

> Username va domenlarning bandligini ro'yxatdan o'tkazishdan oldin tekshiring: botlar — @BotFather'da, kanal va username'lar — `t.me/<username>`, domenlar — cctld.uz va Namecheap'da.
> Telegram cheklovlari: username 5–32 belgi (bot username'i `bot` bilan tugashi shart), bot **About** ≤ 120 belgi, bot **Description** ≤ 512 belgi, kanal tavsifi ≤ 255 belgi.

## Domenlar

| Maqsad | Domen | Qayerdan | Izoh |
|---|---|---|---|
| Asosiy (SEO, landing, panel, Mini App) | **tezdukon.uz** | .uz registrator | Hamma narsa shu domenda |
| Himoya + xalqaro | tezdukon.com | Namecheap | 301 orqali tezdukon.uz'ga yo'naltiriladi |
| Ixtiyoriy, arzon | tezdukon.shop / tezdukon.store | Namecheap | Faqat brendni boshqalar egallab olmasligi uchun |

Subdomenlar: `azizon.tezdukon.uz` — har tenantning ochiq vitrinasi (wildcard DNS va SSL bilan, keyingi bosqichda). `api.` alohida domen kerak emas — API asosiy domenning `/api` yo'lida ishlaydi.

## Qidiruvda ko'rinishi (SEO)

- **Title (uz):** `Tezdukon — Telegramda do‘kon va menyu 5 daqiqada` (47 belgi)
- **Meta description (uz, 137 belgi):** `Kodsiz Telegram bot va Mini App: katalog, savat, buyurtma va Click orqali to‘lov. AI mahsulot ta’riflarini yozadi. Bepul sinab ko‘ring.`
- **Title (ru):** `Tezdukon — магазин и меню в Telegram за 5 минут`
- **Meta description (ru):** `Telegram-бот и Mini App без кода: каталог, корзина, заказы и оплата через Click. AI пишет описания товаров. Попробуйте бесплатно.`
- **Logo:** `frontend/public/logo.svg`, favicon'lar, `og.png` (1200×630). Google'da logo chiqishi uchun `Organization` JSON-LD `index.html`'da bor.

> Eslatma: Click to'lovi va AI ta'riflar hali yozilmagan (roadmap'da). Landing'da ular "tez orada" deb ko'rsatiladi. Ishga tushirishdan oldin yo shu funksiyalarni yozamiz, yo matnni o'zgartiramiz — aks holda va'da haqiqatga mos kelmaydi.

## GitHub

- Repo: **`tezdukon`** (private monorepo — backend, frontend, bot, infra, docs).
- Hozirgi repo `univeluz/eltir` → GitHub Settings → Rename → `tezdukon`. Eski havolalar avtomatik yo'naltiriladi.
- Repo tavsifi: `Tezdukon — Telegram do‘kon, ombor, buyurtma va yetkazib berish platformasi (multi-tenant SaaS)`
- Topics: `telegram-mini-app`, `fastapi`, `react`, `saas`, `inventory`, `pos`, `uzbekistan`

## Telegram

### Platforma boti — `@tez_dukon_bot`
Muqobillari: `@tezdukon_bot`, `@TezdukonUzBot`. Vazifasi: biznes egalari ro'yxatdan o'tadi, o'z do'konini ochadi va bildirishnoma oladi.

- **Name:** `Tezdukon — Telegramda do‘kon`
- **About (uz, 120 belgigacha):**
  `Telegramda do‘kon, menyu va bron — 5 daqiqada. Kodsiz. tezdukon.uz`
- **About (ru):**
  `Магазин, меню и бронь в Telegram за 5 минут. Без кода. tezdukon.uz`
- **Description (uz):**
  ```
  Tezdukon — biznesingiz uchun Telegram do‘kon.

  ✅ Katalog, savat va buyurtmalar Mini App ichida
  ✅ Ombor qoldig‘i, xodimlar va yetkazib berish — bitta panelda
  ✅ O‘zbek va rus tillarida
  ✅ Kod yozish shart emas — 5 daqiqada ishga tushadi

  Boshlash uchun /start bosing.
  ```
- **Description (ru):**
  ```
  Tezdukon — магазин в Telegram для вашего бизнеса.

  ✅ Каталог, корзина и заказы в Mini App
  ✅ Склад, сотрудники и доставка — в одной панели
  ✅ На узбекском и русском
  ✅ Без программирования — запуск за 5 минут

  Нажмите /start, чтобы начать.
  ```
- **Commands:** `start — Boshlash / Начать`, `help — Yordam / Помощь`, `lang — Til / Язык`

### Qo'llab-quvvatlash — `@TezdukonSupport`
Muqobili: `@tezdukon_support`. Avval oddiy Telegram akkaunt bo'ladi, keyin support bot (`@TezdukonSupportBot`).

- **Bio (uz/ru, 70 belgi):** `Tezdukon yordam xizmati · Служба поддержки · 9:00–21:00`

### Kanal — `@tezdukon`
Muqobillari: `@tezdukon_uz`, `@tezdukonuz`.

- **Nomi:** `Tezdukon`
- **Tavsif (uz):** `Telegramda do‘kon, menyu va bron — 5 daqiqada. Yangiliklar, qo‘llanmalar va mijozlar tajribasi. Sinab ko‘ring: @tez_dukon_bot · tezdukon.uz`
- **Tavsif (ru):** `Магазин, меню и бронь в Telegram за 5 минут. Новости, инструкции и кейсы клиентов. Попробовать: @tez_dukon_bot · tezdukon.uz`

### Tenant botlari
Har bir biznesning o'z boti bor, masalan `@AzizonQuqonBot`. Tezdukon boti ularning o'rnini bosmaydi. Tenant botlariga bitta qo'shimcha qator qo'shish tavsiya etiladi:
`Do‘kon Tezdukon’da ishlaydi · tezdukon.uz` — bu bepul marketing kanali.

## Brend

- Ranglar: binafsha `#6849E4` → moviy `#1784BC` gradienti, to'q fon `#0B0914`, och fon `#F4F3F8`.
- Shrift: **Manrope**. Brendbukdagi wordmark maxsus shriftda chizilgan; dizaynerdan wordmark'ning SVG faylini olish kerak.
- Shior: **Telegramda do‘kon, menyu va bron. 5 daqiqada.**
