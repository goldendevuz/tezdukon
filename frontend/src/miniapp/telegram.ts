/** Telegram WebApp SDK'ning bizga kerakli qismi (telegram-web-app.js app/index.html'da yuklanadi). */

interface TgButton {
  show(): void;
  hide(): void;
  onClick(cb: () => void): void;
  offClick(cb: () => void): void;
}

interface TgLocationManager {
  isInited: boolean;
  isLocationAvailable: boolean;
  init(callback: () => void): void;
  getLocation(callback: (location: { latitude: number; longitude: number } | null) => void): void;
}

interface TgWebApp {
  initData: string;
  initDataUnsafe: { user?: { language_code?: string }; start_param?: string };
  colorScheme: "light" | "dark";
  ready(): void;
  expand(): void;
  close(): void;
  BackButton: TgButton;
  openLink?(url: string): void;
  HapticFeedback?: {
    impactOccurred(style: "light" | "medium" | "heavy"): void;
    notificationOccurred(type: "success" | "error" | "warning"): void;
  };
  setHeaderColor?(color: string): void;
  disableVerticalSwipes?(): void;
  //: Bot API 6.9+ — mijoz telefon raqamini Telegram orqali ulashishi uchun
  requestContact?(
    callback: (ok: boolean, response?: { responseUnsafe?: { contact?: { phone_number?: string } } }) => void,
  ): void;
  //: Bot API 8.0+ — mijoz joylashuvini Telegram orqali ulashishi uchun
  LocationManager?: TgLocationManager;
}

declare global {
  interface Window {
    Telegram?: { WebApp: TgWebApp };
  }
}

export const tg: TgWebApp | null = window.Telegram?.WebApp?.initData ? window.Telegram.WebApp : null;

export const canShareContact = !!tg?.requestContact;
export const canShareLocation = !!tg?.LocationManager;

export function haptic(kind: "light" | "success" | "error" = "light") {
  if (!tg?.HapticFeedback) return;
  if (kind === "light") tg.HapticFeedback.impactOccurred("light");
  else tg.HapticFeedback.notificationOccurred(kind);
}

/** Eski Telegram klientlarida ishlamasligi mumkin — shunchaki null qaytaradi, mijoz qo'lda kiritaveradi. */
export function requestContact(): Promise<string | null> {
  return new Promise((resolve) => {
    if (!tg?.requestContact) return resolve(null);
    tg.requestContact((ok, response) => resolve(ok ? (response?.responseUnsafe?.contact?.phone_number ?? null) : null));
  });
}

/** Eski Telegram klientlarida ishlamasligi mumkin — shunchaki null qaytaradi, mijoz qo'lda kiritaveradi. */
export function requestLocation(): Promise<{ latitude: number; longitude: number } | null> {
  return new Promise((resolve) => {
    const lm = tg?.LocationManager;
    if (!lm) return resolve(null);
    const get = () => lm.getLocation(resolve);
    if (lm.isInited) get();
    else lm.init(get);
  });
}

const RESERVED = new Set(["www", "app", "panel", "api", "admin"]);

/**
 * Tenant slug'i: subdomen (azizon.tezdukon.uz) → ?t= parametri → Telegram start_param.
 * Subdomen ulanmaguncha ?t= bilan ishlaydi.
 */
export function resolveSlug(): string | null {
  // Brauzerdagi vitrina: /s/<slug>
  const path = /^\/s\/([a-z0-9-]+)/i.exec(window.location.pathname);
  if (path) return path[1].toLowerCase();
  const parts = window.location.hostname.split(".");
  if (parts.length >= 3 && !RESERVED.has(parts[0]) && !/^\d+$/.test(parts[0])) return parts[0];
  const fromQuery = new URLSearchParams(window.location.search).get("t");
  return fromQuery || tg?.initDataUnsafe.start_param || null;
}

/** To'lov sahifasi: Telegram ichida tashqi brauzerda, oddiy brauzerda shu oynada ochiladi. */
export function openPayment(url: string) {
  if (tg?.openLink) tg.openLink(url);
  else window.location.assign(url);
}
