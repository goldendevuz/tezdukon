import { createClient } from "../shared/api";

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
      if (!res.ok) return false;
      setTokens((await res.json()) as Tokens);
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export const api = createClient({
  getToken: () => tokens?.access_token ?? null,
  refresh,
  onUnauthorized: () => setTokens(null),
});
