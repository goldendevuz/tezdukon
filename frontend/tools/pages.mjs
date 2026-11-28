// Ichki sahifalar matni (uz, ru, en). Qoida: faqat hozir ishlaydigan narsa yoziladi.
const S = "https://t.me/TezdukonSupport";
const support = `<a href="${S}">@TezdukonSupport</a>`;

/** Sahifa: [yo'l, { til: { nav, title, desc, h1, lead, sections: [[sarlavha, matn]] } }] */
export const PAGES = {
  features: {
    uz: {
      nav: "Imkoniyatlar", title: "Imkoniyatlar — Tezdukon", h1: "Nimalar ishlaydi",
      desc: "Telegram do‘kon, buyurtma, ombor, yetkazib berish, xodimlar va offline panel: Tezdukon imkoniyatlari.",
      lead: "Hozir beta bosqichida ishlayotgan imkoniyatlar.",
      sections: [
        ["Telegram do‘kon", "O‘z botingiz va Mini App: toifalar, qidiruv, savat, buyurtma va buyurtma tarixi."],
        ["Buyurtmalar", "Mijoz buyurtmasi darhol panelga va botga keladi. Operator telefon orqali kelgan buyurtmani ham kiritadi."],
        ["Ombor", "Kirim, hisobdan chiqarish, inventarizatsiya, tez kiritish jadvali va harakatlar tarixi."],
        ["Yetkazib berish", "Kuryer uchun mobil ko‘rinish, xarita havolasi va naqd pul hisobi."],
        ["Xodimlar", "Rollar, davomat, ish haqi, xarajatlar va kunlik hisobot."],
        ["Internetsiz ishlash", "Panel internet uzilganda ham ochiladi; buyurtma va ombor amallari aloqa tiklanganda yuboriladi."],
        ["AI yordamchi", "Mahsulot nomlari tarjimasi va tavsifi uchun takliflar — tasdiqlaganingizdan keyin saqlanadi."],
        ["Tillar", "Do‘kon va panel o‘zbek va rus tillarida ishlaydi."],
      ],
    },
    ru: {
      nav: "Возможности", title: "Возможности — Tezdukon", h1: "Что уже работает",
      desc: "Магазин в Telegram, заказы, склад, доставка, сотрудники и офлайн-панель: возможности Tezdukon.",
      lead: "Функции, доступные сейчас, на стадии бета.",
      sections: [
        ["Магазин в Telegram", "Свой бот и Mini App: категории, поиск, корзина, заказ и история заказов."],
        ["Заказы", "Заказ клиента сразу попадает в панель и бот. Оператор может внести и телефонный заказ."],
        ["Склад", "Приход, списание, инвентаризация, таблица быстрого ввода и история движений."],
        ["Доставка", "Мобильный экран курьера, ссылка на карту и учёт наличных."],
        ["Сотрудники", "Роли, посещаемость, зарплата, расходы и дневной отчёт."],
        ["Работа без интернета", "Панель открывается без связи; заказы и складские операции отправляются после восстановления."],
        ["AI-помощник", "Подсказки перевода названий и описаний товаров — сохраняются после вашего подтверждения."],
        ["Языки", "Магазин и панель работают на узбекском и русском."],
      ],
    },
    en: {
      nav: "Features", title: "Features — Tezdukon", h1: "What works today",
      desc: "Telegram store, orders, stock, delivery, staff and an offline-capable panel: Tezdukon features.",
      lead: "Everything below is available now, in beta.",
      sections: [
        ["Telegram store", "Your bot and Mini App: categories, search, cart, checkout and order history."],
        ["Orders", "Customer orders reach the panel and the bot at once. Operators can also enter phone orders."],
        ["Stock", "Receipts, write-offs, stock counts, a quick entry sheet and movement history."],
        ["Delivery", "A mobile view for couriers with map links and cash tracking."],
        ["Staff", "Roles, attendance, payroll, expenses and a daily report."],
        ["Offline work", "The panel opens without a connection; order and stock actions are sent once you are back online."],
        ["AI helper", "Suggested product translations and descriptions, saved only after you approve them."],
        ["Languages", "The store and panel currently work in Uzbek and Russian."],
      ],
    },
  },
  pricing: {
    uz: {
      nav: "Tariflar", title: "Tariflar — Tezdukon", h1: "Tariflar",
      desc: "Tezdukon tariflari: bepul boshlang‘ich, Biznes va Tarmoq. Yillik to‘lovda 2 oy bepul.",
      lead: "Kichik do‘kon bepul boshlaydi. Biznes o‘sganda tarifni o‘zgartirasiz.",
      sections: [
        ["Qanday to‘lanadi?", `Hozircha tarif ${support} orqali tanlanadi. Onlayn to‘lov ulanmoqda.`],
        ["Sinov muddati bormi?", "Pullik tariflarda 30 kunlik bepul sinov bor."],
        ["Yillik to‘lov", "Yillik to‘lovda 2 oy bepul."],
      ],
    },
    ru: {
      nav: "Тарифы", title: "Тарифы — Tezdukon", h1: "Тарифы",
      desc: "Тарифы Tezdukon: бесплатный начальный, «Бизнес» и «Сеть». При оплате за год 2 месяца бесплатно.",
      lead: "Небольшой магазин начинает бесплатно. Тариф можно сменить, когда бизнес вырастет.",
      sections: [
        ["Как оплатить?", `Пока тариф выбирается через ${support}. Онлайн-оплата подключается.`],
        ["Есть пробный период?", "На платных тарифах 30 дней бесплатно."],
        ["Оплата за год", "При оплате за год 2 месяца бесплатно."],
      ],
    },
    en: {
      nav: "Pricing", title: "Pricing — Tezdukon", h1: "Pricing",
      desc: "Tezdukon pricing: a free Starter plan, Business and Chain. 2 months free on yearly billing.",
      lead: "A small store starts free. Change the plan as you grow. Prices are in Uzbek so‘m.",
      sections: [
        ["How do I pay?", `For now, choose a plan by messaging ${support}. Online payment is being connected.`],
        ["Is there a trial?", "Paid plans include a 30-day free trial."],
        ["Yearly billing", "2 months free when you pay yearly."],
      ],
    },
  },
  about: {
    uz: {
      nav: "Biz haqimizda", title: "Biz haqimizda — Tezdukon", h1: "Biz haqimizda",
      desc: "Tezdukon — O‘zbekistonda yaratilayotgan Telegram do‘kon va ombor platformasi. Asoschi: Abdulmajid Yunusov.",
      lead: "Tezdukon do‘konlarga Telegramda savdo qilish va ishni bitta panelda yuritishga yordam beradi.",
      sections: [
        ["Nega Telegram?", "Mijozlar allaqachon Telegramda: alohida ilova o‘rnatmasdan tanlab buyurtma beradi."],
        ["Asoschi", "Abdulmajid Yunusov. Loyiha O‘zbekistonda ishlab chiqilmoqda."],
        ["Bosqich", "Hozir beta: kompaniya hali ro‘yxatdan o‘tkazilmagan, imkoniyatlar foydalanuvchilar fikri bilan yaxshilanmoqda."],
      ],
    },
    ru: {
      nav: "О нас", title: "О нас — Tezdukon", h1: "О нас",
      desc: "Tezdukon — платформа магазина и склада в Telegram, которую создают в Узбекистане. Основатель: Abdulmajid Yunusov.",
      lead: "Tezdukon помогает магазинам продавать в Telegram и вести дела в одной панели.",
      sections: [
        ["Почему Telegram?", "Клиенты уже там: выбирают и заказывают без установки отдельного приложения."],
        ["Основатель", "Abdulmajid Yunusov. Проект разрабатывается в Узбекистане."],
        ["Стадия", "Сейчас бета: компания ещё не зарегистрирована, возможности улучшаются по отзывам пользователей."],
      ],
    },
    en: {
      nav: "About", title: "About — Tezdukon", h1: "About",
      desc: "Tezdukon is a Telegram store and stock platform built in Uzbekistan. Founder: Abdulmajid Yunusov.",
      lead: "Tezdukon helps shops sell inside Telegram and run their work from one panel.",
      sections: [
        ["Why Telegram?", "Customers are already there: they browse and order without installing another app."],
        ["Founder", "Abdulmajid Yunusov. The project is built in Uzbekistan."],
        ["Stage", "Currently in beta: the company is not registered yet, and features improve with user feedback."],
      ],
    },
  },
  contact: {
    uz: {
      nav: "Aloqa", title: "Aloqa — Tezdukon", h1: "Aloqa",
      desc: "Tezdukon bilan bog‘lanish: Telegram yordam, bot va rasmiy kanal.",
      lead: "Eng tez yo‘l — Telegram.",
      sections: [
        ["Yordam va savollar", support],
        ["Do‘kon ochish", `<a href="https://t.me/tezdukon_bot">@tezdukon_bot</a> da ariza qoldiring.`],
        ["Yangiliklar", `<a href="https://t.me/tezdukon">@tezdukon</a> kanali.`],
      ],
    },
    ru: {
      nav: "Контакты", title: "Контакты — Tezdukon", h1: "Контакты",
      desc: "Связаться с Tezdukon: поддержка в Telegram, бот и официальный канал.",
      lead: "Быстрее всего — через Telegram.",
      sections: [
        ["Поддержка и вопросы", support],
        ["Открыть магазин", `Оставьте заявку в <a href="https://t.me/tezdukon_bot">@tezdukon_bot</a>.`],
        ["Новости", `Канал <a href="https://t.me/tezdukon">@tezdukon</a>.`],
      ],
    },
    en: {
      nav: "Contact", title: "Contact — Tezdukon", h1: "Contact",
      desc: "Contact Tezdukon: Telegram support, the bot and the official channel.",
      lead: "Telegram is the fastest way.",
      sections: [
        ["Support and questions", support],
        ["Open a store", `Apply in <a href="https://t.me/tezdukon_bot">@tezdukon_bot</a>.`],
        ["News", `The <a href="https://t.me/tezdukon">@tezdukon</a> channel.`],
      ],
    },
  },
  privacy: {
    uz: {
      nav: "Maxfiylik", title: "Maxfiylik siyosati — Tezdukon", h1: "Maxfiylik siyosati",
      desc: "Tezdukon qanday ma’lumot yig‘adi, nima uchun ishlatadi va kimga uzatadi.",
      lead: "Oxirgi yangilanish: 2026-11-28.",
      sections: [
        ["Qanday ma’lumot yig‘iladi", "Mijoz: Telegram ID va foydalanuvchi nomi, ism, telefon, manzil, joylashuv (yuborilsa), buyurtmalar va to‘lov cheki. Xodim: ism, telefon, himoyalangan (xeshlangan) parol, davomat va ish haqi yozuvlari. Ariza: biznes nomi, shahar va telefon."],
        ["Nima uchun", "Buyurtmani bajarish, do‘kon ishini yuritish, xabar yuborish va yordam ko‘rsatish uchun."],
        ["Kim ko‘radi", "Buyurtma ma’lumotini tegishli do‘kon xodimlari ko‘radi. Har do‘kon ma’lumoti boshqasidan ajratilgan."],
        ["Uchinchi tomonlar", "Telegram (bot va Mini App), Cloudflare (tarmoq), obuna to‘lovida inPAY. Do‘kon yoqsa: AI sotuvchi mijoz xabarini AI provayderga, SalesDoc integratsiyasi buyurtmani SalesDoc’ga yuboradi. Karta rekvizitlari Tezdukon’da saqlanmaydi."],
        ["Brauzerdagi saqlash", "Tanlangan til cookie’da saqlanadi; panel kirish ma’lumoti va offline navbatni qurilmangizda saqlaydi. Reklama kuzatuvchilari yo‘q."],
        ["Huquqlaringiz", `Ma’lumotingizni ko‘rish, tuzatish yoki o‘chirishni so‘rash uchun ${support} ga yozing.`],
      ],
    },
    ru: {
      nav: "Конфиденциальность", title: "Политика конфиденциальности — Tezdukon", h1: "Политика конфиденциальности",
      desc: "Какие данные собирает Tezdukon, зачем использует и кому передаёт.",
      lead: "Обновлено: 2026-11-28.",
      sections: [
        ["Какие данные собираются", "Клиент: Telegram ID и username, имя, телефон, адрес, геолокация (если отправлена), заказы и чек оплаты. Сотрудник: имя, телефон, хешированный пароль, посещаемость и записи о зарплате. Заявка: название бизнеса, город и телефон."],
        ["Зачем", "Чтобы выполнять заказы, вести работу магазина, отправлять уведомления и помогать."],
        ["Кто видит", "Данные заказа видят сотрудники соответствующего магазина. Данные магазинов разделены."],
        ["Третьи стороны", "Telegram (бот и Mini App), Cloudflare (сеть), inPAY при оплате подписки. Если магазин включил: AI-продавец передаёт сообщения клиента AI-провайдеру, интеграция SalesDoc — заказы в SalesDoc. Реквизиты карт в Tezdukon не хранятся."],
        ["Хранение в браузере", "Выбранный язык хранится в cookie; панель хранит вход и офлайн-очередь на вашем устройстве. Рекламных трекеров нет."],
        ["Ваши права", `Чтобы получить, исправить или удалить свои данные, напишите ${support}.`],
      ],
    },
    en: {
      nav: "Privacy", title: "Privacy policy — Tezdukon", h1: "Privacy policy",
      desc: "What data Tezdukon collects, why it is used and who receives it.",
      lead: "Last updated: 2026-11-28.",
      sections: [
        ["What is collected", "Customers: Telegram ID and username, name, phone, address, location (if sent), orders and payment receipt. Staff: name, phone, hashed password, attendance and payroll records. Applications: business name, city and phone."],
        ["Why", "To fulfil orders, run the store, send notifications and provide support."],
        ["Who sees it", "Order data is visible to the staff of that store. Stores are isolated from each other."],
        ["Third parties", "Telegram (bot and Mini App), Cloudflare (network), inPAY for subscription payments. If a store enables them: the AI seller sends customer messages to an AI provider, and the SalesDoc integration sends orders to SalesDoc. Card details are not stored by Tezdukon."],
        ["Browser storage", "Your language is kept in a cookie; the panel keeps sign-in data and the offline queue on your device. There are no advertising trackers."],
        ["Your rights", `To access, correct or delete your data, write to ${support}.`],
      ],
    },
  },
  terms: {
    uz: {
      nav: "Shartlar", title: "Foydalanish shartlari — Tezdukon", h1: "Foydalanish shartlari",
      desc: "Tezdukon beta xizmatidan foydalanish shartlari.",
      lead: "Oxirgi yangilanish: 2026-11-28.",
      sections: [
        ["Beta xizmat", "Tezdukon beta bosqichida: uzilish va xatolar bo‘lishi mumkin, imkoniyatlar o‘zgarishi mumkin."],
        ["Do‘kon mas’uliyati", "Tovar, narx, sifat, yetkazish, soliq va mijozlar bilan hisob-kitob uchun do‘kon egasi javob beradi. Taqiqlangan tovar sotish mumkin emas."],
        ["Hisob xavfsizligi", "Parol va bot tokenini maxfiy saqlang; xodim ketganda uning kirishini o‘chiring."],
        ["Tezdukon kassasi", "Do‘kon egasi yoqsa, xaridor to‘lovi Tezdukon kassasiga tushadi, to‘lov komissiyasi (6%) ushlanib, qolgani do‘konga o‘tkazib beriladi; Bu kassadan birinchi to‘lovdan boshlab 10 kun foydalanish mumkin, keyin do‘kon o‘z kassasini ulaydi. Pul o‘tkazish muddati yordam xizmati bilan kelishiladi."],
        ["Tarif va to‘lov", "Tariflar «Tariflar» sahifasida. To‘lovni qaytarish yoki bekor qilish bo‘yicha yordamga yozing."],
        ["Aloqa", support],
      ],
    },
    ru: {
      nav: "Условия", title: "Условия использования — Tezdukon", h1: "Условия использования",
      desc: "Условия использования бета-версии сервиса Tezdukon.",
      lead: "Обновлено: 2026-11-28.",
      sections: [
        ["Бета-сервис", "Tezdukon находится в бета-версии: возможны перебои и ошибки, функции могут меняться."],
        ["Ответственность магазина", "За товар, цены, качество, доставку, налоги и расчёты с клиентами отвечает владелец магазина. Запрещённые товары продавать нельзя."],
        ["Безопасность аккаунта", "Храните пароль и токен бота в тайне; отключайте доступ ушедшим сотрудникам."],
        ["Касса Tezdukon", "Если владелец магазина включил её, оплата покупателя поступает в кассу Tezdukon, удерживается комиссия (6%), остальное перечисляется магазину; Кассой можно пользоваться 10 дней с первой оплаты, затем магазин подключает свою. Сроки перечисления согласуются с поддержкой."],
        ["Тарифы и оплата", "Тарифы указаны на странице «Тарифы». По возврату или отмене оплаты напишите в поддержку."],
        ["Связь", support],
      ],
    },
    en: {
      nav: "Terms", title: "Terms of use — Tezdukon", h1: "Terms of use",
      desc: "Terms for using the Tezdukon beta service.",
      lead: "Last updated: 2026-11-28.",
      sections: [
        ["Beta service", "Tezdukon is in beta: outages and bugs are possible and features may change."],
        ["Store responsibility", "The store owner is responsible for goods, prices, quality, delivery, taxes and settlements with customers. Prohibited goods may not be sold."],
        ["Account security", "Keep passwords and bot tokens private; revoke access when staff leave."],
        ["Tezdukon checkout", "If the store owner enables it, customer payments go to the Tezdukon account, the payment fee (6%) is deducted and the rest is transferred to the store; It is available for 10 days from the first payment, after which the store connects its own account. Transfer timing is agreed with support."],
        ["Plans and payment", "Plans are listed on the Pricing page. For refunds or cancellation, write to support."],
        ["Contact", support],
      ],
    },
  },
};

export const NOT_FOUND = {
  uz: { title: "Sahifa topilmadi — Tezdukon", h1: "Bunday sahifa yo‘q", lead: "Manzil o‘zgargan yoki xato yozilgan bo‘lishi mumkin.", home: "Bosh sahifaga" },
  ru: { title: "Страница не найдена — Tezdukon", h1: "Такой страницы нет", lead: "Возможно, адрес изменился или набран с ошибкой.", home: "На главную" },
  en: { title: "Page not found — Tezdukon", h1: "This page does not exist", lead: "The address may have changed or contain a typo.", home: "Back to home" },
};
