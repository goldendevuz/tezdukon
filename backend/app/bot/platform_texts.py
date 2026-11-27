"""Platforma boti matnlari (uz / ru / en)."""

TYPES = {
    "grocery": {"uz": "🥛 Oziq-ovqat", "ru": "🥛 Продукты", "en": "🥛 Groceries"},
    "electronics": {"uz": "📱 Elektronika", "ru": "📱 Электроника", "en": "📱 Electronics"},
    "cafe": {"uz": "🍕 Kafe yoki restoran", "ru": "🍕 Кафе или ресторан", "en": "🍕 Cafe or restaurant"},
    "clothes": {"uz": "👕 Kiyim", "ru": "👕 Одежда", "en": "👕 Clothing"},
    "other": {"uz": "🏪 Boshqa", "ru": "🏪 Другое", "en": "🏪 Other"},
}

TEXTS = {
    "uz": {
        "welcome": "👋 Assalomu alaykum! Bu <b>Tezdukon</b> — do'kon egalari uchun bot.\n\n"
        "Telegramda o'z do'koningiz, ombor va yetkazib berish — bitta panelda.\n\n"
        "Nimadan boshlaymiz? 👇",
        "apply": "🚀 Do'kon ochmoqchiman",
        "link": "🔐 Do'konim bor — hisobni ulash",
        "site": "🌐 Imkoniyatlar va tariflar",
        "help": "💬 Yordam",
        "channel": "📣 Yangiliklar",
        "panel": "📊 Panelni ochish",
        "refresh": "🔄 Yangilash",
        "logout": "🚪 Hisobni uzish",
        "share": "📱 Raqamimni ulashish",
        "ask_link": "Saytdagi hisobingizni topish uchun pastdagi tugma bilan telefon raqamingizni ulashing.",
        "own_contact": "Faqat o'zingizning raqamingizni tugma orqali ulashing.",
        "linked": "✅ Hisobingiz ulandi.",
        "not_found": "Bu raqamli hisob topilmadi. Do'kon egasi sizni panelda xodim sifatida qo'shsin "
        "yoki /start bosib ariza qoldiring.",
        "cabinet": "👤 <b>{name}</b>, kabinetingiz:",
        "card": "🏪 <b>{shop}</b>\n🧾 Bugungi buyurtmalar: {orders}\n🔔 Yangi: {new}",
        "revenue": "💰 Bugungi tushum: {sum} so'm",
        "ask_name": "Biznesingiz nomi qanday?\n\n(Bekor qilish: /cancel)",
        "ask_type": "Nima sotasiz?",
        "ask_city": "Qaysi shahar yoki tumandasiz?",
        "ask_phone": "Bog'lanish uchun telefon raqamingizni yuboring.",
        "bad_phone": "Raqamni to'liq yozing, masalan +998901234567.",
        "applied": "✅ Arizangiz qabul qilindi. Tez orada bog'lanamiz.",
        "cancelled": "Bekor qilindi. /start",
    },
    "ru": {
        "welcome": "👋 Здравствуйте! Это <b>Tezdukon</b> — бот для владельцев магазинов.\n\n"
        "Свой магазин в Telegram, склад и доставка — в одной панели.\n\n"
        "С чего начнём? 👇",
        "apply": "🚀 Хочу открыть магазин",
        "link": "🔐 У меня есть магазин — подключить аккаунт",
        "site": "🌐 Возможности и тарифы",
        "help": "💬 Помощь",
        "channel": "📣 Новости",
        "panel": "📊 Открыть панель",
        "refresh": "🔄 Обновить",
        "logout": "🚪 Отключить аккаунт",
        "share": "📱 Поделиться номером",
        "ask_link": "Чтобы найти ваш аккаунт на сайте, отправьте свой номер кнопкой ниже.",
        "own_contact": "Отправьте только свой номер с помощью кнопки.",
        "linked": "✅ Аккаунт подключён.",
        "not_found": "Аккаунт с этим номером не найден. Попросите владельца добавить вас в панели "
        "или нажмите /start и оставьте заявку.",
        "cabinet": "👤 <b>{name}</b>, ваш кабинет:",
        "card": "🏪 <b>{shop}</b>\n🧾 Заказов сегодня: {orders}\n🔔 Новых: {new}",
        "revenue": "💰 Выручка сегодня: {sum} сум",
        "ask_name": "Как называется ваш бизнес?\n\n(Отмена: /cancel)",
        "ask_type": "Что вы продаёте?",
        "ask_city": "В каком вы городе или районе?",
        "ask_phone": "Отправьте номер телефона для связи.",
        "bad_phone": "Напишите номер полностью, например +998901234567.",
        "applied": "✅ Заявка принята. Скоро свяжемся.",
        "cancelled": "Отменено. /start",
    },
    "en": {
        "welcome": "👋 Hello! This is <b>Tezdukon</b>, the bot for store owners.\n\n"
        "Your own store in Telegram, stock and delivery in one panel.\n"
        "The store and panel work in Uzbek and Russian today.\n\n"
        "Where do we start? 👇",
        "apply": "🚀 I want to open a store",
        "link": "🔐 I have a store — connect my account",
        "site": "🌐 Features and pricing",
        "help": "💬 Help",
        "channel": "📣 News",
        "panel": "📊 Open the panel",
        "refresh": "🔄 Refresh",
        "logout": "🚪 Disconnect",
        "share": "📱 Share my number",
        "ask_link": "To find your account, share your phone number with the button below.",
        "own_contact": "Please share your own number using the button.",
        "linked": "✅ Account connected.",
        "not_found": "No account with this number. Ask the store owner to add you in the panel, "
        "or press /start and apply.",
        "cabinet": "👤 <b>{name}</b>, your dashboard:",
        "card": "🏪 <b>{shop}</b>\n🧾 Orders today: {orders}\n🔔 New: {new}",
        "revenue": "💰 Revenue today: {sum} UZS",
        "ask_name": "What is your business called?\n\n(Cancel: /cancel)",
        "ask_type": "What do you sell?",
        "ask_city": "Which city or district are you in?",
        "ask_phone": "Send a phone number we can reach you on.",
        "bad_phone": "Please write the full number, for example +998901234567.",
        "applied": "✅ Application received. We will contact you soon.",
        "cancelled": "Cancelled. /start",
    },
}
