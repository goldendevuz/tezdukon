"""Bot matnlari (o'zbek / rus)."""

TEXTS: dict[str, dict[str, str]] = {
    "welcome": {
        "uz": "👋 Assalomu alaykum! <b>{shop}</b> do'koniga xush kelibsiz.\n\n"
        "Mahsulot tanlang, savatga qo'shing va buyurtma bering — hammasi shu yerda 👇",
        "ru": "👋 Здравствуйте! Добро пожаловать в <b>{shop}</b>.\n\n"
        "Выбирайте товары, добавляйте в корзину и заказывайте — всё прямо здесь 👇",
    },
    "booking_reminder": {
        "uz": "⏰ <b>{shop}</b>: navbatingizga oz qoldi.\n🕒 {time} · {service}\n✂️ {barber}",
        "ru": "⏰ <b>{shop}</b>: скоро ваша запись.\n🕒 {time} · {service}\n✂️ {barber}",
    },
    "booking_invoice": {
        "uz": "🧾 <b>{shop}</b>: hisob\n✂️ {service} · {barber}\n💰 <b>{amount} so'm</b>\nRahmat!",
        "ru": "🧾 <b>{shop}</b>: счёт\n✂️ {service} · {barber}\n💰 <b>{amount} сум</b>\nСпасибо!",
    },
    "open_shop": {"uz": "🛍 Do'konni ochish", "ru": "🛍 Открыть магазин"},
    "menu": {"uz": "Do'kon", "ru": "Магазин"},
    "receipt_saved": {
        "uz": "✅ Chek qabul qilindi (buyurtma #{number}). Tez orada tekshiramiz.",
        "ru": "✅ Чек получен (заказ #{number}). Скоро проверим.",
    },
    "receipt_no_order": {
        "uz": "Kartaga to'lov kutilayotgan buyurtma topilmadi.",
        "ru": "Не найден заказ, ожидающий оплаты картой.",
    },
    "staff_linked": {
        "uz": "✅ Hisobingiz bog'landi. Endi buyurtmalar haqida xabar olasiz.",
        "ru": "✅ Аккаунт привязан. Теперь вы будете получать уведомления о заказах.",
    },
    "staff_link_bad": {
        "uz": "Havola eskirgan yoki noto'g'ri. Panelda yangisini oling.",
        "ru": "Ссылка устарела или неверна. Получите новую в панели.",
    },
    "status_new": {
        "uz": "🧾 Buyurtma #{number} qabul qilindi. Jami: {total} so'm.",
        "ru": "🧾 Заказ #{number} принят. Итого: {total} сум.",
    },
    "status_confirmed": {
        "uz": "👍 Buyurtma #{number} tasdiqlandi va tayyorlanmoqda.",
        "ru": "👍 Заказ #{number} подтверждён и собирается.",
    },
    "status_delivering": {
        "uz": "🚚 Buyurtma #{number} yo'lda.",
        "ru": "🚚 Заказ #{number} в пути.",
    },
    "status_delivered": {
        "uz": "✅ Buyurtma #{number} yetkazildi. Rahmat!",
        "ru": "✅ Заказ #{number} доставлен. Спасибо!",
    },
    "status_cancelled": {
        "uz": "❌ Buyurtma #{number} bekor qilindi.",
        "ru": "❌ Заказ #{number} отменён.",
    },
    "delivery_fee": {
        "uz": "🛵 Buyurtma #{number}: yetkazib berish {fee} so'm. Yangi jami: {total} so'm.",
        "ru": "🛵 Заказ #{number}: доставка {fee} сум. Новый итог: {total} сум.",
    },
    "ai_intro": {
        "uz": "🤖 Men «{shop}» do'konining AI yordamchisiman va xato qilishim mumkin. "
        "Javob tayyorlash uchun yozganlaringiz AI xizmatiga yuboriladi.",
        "ru": "🤖 Я ИИ-помощник магазина «{shop}» и могу ошибаться. "
        "Чтобы подготовить ответ, ваши сообщения передаются ИИ-сервису.",
    },
    "ai_limit": {
        "uz": "Bugungi AI javoblari chegarasiga yetdik. Mahsulot va narxlarni do'kon tugmasi orqali ko'ring.",
        "ru": "Лимит ответов ИИ на сегодня исчерпан. Товары и цены смотрите по кнопке магазина.",
    },
    "ai_unavailable": {
        "uz": "Hozir javob bera olmayapman. Mahsulot va narxlarni do'kon tugmasi orqali ko'ring.",
        "ru": "Сейчас не могу ответить. Товары и цены смотрите по кнопке магазина.",
    },
    "ai_found": {"uz": "Katalogdan topilganlar:", "ru": "Нашлось в каталоге:"},
    "ai_price": {"uz": "• {name} — {price} so'm", "ru": "• {name} — {price} сум"},
    "ai_price_kg": {"uz": "• {name} — {price} so'm / kg", "ru": "• {name} — {price} сум / кг"},
    "pay_online": {
        "uz": "\n\n🌐 To'lov uchun do'konni ochib, «Buyurtmalarim» bo'limida «To'lash» tugmasini bosing.",
        "ru": "\n\n🌐 Чтобы оплатить, откройте магазин и нажмите «Оплатить» в разделе «Мои заказы».",
    },
    "paid_online": {
        "uz": "✅ Buyurtma #{number}: {total} so'm to'lovingiz qabul qilindi.",
        "ru": "✅ Заказ #{number}: оплата {total} сум получена.",
    },
    "pay_by_card": {
        "uz": "\n\n💳 To'lov: <code>{card}</code> ({holder}) kartasiga {total} so'm o'tkazing "
        "va chek suratini shu yerga yuboring.",
        "ru": "\n\n💳 Оплата: переведите {total} сум на карту <code>{card}</code> ({holder}) "
        "и отправьте сюда фото чека.",
    },
}


def t(key: str, locale: str, **kw) -> str:
    variants = TEXTS[key]
    return variants.get(locale, variants["uz"]).format(**kw)


def money(value: int) -> str:
    return f"{value:,}".replace(",", " ")
