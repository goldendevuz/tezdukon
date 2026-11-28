// Landing sahifalarini (uz, ru, en) bitta shablondan yaratadi: `npm run landing`.
// Natija (index.html, ru/index.html, en/index.html) repoga commit qilinadi.
// Qoida: faqat hozir ishlaydigan imkoniyatlar va'da qilinadi.
import { mkdirSync, writeFileSync } from "node:fs";
import { NOT_FOUND, PAGES } from "./pages.mjs";

const SITE = "https://tezdukon.uz";
const SUPPORT = "https://t.me/TezdukonSupport";
const BOT = "https://t.me/tezdukon_bot";
const PATHS = { uz: "/", ru: "/ru/", en: "/en/" };
const OG = { uz: "uz_UZ", ru: "ru_RU", en: "en_US" };

const T = {
  uz: {
    title: "Tezdukon — Telegramda do‘kon, ombor va yetkazib berish",
    desc: "O‘z Telegram botingiz va Mini App do‘koningiz: katalog, savat, buyurtma. Ombor, xodimlar va yetkazib berish — bitta panelda.",
    nav: ["Imkoniyatlar", "Qanday ishlaydi", "Tariflar", "Kirish"],
    chip: "Telegram ichidagi do‘kon",
    h1: ["Do‘koningiz ", "Telegramda", ". Mijoz ilova o‘rnatmaydi."],
    lead: "O‘z botingiz va do‘koningiz bo‘ladi. Mijoz tanlab buyurtma beradi, siz ombor va yetkazib berishni bitta panelda boshqarasiz.",
    start: "Do‘kon ochish", demo: "Telegram botimiz",
    shop: "Namuna do‘kon", cart: "Savat", tap: "Mahsulotni bosing", som: "so‘m",
    goods: ["Mozzarella", "Kolbasa", "Kefir", "Suzma"],
    floats: ["Yangi buyurtma", "Kuryer yo‘lda", "Qoldiq yangilandi"],
    featuresTitle: "Savdo uchun kerakli narsalar — bitta joyda",
    features: [
      ["Telegram do‘kon", "O‘z botingiz va Mini App: katalog, qidiruv, savat va buyurtma. Mijoz Telegram’dan chiqmaydi."],
      ["Ombor va qoldiq", "Kirim, hisobdan chiqarish, inventarizatsiya. Buyurtma tasdiqlanganda qoldiq o‘zi kamayadi."],
      ["Yetkazib berish", "Kuryer biriktiring va holatni kuzating. Mijozga har qadamda xabar boradi."],
      ["Xodimlar va rollar", "Operator, omborchi, kassir, kuryer — har kim o‘z ishini ko‘radi."],
      ["O‘zbek va rus tilida", "Do‘kon ham, panel ham ikki tilda ishlaydi."],
      ["To‘lov", "Naqd yoki kartaga o‘tkazma: mijoz chekni botga yuboradi, siz panelda tasdiqlaysiz."],
    ],
    howTitle: "Qanday boshlanadi",
    steps: [
      ["Bizga yozing", "Biznesingiz haqida ayting. Do‘koningizni birga ochamiz va botingizni ulaymiz."],
      ["Mahsulot qo‘shing", "Ro‘yxatni CSV’dan yuklang yoki panelda qo‘shing va narx qo‘ying."],
      ["Buyurtma qabul qiling", "Mijoz botda buyurtma beradi, u darhol sizga keladi."],
    ],
    cta: "Do‘koningizni Telegramga olib chiqamiz.",
    pricesTitle: "Tariflar", pricesLead: "Kichik do‘kon bepul boshlaydi. Biznes o‘sganda tarifni o‘zgartirasiz.",
    month: "so‘m/oy", popular: "Eng ko‘p narsa shu yerda",
    plans: [
      ["Boshlang‘ich", "0", ["1 ta do‘kon", "3 tagacha xodim", "Mahsulot va buyurtmalar cheklovsiz", "Telegram bot va Mini App do‘kon"]],
      ["Biznes", "199 000", ["1 ta do‘kon", "Cheksiz xodim", "Ombor, kuryer va oylik hisobotlari", "Ombor harakati tarixi"]],
      ["Tarmoq", "399 000", ["5 tagacha do‘kon yoki ombor", "Cheksiz xodim", "Biznes tarifidagi hammasi", "Ustuvor yordam"]],
    ],
    note: `Yillik to‘lovda 2 oy bepul. Pullik tariflarda 30 kunlik bepul sinov. Onlayn to‘lov hali ulanmagan — tarif tanlash uchun <a href="${SUPPORT}">@TezdukonSupport</a> ga yozing.`,
    channel: "Telegram kanal", help: "Yordam",
  },
  ru: {
    title: "Tezdukon — магазин, склад и доставка в Telegram",
    desc: "Свой Telegram-бот и магазин в Mini App: каталог, корзина, заказы. Склад, сотрудники и доставка — в одной панели.",
    nav: ["Возможности", "Как это работает", "Тарифы", "Войти"],
    chip: "Магазин внутри Telegram",
    h1: ["Ваш магазин ", "в Telegram", ". Клиенту не нужно ставить приложение."],
    lead: "У вас будет свой бот и магазин. Клиент выбирает и заказывает, а вы управляете складом и доставкой в одной панели.",
    start: "Открыть магазин", demo: "Наш бот в Telegram",
    shop: "Пример магазина", cart: "Корзина", tap: "Нажмите на товар", som: "сум",
    goods: ["Моцарелла", "Колбаса", "Кефир", "Сюзьма"],
    floats: ["Новый заказ", "Курьер в пути", "Остаток обновлён"],
    featuresTitle: "Всё нужное для продаж — в одном месте",
    features: [
      ["Магазин в Telegram", "Свой бот и Mini App: каталог, поиск, корзина и заказ. Клиент не выходит из Telegram."],
      ["Склад и остатки", "Приход, списание, инвентаризация. После подтверждения заказа остаток уменьшается сам."],
      ["Доставка", "Назначьте курьера и следите за статусом. Клиент получает уведомления."],
      ["Сотрудники и роли", "Оператор, кладовщик, кассир, курьер — каждый видит свою работу."],
      ["Узбекский и русский", "Магазин и панель работают на двух языках."],
      ["Оплата", "Наличные или перевод на карту: клиент присылает чек боту, вы подтверждаете в панели."],
    ],
    howTitle: "С чего начать",
    steps: [
      ["Напишите нам", "Расскажите о бизнесе. Вместе откроем магазин и подключим вашего бота."],
      ["Добавьте товары", "Загрузите список из CSV или добавьте в панели и укажите цены."],
      ["Принимайте заказы", "Клиент заказывает в боте, заказ сразу приходит вам."],
    ],
    cta: "Перенесём ваш магазин в Telegram.",
    pricesTitle: "Тарифы", pricesLead: "Небольшой магазин начинает бесплатно. Тариф можно сменить, когда бизнес вырастет.",
    month: "сум/мес", popular: "Больше всего возможностей",
    plans: [
      ["Начальный", "0", ["1 магазин", "До 3 сотрудников", "Товары и заказы без ограничений", "Telegram-бот и магазин в Mini App"]],
      ["Бизнес", "199 000", ["1 магазин", "Сотрудники без ограничений", "Отчёты по складу, курьерам и за месяц", "История движения товаров"]],
      ["Сеть", "399 000", ["До 5 магазинов или складов", "Сотрудники без ограничений", "Всё из тарифа «Бизнес»", "Приоритетная поддержка"]],
    ],
    note: `При оплате за год 2 месяца бесплатно. На платных тарифах 30 дней бесплатно. Онлайн-оплата пока не подключена — напишите <a href="${SUPPORT}">@TezdukonSupport</a>.`,
    channel: "Telegram-канал", help: "Поддержка",
  },
  en: {
    title: "Tezdukon — a store, stock and delivery inside Telegram",
    desc: "Your own Telegram bot and Mini App store: catalogue, cart and orders. Stock, staff and delivery in one web panel.",
    nav: ["Features", "How it works", "Pricing", "Sign in"],
    chip: "A store inside Telegram",
    h1: ["Your store ", "in Telegram", ". Nothing to install for customers."],
    lead: "You get your own bot and storefront. Customers pick and order, you run stock and delivery from one panel. Built in Uzbekistan.",
    start: "Open a store", demo: "Our Telegram bot",
    shop: "Sample store", cart: "Cart", tap: "Tap a product", som: "UZS",
    goods: ["Mozzarella", "Sausage", "Kefir", "Soft cheese"],
    floats: ["New order", "Courier on the way", "Stock updated"],
    featuresTitle: "What you need to sell, in one place",
    features: [
      ["Telegram store", "Your bot and Mini App: catalogue, search, cart and checkout without leaving Telegram."],
      ["Stock", "Receipts, write-offs and stock counts. Stock goes down when an order is confirmed."],
      ["Delivery", "Assign a courier and follow the status. The customer is notified at each step."],
      ["Staff and roles", "Operator, warehouse, cashier, courier: everyone sees their own work."],
      ["Languages", "The store and panel currently work in Uzbek and Russian. English is not available inside them yet."],
      ["Payments", "Cash or card transfer: the customer sends the receipt to the bot and you confirm it."],
    ],
    howTitle: "How to start",
    steps: [
      ["Write to us", "Tell us about your business. We set up the store together and connect your bot."],
      ["Add products", "Import a CSV or add them in the panel and set prices."],
      ["Take orders", "Customers order in the bot and the order reaches you at once."],
    ],
    cta: "Let's bring your store to Telegram.",
    pricesTitle: "Pricing", pricesLead: "A small store starts free. Change the plan as you grow. Prices are in Uzbek so‘m.",
    month: "UZS/month", popular: "Most complete for one store",
    plans: [
      ["Starter", "0", ["1 store", "Up to 3 staff", "Unlimited products and orders", "Telegram bot and Mini App store"]],
      ["Business", "199,000", ["1 store", "Unlimited staff", "Stock, courier and monthly reports", "Stock movement history"]],
      ["Chain", "399,000", ["Up to 5 stores or warehouses", "Unlimited staff", "Everything in Business", "Priority support"]],
    ],
    note: `2 months free on yearly billing. 30-day free trial on paid plans. Online billing is not connected yet — message <a href="${SUPPORT}">@TezdukonSupport</a>.`,
    channel: "Telegram channel", help: "Support",
  },
};
T.uz.popular = "Bitta do‘kon uchun to‘liq";
T.ru.popular = "Полный набор для одного магазина";

