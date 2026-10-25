import { currentLocale } from "../shared/i18n";

const pad = (n: number) => String(n).padStart(2, "0");

// Brauzerlarda `uz` lokali ma'lumotlari to'liq emas (oy nomi o'rniga "M10" chiqadi) — o'zbekcha nomlar o'zimizda.
export const UZ_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const UZ_WEEKDAYS_SHORT = ["yak", "dush", "sesh", "chor", "pay", "juma", "shan"]; // Date.getUTCDay(): 0 = yakshanba
const isRu = () => currentLocale() === "ru";

/** Tenant vaqt zonasidagi bugungi sana: "2026-10-25" */
export function todayIn(tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
}

/** ISO vaqtni tenant vaqt zonasida "HH:MM" ko'rinishida */
export function timeIn(iso: string | null, tz: string): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz }).format(new Date(iso));
}

export function hoursBetween(from: string | null, to: string | null): number | null {
  if (!from || !to) return null;
  return Math.max(0, (new Date(to).getTime() - new Date(from).getTime()) / 3_600_000);
}

export const monthOf = (isoDate: string) => isoDate.slice(0, 7);

export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

export function shiftDay(date: string, delta: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const x = new Date(Date.UTC(y, m - 1, d + delta));
  return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
}

export function daysInMonth(key: string): number {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export const dayKey = (month: string, day: number) => `${month}-${pad(day)}`;

export function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  const label = isRu()
    ? new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)))
    : `${UZ_MONTHS[m - 1]} ${y}`;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function dateLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (isRu()) return new Intl.DateTimeFormat("ru-RU", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" }).format(date);
  return `${d}-${UZ_MONTHS[m - 1]}, ${UZ_WEEKDAYS_SHORT[date.getUTCDay()]}`;
}

/** Dushanba=0 … Yakshanba=6 */
export function weekdayIndex(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}
