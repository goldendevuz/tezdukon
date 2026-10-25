// Bolalar pilot — command model verifikatsiyasi.
import puppeteer from "puppeteer";
const BASE = process.env.BASE || "http://localhost";
const RESOLVE = process.env.RESOLVE_HOST || "nginx";
const OUT = process.env.OUT || "/out";
const PHONE = process.env.PHONE || "+998901234567";
const PASS = process.env.PASS || "Test12345";

const browser = await puppeteer.launch({ headless: "new", args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", `--host-resolver-rules=MAP localhost ${RESOLVE}`] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
async function shot(n) { for (let i = 0; i < 2; i++) { try { await page.screenshot({ path: `${OUT}/${n}.png` }); console.log("  ✓", n); return; } catch (e) { if (i) throw e; await new Promise(r => setTimeout(r, 1000)); } } }
const wait = (ms) => new Promise(r => setTimeout(r, ms));

await page.goto(`${BASE}/login`, { waitUntil: "networkidle2", timeout: 45000 });
await page.waitForSelector('input[type="password"]', { timeout: 30000 });
for (const el of await page.$$("input")) { const t = await (await el.getProperty("type")).jsonValue(); if (t !== "password") { await el.type(PHONE, { delay: 12 }); break; } }
await page.type('input[type="password"]', PASS, { delay: 12 });
await page.click('button[type="submit"]');
await page.waitForFunction(() => !location.pathname.startsWith("/login"), { timeout: 45000 });

await page.goto(`${BASE}/students`, { waitUntil: "networkidle2", timeout: 45000 });
await page.waitForNetworkIdle({ idleTime: 800, timeout: 20000 }).catch(() => {});
await wait(1500);
await shot("pilot-01-table");

// Selection toolbar — bir nechta checkbox tanlash
const boxes = await page.$$('tbody input[type="checkbox"]');
if (boxes[0]) await boxes[0].click();
if (boxes[1]) await boxes[1].click();
if (boxes[2]) await boxes[2].click();
await wait(600);
await shot("pilot-02-selection");
// tanlovni tozalash uchun sahifani qayta yuklaymiz
await page.goto(`${BASE}/students`, { waitUntil: "networkidle2", timeout: 45000 });
await page.waitForNetworkIdle({ idleTime: 700, timeout: 15000 }).catch(() => {});
await wait(1000);

// Command palette (⌘K)
await page.evaluate(() => window.dispatchEvent(new Event("cmdk:open")));
await wait(500);
await page.keyboard.type("to'lov", { delay: 40 });
await wait(500);
await shot("pilot-03-palette");

await browser.close();
console.log("tayyor");