const TONES = ["sun", "mint", "coral", "violet", "ocean", "sun"];
const ICONS = ["🛒", "📦", "🛵", "👥", "🌍", "💳"];
const GOODS = [["🧀", 32000, "sun"], ["🌭", 45000, "coral"], ["🥛", 14000, "ocean"], ["🥣", 18000, "mint"]];
const money = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, " ");

const NAV = ["features", "pricing", "about", "contact"];
const FOOT = [...NAV, "privacy", "terms"];
const href = (lang, slug) => (slug ? `${PATHS[lang]}${slug}/` : PATHS[lang]);

/** Hamma sahifaga umumiy qobiq. `slug` null bo'lsa — 404 (indekslanmaydi). */
function shell(lang, { slug, title, desc, main, ld }) {
  const t = T[lang];
  const url = slug === null ? null : SITE + href(lang, slug);
  const seo = url
    ? `<meta name="description" content="${desc}" />
    <link rel="canonical" href="${url}" />
    ${Object.keys(PATHS).map((l) => `<link rel="alternate" hreflang="${l}" href="${SITE}${href(l, slug)}" />`).join("\n    ")}
    <link rel="alternate" hreflang="x-default" href="${SITE}${href("en", slug)}" />`
    : `<meta name="robots" content="noindex" />`;
  const social = url
    ? `<meta property="og:type" content="website" />
    <meta property="og:site_name" content="Tezdukon" />
    <meta property="og:locale" content="${OG[lang]}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${desc}" />
    <meta property="og:image" content="${SITE}/og.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />`
    : "";
  const link = (s, cls = "") => `<a${cls} href="${href(lang, s)}"${s === slug ? ' aria-current="page"' : ""}>${PAGES[s][lang].nav}</a>`;
  return `<!doctype html>
<!-- Avtomatik yaratilgan: tools/landing.mjs. Bu faylni qo‘lda tahrirlamang. -->
<html lang="${lang}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>${title}</title>
    ${seo}
    <meta name="theme-color" content="#f6f4ff" />
    <link rel="icon" href="/favicon.ico" sizes="any" />
    <link rel="icon" href="/favicon-48.png" sizes="48x48" type="image/png" />
    <link rel="icon" href="/icon-512.png" sizes="512x512" type="image/png" />
    <link rel="icon" href="/logo.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/site.webmanifest" />
    ${social}
    ${ld ? `<script type="application/ld+json">${JSON.stringify(ld)}</script>` : ""}
    <link rel="stylesheet" href="/src/landing/landing.css" />
    <script type="module" src="/src/landing/landing.ts"></script>
  </head>
  <body>
    <div class="blob b1" aria-hidden="true"></div><div class="blob b2" aria-hidden="true"></div><div class="blob b3" aria-hidden="true"></div>
    <header class="wrap top">
      <nav>
        <a href="${PATHS[lang]}" class="logo"><img src="/logo.svg" alt="" width="32" height="32" /> Tezdukon</a>
        <span class="links">${NAV.map((s) => link(s, ' class="link"')).join("")}</span>
        <span class="langs">${Object.keys(PATHS).map((l) => `<a href="${href(l, slug ?? "")}" hreflang="${l}" data-lang="${l}"${l === lang ? ' aria-current="true"' : ""}>${l.toUpperCase()}</a>`).join("")}</span>
        <a class="login" href="/panel/">${t.nav[3]}</a>
      </nav>
    </header>
    <main>
${main}    </main>
    <footer>
      <div class="wrap"><span>© 2026 Tezdukon · tezdukon.uz</span><span>${FOOT.map((s) => link(s)).join(" ")} <a href="https://t.me/tezdukon">${t.channel}</a> <a href="${SUPPORT}">${t.help}</a></span></div>
    </footer>
  </body>
</html>
`;
}

