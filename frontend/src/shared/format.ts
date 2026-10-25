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

const UZ_MONTHS_SHORT = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"];

/** "25 okt, 23:25". O'zbekcha oy nomlari o'zimizda — brauzer `uz` lokali ishonchsiz ("M10" chiqarishi mumkin). */
export function dateTime(iso: string): string {
  const d = new Date(iso);
  if (i18n.language === "ru") {
    return new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(d);
  }
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  return `${d.getDate()} ${UZ_MONTHS_SHORT[d.getMonth()]}, ${time}`;
}
