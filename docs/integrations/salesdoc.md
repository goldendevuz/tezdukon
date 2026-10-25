# SalesDoc (yuni1) — mahsulotlarni o'qish

Manba: `salesdoc-api-doc-main/` (SalesDoc API V2). Ruxsat: **faqat `getProduct`** (read-only).

## Holat (2026-10-25)
- `https://yuni1.salesdoc.io/api/v2/` ga so'rov **HTTP 403** (nginx, sayt ildizida ham). So'rov API'ga yetmaydi.
- Ehtimoliy sabab: IP ruxsat ro'yxati yoki WAF. Kerak: serverning chiqish IP'sini (`188.245.70.100`) SalesDoc tomonida ruxsat etish yoki ruxsat etilgan tarmoqdan so'rov.
- Login/parol berilmagan; `login` metodi ishlatilmaydi. Token faqat `.env`'da saqlanishi kerak (repoda emas).

## Protokol
- Hamma so'rov: `POST https://yuni1.salesdoc.io/api/v2/` (hujjatga ko'ra GET emas, `method` body'da).
- Auth: `"auth": {"userId": "d0_67", "token": "<TOKEN>"}`.
- Mahsulotlar: `{"method":"getProduct","auth":{...},"params":{"limit":500,"page":N}}`; javob `result.product[]`, `pagination{limit,total,page}`.
- Filtr: `params.filter.products.code_1C` yoki `SD_id` massivi; `filter.trade` — savdo yo'nalishi.
- Tavsiflar: `description_uz` / `description_ru` alohida; `null` bo'lsa tizim o'zi almashtirmaydi (fallback — bizning ishimiz).

## Keyingi qadam
1. SalesDoc tomonida IP ruxsatini tasdiqlash.
2. Ruxsat berilgach: barcha sahifalarni (`limit` 500, `page` 1..N) o'qib, `backend/data/` ga import qilish (Tezdukon'ga `external_id` = SD_id).