const plans = (t) => `<div class="grid">${t.plans.map(([name, price, list], i) => `<article class="card plan reveal${i === 1 ? " main" : ""}">${i === 1 ? `<span class="tag">${t.popular}</span>` : ""}<h3>${name}</h3><p class="price">${price} <small>${t.month}</small></p><ul>${list.map((x) => `<li>✓ ${x}</li>`).join("")}</ul></article>`).join("")}</div>`;

function subpage(lang, slug) {
  const t = T[lang];
  const p = PAGES[slug][lang];
  const legal = slug === "privacy" || slug === "terms";
  const cards = p.sections.map(([h, text]) => `<article class="card${legal ? "" : " reveal"}"><h2>${h}</h2><p>${text}</p></article>`).join("");
  const main = `      <section class="wrap page">
        <h1>${p.h1}</h1>
        <p class="lead">${p.lead}</p>
        ${slug === "pricing" ? plans(t) : ""}
        <div class="${legal ? "prose" : "grid"}">${cards}</div>
        <div class="banner"><p>${t.cta}</p><a class="btn alt" href="${SUPPORT}">@TezdukonSupport</a></div>
      </section>
`;
  return shell(lang, { slug, title: p.title, desc: p.desc, main });
}

function notFound(lang) {
  const p = NOT_FOUND[lang];
  const main = `      <section class="wrap page lost">
        <p class="code" aria-hidden="true">404</p>
        <h1>${p.h1}</h1>
        <p class="lead">${p.lead}</p>
        <div class="row"><a class="btn" href="${PATHS[lang]}">${p.home}</a><a class="btn alt" href="${href(lang, "contact")}">${PAGES.contact[lang].nav}</a></div>
      </section>
`;
  return shell(lang, { slug: null, title: p.title, main });
}

