// BogchaSASS — UI screenshot helper (puppeteer).
// React SPA bo'lgani uchun oddiy headless `--screenshot` spinner'ni oladi;
// bu skript networkidle + tanlangan selektorni kutib, keyin suratga oladi.
//
// zenika/alpine-chrome:with-puppeteer image ichida ishlaydi (compose tarmog'ida):
//   docker run --rm --network bogchasass_default \
//     -v $PWD/.claude/skills/run-bogchasass:/app -v /tmp/bogcha-shots:/out \
//     zenika/alpine-chrome:with-puppeteer node /app/screenshot.mjs
//
// Muhit o'zgaruvchilari:
//   BASE   — bazaviy URL (standart http://nginx — compose ichki nomi)
//   OUT    — chiqish papkasi (standart /out)
//   PHONE / PASS — login (standart owner)

import puppeteer from "puppeteer";

// DIQQAT: Django ALLOWED_HOSTS faqat `localhost` ni ruxsat beradi. Shuning uchun
// brauzer `Host: localhost` yuborishi SHART, aks holda backend 400 (DisallowedHost)
// qaytaradi va frontend uni "parol xato" deb ko'rsatadi. `--host-resolver-rules`
// bilan `localhost` ni nginx konteyneriga yo'naltiramiz — Host header o'zgarmaydi.
const BASE = process.env.BASE || "http://localhost";
const RESOLVE = process.env.RESOLVE_HOST || "nginx"; // localhost -> shu compose service
const OUT = process.env.OUT || "/out";
const PHONE = process.env.PHONE || "+998901234567";
const PASS = process.env.PASS || "admin123456";

const browser = await puppeteer.launch({
  headless: "new",
  args: [
    "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
    `--host-resolver-rules=MAP localhost ${RESOLVE}`,
  ],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });

async function shot(name) {
  // Docker Desktop mount ba'zan ENOENT beradi — bir marta qayta urinamiz.
  for (let i = 0; i < 2; i++) {
    try { await page.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  ✓ ${name}.png`); return; }
    catch (e) { if (i) throw e; await new Promise((r) => setTimeout(r, 1000)); }
  }
}

// 1) Login sahifasi — form ko'ringunча kutamiz
await page.goto(`${BASE}/login`, { waitUntil: "networkidle2", timeout: 45000 });
await page.waitForSelector('input[type="password"]', { timeout: 30000 });
await shot("01-login");

// 2) Login qilamiz — telefon + parol (SPA: client-side route almashadi)
const inputs = await page.$$("input");
for (const el of inputs) {
  const type = await (await el.getProperty("type")).jsonValue();
  if (type !== "password") { await el.type(PHONE, { delay: 15 }); break; }
}
await page.type('input[type="password"]', PASS, { delay: 15 });
await page.click('button[type="submit"]');
// SPA — URL /login dan chiqishini kutamiz (waitForNavigation ishlamaydi)
await page.waitForFunction(() => !location.pathname.startsWith("/login"), { timeout: 45000 });
// Dashboard sidebar'i (AppLayout) chizilguncha kutamiz, so'ng ma'lumot yuklansin
await page.waitForNetworkIdle({ idleTime: 800, timeout: 30000 }).catch(() => {});
await new Promise((r) => setTimeout(r, 2000));
await shot("02-dashboard");

await browser.close();
console.log("tayyor");