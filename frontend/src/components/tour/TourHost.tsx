import { useEffect, useState, useCallback } from "react";
import { useLocation } from "react-router-dom";
import { Tour, type TourStep } from "./Tour";

/** Asosiy bo'limlar bo'yicha qo'llanma turlari. */
export const TOURS: Record<string, TourStep[]> = {
  // Umumiy tanishuv — tizimning asosiy bo'limlari (har qanday sahifadan ishlaydi)
  welcome: [
    { title: "BogchaCRM'ga xush kelibsiz! 👋", body: "Bu qisqa qo'llanma tizimning asosiy bo'limlari bilan tanishtiradi. Istalgan payt Esc bosib to'xtatishingiz mumkin." },
    { selector: '[data-tour="nav-asosiy"]', title: "Asosiy bo'limlar", body: "Bolalar, Guruhlar, Davomat, Faoliyat jadvali va Ovqatlanish — kundalik ishning yuragi shu yerda.", placement: "right" },
    { selector: '[data-tour="nav-moliya"]', title: "Moliya", body: "To'lovlar, Tariflar, Qarzdorlik, Xarajatlar va Maosh — barcha pul oqimini shu bo'limdan boshqarasiz.", placement: "right" },
    { selector: '[data-tour="nav-boshqaruv"]', title: "Boshqaruv va tahlil", body: "Hisobotlar, AI yordamchi, Filiallar va sozlamalar — strategik qarorlar uchun.", placement: "right" },
    { selector: '[data-tour="branch"]', title: "Filial almashtirish", body: "Bir nechta filial bo'lsa — bu yerdan tanlaysiz. Butun tizimdagi ma'lumot va sonlar shu filialga moslashadi." },
    { selector: '[data-tour="cmdk"]', title: "Tezkor qidiruv (⌘K)", body: "Istalgan sahifaga o'tish yoki buyruq bajarish uchun ⌘K (yoki Ctrl+K) bosing — sichqonchasiz tez ishlash." },
    { selector: '[data-tour="create"]', title: "Tezkor yaratish", body: "Qaysi sahifada bo'lmang — yangi bola, to'lov, guruh yoki xarajatni shu tugmadan qo'shasiz." },
    { selector: '[data-tour="help"]', title: "Qo'llanma har doim shu yerda", body: "Har bir bo'limda shu tugma orqali o'sha sahifaga oid qo'llanmani qayta ko'rishingiz mumkin. Muvaffaqiyat! 🎉" },
  ],

  // Bolalar sahifasi
  "/students": [
    { title: "Bolalar bo'limi", body: "Bu yerda barcha bolalarni ko'rasiz, qidirasiz, filtrlaysiz va boshqarasiz. Keling, asosiy imkoniyatlarni ko'rsatamiz." },
    { selector: '[data-tour="students-filter"]', title: "Kengaytirilgan filtr", body: "Filial, guruh, qarzdorlik va yosh bo'yicha filtrlash. Tanlangan filtrlar jadval ustida chip bo'lib chiqadi." },
    { selector: '[data-tour="students-search"]', title: "Qidiruv", body: "Ism, telefon yoki ota-ona bo'yicha tez qidiring. Klaviaturada / tugmasi bilan darhol shu yerga o'tasiz." },
    { selector: '[data-tour="students-status"]', title: "Holat bo'yicha tez filtr", body: "Faol, Sinov, To'xtatilgan… — bir bosishda o'sha holatdagi bolalarni ko'rasiz. Yonidagi son — nechta ekanini bildiradi." },
    { selector: '[data-tour="students-views"]', title: "Saqlangan filtrlar", body: "Tez-tez ishlatadigan filtr birikmangizni saqlab, keyin bir bosishda qayta qo'llang." },
    { selector: '[data-tour="dt-filterrow"]', title: "Ustun bo'yicha filtr", body: "Har bir ustun ostidagi maydonchada aynan o'sha ustun bo'yicha qidiruv yoki tanlov qilasiz — xuddi Excel'dagidek." },
    { selector: '[data-tour="dt-export"]', title: "Eksport", body: "Ko'rinib turgan ma'lumotni bir bosishda CSV (Excel) faylga yuklab olasiz." },
  ],

  // ── Bosh sahifa — Analitik panel ──
  "owner:analytics": [
    { title: "Analitik panel 📊", body: "Bu — Power BI uslubidagi to'liq tahlil markazi. Butun biznesning moliyasi, bolalar, davomat va o'sishi bir joyda. Keling, imkoniyatlarni ko'rsatamiz." },
    { selector: '[data-tour="owner-views"]', title: "5 xil ko'rinish", body: "Bosh sahifada 5 xil ko'rinish bor: Analitik (chuqur tahlil), Executive (tez qaror), Operations (kundalik navbat), Data (jadval) va Focus (bitta maqsad). Shu tugmadan almashasiz." },
    { selector: '[data-tour="an-period"]', title: "Davr tanlash", body: "3, 6, 12 yoki 24 oy — barcha chartlar shunga moslashadi. Yonidagi sanalardan maxsus oraliq ham tanlashingiz mumkin." },
    { selector: '[data-tour="an-compare"]', title: "Taqqoslash", body: "Yoqilganda trend grafigida oldingi davr uzuq chiziq bilan ustma-ust chiziladi — o'sish yoki pasayishni darhol ko'rasiz." },
    { selector: '[data-tour="an-kpi"]', title: "Asosiy ko'rsatkichlar", body: "Tushum, foyda, bolalar, davomat va qarzdorlik — har birida o'tgan oyga nisbatan o'zgarish va mini-grafik. Kartani bosib tegishli bo'limga o'tasiz." },
    { selector: '[data-tour="an-grid"]', title: "20+ tahliliy blok", body: "Moliyaviy trend, xarajat tarkibi, yig'ilish darajasi, qarzdorlik yoshi, maosh ulushi, kohort, davomat tahlili va boshqalar. Filial ustunini bossangiz — butun panel o'sha filialga fokuslanadi." },
    { selector: '[data-tour="an-target"]', title: "Maqsad va ogohlantirish", body: "Tushum, davomat yoki to'ldirilganlik uchun maqsad qo'ying — chartda chiziq bo'lib ko'rinadi va buzilganda ogohlantirish chiqadi." },
    { selector: '[data-tour="an-customize"]', title: "Sozlash", body: "Bloklarni sudrab tartiblang yoki keraksizlarini yashiring — panel butunlay sizniki bo'ladi." },
    { selector: '[data-tour="an-export"]', title: "Eksport", body: "Panelni PDF qilib chop eting yoki ma'lumotni CSV (Excel) ga yuklab oling. Har oy Telegram orqali avtomatik xulosa ham keladi. 🎉" },
  ],

  // ── Bosh sahifa — Executive Overview ──
  "owner:executive": [
    { title: "Executive Overview ⚡", body: "Rahbar uchun eng muhim narsalar bir qarashda — tez qaror qabul qilish uchun soddalashtirilgan ko'rinish." },
    { selector: '[data-tour="owner-views"]', title: "Ko'rinishni almashtirish", body: "Chuqurroq tahlil kerak bo'lsa — shu tugmadan 'Analitik panel'ga o'ting." },
    { selector: '[data-tour="ex-kpi"]', title: "KPI qatori", body: "Asosiy ko'rsatkichlar. Kartani bosib tegishli bo'limga o'tasiz." },
    { selector: '[data-tour="ex-customize"]', title: "Sozlash", body: "Qaysi KPI'lar ko'rinishini tanlang, sudrab tartiblang yoki bo'limlarni yoqib-o'chiring." },
    { selector: '[data-tour="ex-chart"]', title: "Filiallar moliyasi", body: "Filiallar bo'yicha tushum, xarajat va foyda taqqoslamasi." },
    { selector: '[data-tour="ex-attention"]', title: "E'tibor talab qiladi", body: "Tizim o'zi aniqlagan muammolar — qarzdorlar, zarardagi filiallar, past davomat. Bosib to'g'ridan-to'g'ri hal qilasiz." },
    { selector: '[data-tour="ex-quick"]', title: "Tez amallar", body: "Eng ko'p ishlatiladigan amallar — bola qabul, to'lov, xarajat — bir bosishda. 🎉" },
  ],

  // ── Bosh sahifa — Operations Workspace ──
  "owner:operations": [
    { title: "Operations Workspace 🗂", body: "Kundalik boshqaruv uchun — muammolar navbati va ularni modalsiz, shu yerning o'zida hal qilish." },
    { selector: '[data-tour="owner-views"]', title: "Ko'rinishni almashtirish", body: "Bu tugmadan boshqa ko'rinishlarga o'tasiz." },
    { selector: '[data-tour="op-queue"]', title: "Navbatlar", body: "Qarzdorlar, zarardagi filiallar, yangi leadlar — har bir navbatda nechta element borligini son ko'rsatadi." },
    { selector: '[data-tour="op-list"]', title: "Ro'yxat", body: "Tanlangan navbatdagi elementlar. Birini bosing — o'ngda tafsiloti va amallari ochiladi." },
    { selector: '[data-tour="op-inspector"]', title: "Inspektor", body: "Tanlangan element bo'yicha to'liq ma'lumot va tezkor amallar — sahifadan chiqmasdan hal qilasiz. 🎉" },
  ],

  // ── Bosh sahifa — Data & Analytics ──
  "owner:data": [
    { title: "Data & Analytics 📋", body: "Chuqur tahlil uchun — jadval, saralash, filtr va eksport imkoniyati bilan xom ma'lumot." },
    { selector: '[data-tour="owner-views"]', title: "Ko'rinishni almashtirish", body: "Bu tugmadan boshqa ko'rinishlarga o'tasiz." },
    { selector: '[data-tour="dt-summary"]', title: "Umumiy ko'rsatkichlar", body: "Barcha filiallar bo'yicha jami tushum, xarajat, foyda va qarz — bir qatorda." },
    { selector: '[data-tour="dt-content"]', title: "Grafik yoki jadval", body: "O'ng yuqoridagi tugmadan grafik va jadval o'rtasida almashasiz. Jadvalda saralash, filtr va CSV eksport bor. 🎉" },
  ],

  // ── Bosh sahifa — Focus Mode ──
  "owner:focus": [
    { title: "Focus Mode 🎯", body: "Bitta maqsadga to'liq e'tibor — shovqinsiz, faqat eng muhim ko'rsatkich." },
    { selector: '[data-tour="owner-views"]', title: "Ko'rinishni almashtirish", body: "Bu tugmadan boshqa ko'rinishlarga o'tasiz." },
    { selector: '[data-tour="fo-select"]', title: "Fokusni tanlang", body: "Qaysi ko'rsatkichga e'tibor berishni tanlaysiz — tushum, qarzdorlik, davomat va h.k." },
    { selector: '[data-tour="fo-metric"]', title: "Asosiy raqam", body: "Tanlangan ko'rsatkich katta ko'rinishda, filiallar bo'yicha mini-grafik va yordamchi sonlar bilan." },
    { selector: '[data-tour="fo-action"]', title: "Keyingi qadam", body: "Shu ko'rsatkich bo'yicha eng mantiqiy amalga bir bosishda o'tasiz. 🎉" },
  ],
};