function page(lang) {
  const t = T[lang];
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "Organization", name: "Tezdukon", url: `${SITE}/`, logo: `${SITE}/icon-512.png`, sameAs: ["https://t.me/tezdukon"] },
    { "@type": "SoftwareApplication", name: "Tezdukon", applicationCategory: "BusinessApplication", operatingSystem: "Telegram, Web", description: t.desc, offers: { "@type": "Offer", price: "0", priceCurrency: "UZS" } },
  ] };
  const main = `      <section class="wrap hero">
        <div>
          <p class="chip">● ${t.chip}</p>
          <h1>${t.h1[0]}<mark>${t.h1[1]}</mark>${t.h1[2]}</h1>
          <p class="lead">${t.lead}</p>
          <div class="row"><a class="btn" href="/panel/register">${t.start}</a><a class="btn alt" href="${BOT}">${t.demo}</a></div>
        </div>
        <div class="scene">
          <div class="phone" data-phone><div class="screen">
            <p class="shop">${t.shop}</p>
            <div class="items">${GOODS.map(([icon, price, tone], i) => `<button type="button" class="item" data-price="${price}"><i class="${tone}">${icon}</i>${t.goods[i]}<br />${money(price)} ${t.som}</button>`).join("")}</div>
            <div class="cart" data-cart data-som="${t.som}"><span>${t.cart}</span><span data-sum>${t.tap}</span></div>
          </div></div>
          <div class="float f1" aria-hidden="true">🔔 ${t.floats[0]}</div>
          <div class="float f2" aria-hidden="true">🛵 ${t.floats[1]}</div>
          <div class="float f3" aria-hidden="true">📦 ${t.floats[2]}</div>
        </div>
      </section>
      <section id="features" class="wrap">
        <h2>${t.featuresTitle}</h2>
        <div class="grid">${t.features.map(([h, p], i) => `<article class="card reveal"><span class="badge ${TONES[i]}" aria-hidden="true">${ICONS[i]}</span><h3>${h}</h3><p>${p}</p></article>`).join("")}</div>
      </section>
      <section id="how" class="wrap">
        <h2>${t.howTitle}</h2>
        <ol class="grid">${t.steps.map(([h, p], i) => `<li class="card reveal"><span class="badge ${TONES[i]}">${i + 1}</span><h3>${h}</h3><p>${p}</p></li>`).join("")}</ol>
        <div class="banner reveal"><p>${t.cta}</p><a class="btn alt" href="${SUPPORT}">@TezdukonSupport</a></div>
      </section>
      <section id="pricing" class="wrap">
        <h2>${t.pricesTitle}</h2>
        <p class="lead">${t.pricesLead}</p>
        ${plans(t)}
        <p class="note">${t.note}</p>
      </section>
`;
  return shell(lang, { slug: "", title: t.title, desc: t.desc, main, ld });
}

const out = (path, html) => {
  const file = new URL(`..${path}`, import.meta.url);
  mkdirSync(new URL(".", file), { recursive: true });
  writeFileSync(file, html);
};
const urls = [];
for (const lang of Object.keys(PATHS)) {
  for (const slug of ["", ...Object.keys(PAGES)]) {
    out(`${href(lang, slug)}index.html`, slug ? subpage(lang, slug) : page(lang));
    urls.push(SITE + href(lang, slug));
  }
  out(`${PATHS[lang]}404.html`, notFound(lang));
}
out(
  "/public/sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n")}
</urlset>
`,
);
