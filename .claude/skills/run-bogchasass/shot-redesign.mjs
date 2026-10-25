// Redesign verifikatsiyasi — login + bir nechta sahifa surati.
import puppeteer from "puppeteer";

const BASE = process.env.BASE || "http://localhost";
const RESOLVE = process.env.RESOLVE_HOST || "nginx";
const OUT = process.env.OUT || "/out";
const PHONE = process.env.PHONE || "+998901234567";
const PASS = process.env.PASS || "Test12345";

const browser = await puppeteer.launch({
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", `--host-resolver-rules=MAP localhost ${RESOLVE}`],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });

async function shot(name) {
  for (let i = 0; i < 2; i++) {
    try { await page.screenshot({ path: `${OUT}/${name}.png` }); console.log(`  ✓ ${name}.png`); return; }
    catch (e) { if (i) throw e; await new Promise((r) => setTimeout(r, 1000)); }
  }
}

await page.goto(`${BASE}/login`, { waitUntil: "networkidle2", timeout: 45000 });
await page.waitForSelector('input[type="password"]', { timeout: 30000 });

const inputs = await page.$$("input");
for (const el of inputs) {
  const type = await (await el.getProperty("type")).jsonValue();
  if (type !== "password") { await el.type(PHONE, { delay: 15 }); break; }
}
await page.type('input[type="password"]', PASS, { delay: 15 });
await page.click('button[type="submit"]');
await page.waitForFunction(() => !location.pathname.startsWith("/login"), { timeout: 45000 });
await page.waitForNetworkIdle({ idleTime: 800, timeout: 30000 }).catch(() => {});
await new Promise((r) => setTimeout(r, 1500));
await shot("redesign-01-dashboard");

for (const [path, name] of [["/payroll", "redesign-02-payroll"], ["/employees", "redesign-03-employees"]]) {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2", timeout: 45000 });
  await page.waitForNetworkIdle({ idleTime: 800, timeout: 30000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 1500));
  await shot(name);
}

await browser.close();
console.log("tayyor");