/** Route uchun tur kalitini aniqlaydi. */
function tourKeyFor(pathname: string): string | null {
  if (TOURS[pathname]) return pathname;
  // eng uzun mos prefiks
  const keys = Object.keys(TOURS).filter((k) => k.startsWith("/") && (pathname === k || pathname.startsWith(k + "/")));
  keys.sort((a, b) => b.length - a.length);
  return keys[0] ?? null;
}

/** window 'tour:start' hodisasi bilan turni ishga tushiradi. detail: {key?} — bo'lmasa joriy sahifa yoki welcome. */
export function startTour(key?: string) {
  window.dispatchEvent(new CustomEvent("tour:start", { detail: { key } }));
}

export function TourHost() {
  const location = useLocation();
  const [steps, setSteps] = useState<TourStep[] | null>(null);
  const [finishKey, setFinishKey] = useState<string | null>(null);

  const run = useCallback((key?: string) => {
    let resolved = key;
    if (!resolved) resolved = tourKeyFor(location.pathname) ?? "welcome";
    const s = TOURS[resolved];
    if (s && s.length) { setSteps(s); setFinishKey(resolved); }
  }, [location.pathname]);

  // Hodisani tinglash
  useEffect(() => {
    const onStart = (e: Event) => run((e as CustomEvent).detail?.key);
    window.addEventListener("tour:start", onStart);
    return () => window.removeEventListener("tour:start", onStart);
  }, [run]);

  // Birinchi kirishda umumiy tanishuvni avtomatik ishga tushirish
  useEffect(() => {
    if (localStorage.getItem("tour:welcome:done")) return;
    const t = setTimeout(() => run("welcome"), 900);
    return () => clearTimeout(t);
  }, [run]);

  if (!steps) return null;
  return (
    <Tour
      steps={steps}
      onClose={() => setSteps(null)}
      onFinish={() => { if (finishKey) localStorage.setItem(`tour:${finishKey}:done`, "1"); }}
    />
  );
}
