import puppeteer from "puppeteer";
const BASE = process.env.BASE || "http://localhost", RESOLVE = process.env.RESOLVE_HOST || "nginx", OUT = process.env.OUT || "/out";
const PHONE = process.env.PHONE || "+998901234567", PASS = process.env.PASS || "Test12345";
const browser = await puppeteer.launch({ headless: "new", args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", `--host-resolver-rules=MAP localhost ${RESOLVE}`] });
const page = await browser.newPage(); await page.setViewport({ width: 1440, height: 900 });
async function shot(n) { for (let i = 0; i < 2; i++) { try { await page.screenshot({ path: `${OUT}/${n}.png` }); console.log("  ✓", n); return; } catch (e) { if (i) throw e; await new Promise(r => setTimeout(r, 1000)); } } }
const wait = (ms) => new Promise(r => setTimeout(r, ms));
await page.goto(`${BASE}/login`, { waitUntil: "networkidle2", timeout: 45000 });
await page.waitForSelector('input[type="password"]', { timeout: 30000 });
for (const el of await page.$$("input")) { const t = await (await el.getProperty("type")).jsonValue(); if (t !== "password") { await el.type(PHONE, { delay: 12 }); break; } }
await page.type('input[type="password"]', PASS, { delay: 12 });
await page.click('button[type="submit"]');
await page.waitForFunction(() => !location.pathname.startsWith("/login"), { timeout: 45000 });
for (const [path, name] of [["/payments", "batch-payments"], ["/groups", "batch-groups"], ["/expenses", "batch-expenses"]]) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2", timeout: 45000 });
  await page.waitForNetworkIdle({ idleTime: 700, timeout: 15000 }).catch(() => {});
  await wait(1200); await shot(name);
}
await browser.close(); console.log("tayyor");