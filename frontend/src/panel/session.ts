import { ApiError, createClient } from "../shared/api";

const KEY = "tz.panel.tokens";

interface Tokens {
  access_token: string;
  refresh_token: string;
}

function load(): Tokens | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Tokens) : null;
  } catch {
    return null;
  }
}

let tokens: Tokens | null = load();
const listeners = new Set<() => void>();

export function setTokens(next: Tokens | null) {
  tokens = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    /* xotira yopiq — sessiya faqat shu tabda yashaydi */
  }
  listeners.forEach((fn) => fn());
}

export function isLoggedIn() {
  return tokens !== null;
}

/** Kirgan xodim IDsi (token ichidan) — qurilmadagi kesh va navbat shu bo'yicha ajratiladi. */
export function ownerId(): string | null {
  const payload = tokens?.refresh_token.split(".")[1];
  if (!payload) return null;
  try {
    return (JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { sub?: string }).sub ?? null;
  } catch {
    return null;
  }
}

export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

let refreshing: Promise<boolean> | null = null;

async function refresh(): Promise<boolean> {
  if (!tokens) return false;
  refreshing ??= fetch("/api/auth/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: tokens.refresh_token }),
  })
    .then(async (res) => {
      // Faqat server rad etsa chiqamiz; server yiqilgan yoki tarmoq yo'q bo'lsa sessiya saqlanadi
      if (res.status === 401 || res.status === 403) return false;
      if (!res.ok) throw new ApiError(503, "offline");
      setTokens((await res.json()) as Tokens);
      return true;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** @tezdukon_bot ichida ochilgan bo'lsa, ulangan hisob bilan parolsiz kiradi. */
export async function telegramLogin(): Promise<void> {
  const webApp = (window as { Telegram?: { WebApp?: { initData: string; ready(): void; expand(): void } } }).Telegram?.WebApp;
  if (!webApp?.initData) return;
  webApp.ready();
  webApp.expand();
  if (!navigator.onLine) return;
  try {
    const res = await fetch("/api/auth/telegram", {
      signal: AbortSignal.timeout(5000),
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ init_data: webApp.initData }),
    });
    // Ulanmagan Telegram hisobida oldingi sessiya qolmaydi
    if (res.ok) setTokens((await res.json()) as Tokens);
    else if (res.status === 401) setTokens(null);
  } catch {
    /* tarmoq yo'q — oddiy kirish oynasi qoladi */
  }
}

export const api = createClient({
  getToken: () => tokens?.access_token ?? null,
  refresh,
  onUnauthorized: () => setTokens(null),
});
