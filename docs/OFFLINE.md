# Offline rejim va Windows ilova

Panel internet uzilganda ham ishlaydi: Windows ilovasida, Android va iOS brauzerida
(yoki «Bosh ekranga qo'shish» bilan o'rnatilgan holda).

## Nima oflaynda ishlaydi

| Amal | Oflaynda |
|---|---|
| Panelni ochish, buyurtmalar, mahsulotlar, ombor, vazifalarni ko'rish | Oxirgi saqlangan ma'lumot bilan |
| Yangi buyurtma (operator) | Navbatga tushadi, raqamni server beradi |
| Buyurtma holati, to'lov olindi | Navbatga tushadi |
| Ombor: kirim, hisobdan chiqarish, inventarizatsiya | Navbatga tushadi |
| Keldim / Ketdim | Navbatga tushadi, davomatda «Offline qayd etilgan» |
| Narx, mahsulot, xodim, ish haqi, sozlamalar, kuryer biriktirish | Internet kerak |
| Hisobot va ish haqi | Internet kerak (qurilmada saqlanmaydi) |
| Birinchi kirish | Internet kerak |

Mini App (mijoz buyurtmasi) va Telegram xabarlari internetsiz ishlamaydi.

**iOS:** Safari'da uzoq ishlatilmagan sayt ma'lumotini tizim o'chirishi mumkin —
panelni «Ulashish → Bosh ekranga qo'shish» orqali o'rnating.

## Qanday ishlaydi

- `frontend/sw/panel-sw.js` — ilova qobig'i qurilmada; `/api` keshlanmaydi.
- `panel/offline/cache.ts` — so'rov keshi IndexedDB'da, xodim bo'yicha; chiqishda o'chadi.
- `panel/offline/outbox.ts` — navbat. Har amalda `Idempotency-Key` (UUIDv7),
  `X-Occurred-At`, `X-Sent-At`. Yuborilmagan amallar chiqishda ham saqlanadi.
- `backend/app/services/operations.py` — kalit amal bilan bitta tranzaksiyada
  yoziladi: qayta yuborish ikkinchi buyurtma yoki kirim yaratmaydi.
- Amal vaqti qurilma soatiga bog'liq emas: server amal navbatda qancha turganini
  hisoblaydi. 14 kundan eski amal faqat xodim tasdig'i bilan, hozirgi vaqtda yoziladi.
- Inventarizatsiya sanalgan paytga nisbatan hisoblanadi — oradagi sotuv yo'qolmaydi.
- Ziddiyat (narx o'zgargan, qoldiq yetmaydi, holat boshqacha) jim hal qilinmaydi:
  panel tepasida ko'rinadi, xodim qayta yuboradi yoki o'chiradi.

### Ma'lum cheklovlar

- Oflaynda yaratilgan buyurtmani serverga yetmaguncha tasdiqlab bo'lmaydi.
- Ikki qurilma oflayn bo'lsa va inventarizatsiyadan **oldingi** harakat undan
  **keyin** yetib kelsa, sanalgan qoldiqni qayta tekshiring.
- Qurilmadagi ma'lumot shifrlanmaydi — umumiy kompyuterda ish tugagach «Chiqish» bosing.

## Windows ilova

`desktop/` — Tauri 2. Oyna `https://tezdukon.uz/panel/` ni ochadi, shuning uchun
sayt yangilansa ilovani qayta o'rnatish shart emas, offline imkoniyati esa
saytdagi versiyadan keladi (avval server deploy qilingan bo'lishi kerak).

### Reliz chiqarish

```bash
git tag desktop-v0.1.0-beta.1
git push origin desktop-v0.1.0-beta.1
```

GitHub Actions (`desktop.yml`) o'rnatuvchini yig'ib, **pre-release** sifatida chiqaradi.
Birinchi haqiqiy mijoz to'lovigacha relizlar beta bo'lib qoladi; stable'ga faqat loyiha
egasining qarori bilan, Windows'dagi to'liq sinovdan keyin o'tkaziladi.

Repo yopiq bo'lsa, relizni faqat repo a'zolari yuklab oladi — mijozlarga
o'rnatuvchini alohida tarqatish kerak. O'rnatuvchi hozircha raqamli imzosiz.

### Qo'lda sinov ro'yxati

1. O'rnatish va birinchi kirish.
2. Internetni uzib ilovani yopib ochish — buyurtmalar ko'rinadi.
3. Oflaynda buyurtma, holat, ombor, «Keldim»; internetni yoqib serverda tekshirish.
4. Xarita va telefon havolalari tashqi dasturda ochiladi.
5. Chek surati ochiladi, CSV yuklab olinadi va yuklanadi.
6. Ilovani o'chirish (uninstall).
