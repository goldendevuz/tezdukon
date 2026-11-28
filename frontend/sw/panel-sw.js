/* Tezdukon paneli — ilova qobig'i qurilmada. Ma'lumot (/api) bu yerda keshlanmaydi:
   uni ilova foydalanuvchi bo'yicha IndexedDB'da saqlaydi. */
const CACHE = "tezdukon-panel-__VERSION__";
const MEDIA = "tezdukon-media";
const FILES = __FILES__;
const SHELL = "/panel/index.html";
const TELEGRAM = "https://telegram.org/js/telegram-web-app.js";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith("tezdukon-panel-") && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

/** Keshda bo'lsa undan, bo'lmasa tarmoqdan (va saqlab qo'yadi). */
async function cacheFirst(request, name) {
  const hit = await caches.match(request, { ignoreVary: true });
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok || response.type === "opaque") {
    const cache = await caches.open(name);
    await cache.put(request, response.clone());
  }
  return response;
}

/** Sahifa: yangi versiya tarmoqdan; sekin yoki yo'q bo'lsa saqlangan qobiq. */
async function page(request) {
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(4000) });
    if (response.status < 500) return response;
  } catch {
    /* tarmoq yo'q */
  }
  return (await caches.match(SHELL)) ?? Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.href === TELEGRAM) return event.respondWith(cacheFirst(request, CACHE));
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    if (url.pathname.startsWith("/panel")) event.respondWith(page(request));
    return;
  }
  if (url.pathname.startsWith("/media/")) return event.respondWith(cacheFirst(request, MEDIA));
  if (url.pathname.startsWith("/assets/") || FILES.includes(url.pathname)) {
    event.respondWith(cacheFirst(request, CACHE));
  }
});
