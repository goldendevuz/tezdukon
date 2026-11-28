# Tezdukon — roadmap

## ✅ v0.1 (shu branch)
- Multi-tenant model: tenant (o'z boti bilan), ko'p rolli xodimlar, B2C mijozlar
- Katalog: toifa, brend, mahsulot, kg/dona, narx; DoctorSales CSV importi (297 SKU)
- Ombor: kirim (tannarx, yaroqlilik muddati), hisobdan chiqarish, inventarizatsiya, harakatlar jurnali
- Buyurtma: Mini App → tasdiqlash (ombordan chiqarish) → kuryer → yetkazildi / bekor (qaytarish)
- To'lov: naqd yoki kartaga o'tkazma; chek surati botga → panelda ko'rish va tasdiqlash
- Bot: ko'p tenantli webhook, bildirishnomalar (xodim, mijoz, kuryer), xodimni deep-link orqali bog'lash
- Panel: bosh sahifa, buyurtmalar, mahsulotlar (narxni joyida tahrirlash), ombor, xodimlar, sozlamalar; uz/ru, yorug'/qorong'i mavzu, mobil
- Landing: SEO meta, OG rasm, JSON-LD, sitemap, robots

## v0.2 — dadamning biznesida ishga tushirish (pilot)
- [x] Server + domen + HTTPS (tezdukon.uz, Cloudflare tunnel, CI/CD)
- [ ] `@AzizonQuqonBot` tokenini ulash (hozircha `@tezdukon_bot` Azizon do'konini ochadi)
- [ ] Barcha mahsulotlarga narx; boshlang'ich inventarizatsiya
- [x] Mahsulot rasmlari (yuklash, WebP, EXIF tozalash; keyin S3)
- [ ] Mahsulot nomlarining o'zbekcha tarjimasi (AI yordamida, keyin qo'lda tekshiriladi)
- [x] Operator panelda telefon orqali buyurtma kiritadi
- [x] Kuryer uchun mobil ko'rinish: "Yetkazishlarim", Yandex Xarita, naqd pul; kuryer huquqlari cheklangan
- [ ] Sentry, zaxira nusxalar (pg_dump), uptime monitoring

## v0.3 — xodimlar (HR) va yo'riqnoma
- [x] **Vazifalar** bo'limi: har xodim kirganda o'z ishini va uni qanday bajarishni (uz/ru qadamlar, maslahatlar) ko'radi. Shablonlar kodda (`services/tasks.py`) — yangi mijozlar uchun qayta ishlatiladi; bajarilganlari o'chmaydi (arxiv, qayta ochish), progress avtomatik
- [x] Omborni to'ldirishga yordam: **Tez kiritish** jadvali (Enter bilan keyingi qator, toifalar bo'yicha progress, qoralama saqlanadi), CSV shablon/yuklash, yordamchilarni tayinlash, ommabop `POST /stock/bulk` (bitta tranzaksiya)
- [x] Backend: davomat (kelish/ketish), ish haqi (oklad + kuryer KPI + mukofot/jarima/avans/to'lov), xarajatlar, kunlik hisobot
- [x] Interfeys: «Keldim/Ketdim» kartasi, davomat jadvali (administrator katakni bosib tuzatadi), ish haqi (oklad + KPI + mukofot/jarima/avans/to'lov, xodim faqat o'zini ko'radi), xarajat kiritish va kunlik hisobot, xodim shaklida ish haqi shartlari, Sozlamalarda ish kunlari normasi
- [ ] Bot orqali kelish/ketish (Telegram)

## Offline va Windows ilova
- [x] Panel PWA: internetsiz ochiladi, ma'lumot qurilmada
- [x] Offline navbat (buyurtma, holat, to'lov, ombor, davomat) — takrorsiz yuboriladi
- [ ] Windows ilova: beta (pre-release); stable — haqiqiy mijoz to'lovi va to'liq sinovdan keyin

## v0.4 — ombor chuqurlashadi
- [ ] Lotlar va FEFO (avval muddati yaqinlashgan chiqadi), muddat ogohlantirishi
- [ ] Kam qoldiq chegarasi, "necha kunga yetadi" (sotuv tezligidan), qayta buyurtma ro'yxati
- [ ] Yetkazib beruvchilar va xarid buyurtmalari
- [ ] Inventarizatsiya hisobotlari (kamomad/ortiqcha, tannarx bo'yicha)
- [ ] Shtrix-kod skaneri (USB va telefon kamerasi)

## v0.5 — POS
- [ ] Kassa ekrani: tez qidiruv, shtrix-kod, aralash to'lov, qaytim
- [ ] Kassa sotuvi offline navbatda (panel navbati tayyor — «Offline va Windows ilova»)
- [ ] Qaytarishni alohida manfiy chek sifatida yozish (asl chek o'zgarmaydi), kassa smenasi
- [ ] 80 mm termal chek

## Keyingi bosqich — sotuv va o'sish (2026-11-28 da tasdiqlangan)
Raqobatchi tahlilidan olingan g'oyalar, tartib — ustuvorlik bo'yicha.

**Shoshilinch — veb-vitrina:**
- [x] Brauzerdagi do'kon `tezdukon.uz/s/<slug>`: katalog, savat, Telegramsiz buyurtma (Sozlamalardan yoqiladi, soxta buyurtmalardan chegara bilan)
- [ ] SEO: qidiruv tizimlari uchun indekslanadigan mahsulot sahifalari va sitemap
- [x] `<slug>.tezdukon.uz` subdomenlari (nginx tayyor; Cloudflare wildcard)
- [x] O'z kassasi yo'q do'kon uchun Tezdukon kassasi (egasi yoqadi; `app.cli payouts` / `payout`)
- [ ] Keyinchalik: Tezdukon kassasi faqat boshlang'ich qulaylik — muddat o'tgach o'z kassasini ulamagan do'konda onlayn to'lov nofaol bo'ladi (muddat va ogohlantirish kelishiladi; yig'ilgan pul o'tkazib berilishi shart)

1. [x] O'zi ro'yxatdan o'tish (/panel/register) va moderatsiya: tasdiqlash / sabab bilan rad etish / bloklash (platforma botida yoki `app.cli moderate`). [ ] Telefonni bot orqali tasdiqlash
2. [x] Xaridor uchun onlayn to'lov: har do'kon o'z inPAY kassasini ulaydi (Sozlamalar), to'lov avtomatik tasdiqlanadi; haqiqiy to'lov hali sinalmagan. To'g'ridan-to'g'ri Click/Payme — YaTT ochilgach
3. [ ] AI sotuvchi: buyurtma qoralamasi, to'lov havolasi, operatorga o'tkazish, panelda suhbatlar (1-bosqich — katalog bo'yicha javob — tayyor, standart o'chiq)
4. [ ] Excel'dan oson import va «mahsulotlarni o'zimiz ko'chirib beramiz» xizmati
5. [ ] Panelda «Mijozlar» bo'limi: xaridlar tarixi va segmentlar (yangi, doimiy, yo'qolayotgan)
6. [ ] Chegirma va promokod
7. [ ] Botdan xabar tarqatish (roziligi bor mijozlarga, bekor qilish imkoniyati bilan) va tashlab ketilgan savat eslatmasi
8. [ ] Egasiga kechki hisobot va sotilmayotgan tovarlar ro'yxati
9. [ ] Analitika sahifasi: aylanma va buyurtmalar grafigi (7 / 30 / 90 kun, oldingi davr bilan solishtirish), o'rtacha chek, savdo voronkasi (ko'rish → savat → xarid), mahsulot bo'yicha ko'rsatkichlar, eksport

Chegaralar: marketpleys va ijtimoiy tarmoqlar hozircha ulanmaydi. CRM / hisob tizimlari (SalesDoc tayyor; 1C, Billz, MoySklad, amoCRM, Bitrix) faqat mijoz ehtiyojiga qarab qo'shiladi.

## v1.0 — SaaS (startup)
- [ ] Tarif rejalar, bepul sinov, obuna to'lovi («Biznes» 199 000 so'm, 30 kun sinov, yillik 2 oy bepul; inPAY orqali to'lov panelda va botda tayyor; 2026-11-28 da yoqildi, haqiqiy to'lov hali sinalmagan; muddat tugasa hozircha faqat ogohlantiriladi)
- [x] AI: mahsulot nomlari tarjimasi va tavsifi (panel → Mahsulotlar, tasdiqlash bilan)
- [ ] Menyu (kafe/restoran) va bron rejimlari
- [ ] Mobil ilovalar (Capacitor yoki Tauri mobile) — React kodi qayta ishlatiladi; Windows ilova alohida bo'limda
- [ ] Soliq: fiskal chek / ESF integratsiyasi

## UX g'oyalari manbasi
Puter `inventory`, `pos`, `crm` namunalari: FEFO lotlar, kunlik sotuv tezligi, take-out savat, offline outbox, hold/resume, Cmd+K qidiruv, saqlangan filtrlar.
