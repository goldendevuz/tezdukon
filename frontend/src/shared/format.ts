import i18n from "i18next";

export function money(value: number): string {
  const n = new Intl.NumberFormat("ru-RU").format(value).replace(/ /g, " ");
  return `${n} ${i18n.t("common.sum")}`;
}

export function qty(value: string | number, unit: "pcs" | "kg"): string {
  const n = Number(value);
  const shown = Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/0+$/, "");
  return `${shown} ${i18n.t(unit === "kg" ? "common.kg" : "common.pcs")}`;
}

export function dateTime(iso: string): string {
  return new Intl.DateTimeFormat(i18n.language === "ru" ? "ru-RU" : "uz-UZ", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}
