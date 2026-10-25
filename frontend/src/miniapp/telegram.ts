/** Telegram WebApp SDK'ning bizga kerakli qismi (telegram-web-app.js app/index.html'da yuklanadi). */

interface TgButton {
  show(): void;
  hide(): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
}

interface TgWebApp {
  initData: string;
  initDataUnsafe: { user?: { language_code?: string }; start_param?: string };
  colorScheme: "light" | "dark";
  ready(): void;
  expand(): void;
  close(): void;
  BackButton: TgButton;
  HapticFeedback?: {
    impactOccurred(style: "light" | "medium" | "heavy"): void;
    notificationOccurred(type: "success" | "error" | "warning"): void;
  };
  setHeaderColor?(color: string): void;
  disableVerticalSwipes?(): void;
}

declare global {
  interface Window {
    Telegram?: { WebApp: TgWebApp };
  }
}

export const tg: TgWebApp | null = window.Telegram?.WebApp?.initData ? window.Telegram.WebApp : null;

export function haptic(kind: "light" | "success" | "error" = "light") {
  if (!tg?.HapticFeedback) return;
  if (kind === "light") tg.HapticFeedback.impactOccurred("light");
  else tg.HapticFeedback.notificationOccurred(kind);
}

const RESERVED = new Set(["www", "app", "panel", "api", "admin"]);

/**
 * Tenant slug'i: subdomen (azizon.tezdukon.uz) → ?t= parametri → Telegram start_param.
 * Subdomen ulanmaguncha ?t= bilan ishlaydi.
 */
export function resolveSlug(): string | null {
  const parts = window.location.hostname.split(".");
  if (parts.length >= 3 && !RESERVED.has(parts[0]) && !/^\d+$/.test(parts[0])) return parts[0];
  const fromQuery = new URLSearchParams(window.location.search).get("t");
  return fromQuery || tg?.initDataUnsafe.start_param || null;
}
