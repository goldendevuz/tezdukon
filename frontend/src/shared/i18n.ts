import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import ru from "../locales/ru";
import uz from "../locales/uz";
import type { Locale } from "./types";

const STORAGE_KEY = "tz.locale";

function stored(): Locale | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "uz" || v === "ru" ? v : null;
  } catch {
    return null;
  }
}

export function initI18n(fallback: Locale = "uz") {
  const lng = stored() ?? fallback;
  i18n.use(initReactI18next).init({
    resources: { uz: { translation: uz }, ru: { translation: ru } },
    lng,
    fallbackLng: "uz",
    interpolation: { escapeValue: false },
  });
  document.documentElement.lang = lng;
  return i18n;
}

export function setLocale(lng: Locale) {
  i18n.changeLanguage(lng);
  document.documentElement.lang = lng;
  try {
    localStorage.setItem(STORAGE_KEY, lng);
  } catch {
    /* brauzer xotirasi yopiq bo'lishi mumkin */
  }
}

export function currentLocale(): Locale {
  return i18n.language === "ru" ? "ru" : "uz";
}

/** Mahsulot/toifa kabi ikki tilli maydondan joriy tildagisini oladi. */
export function pick<T extends { name_uz: string; name_ru: string }>(obj: T): string {
  return currentLocale() === "ru" ? obj.name_ru : obj.name_uz;
}
