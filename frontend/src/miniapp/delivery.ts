import { currentLocale } from "../shared/i18n";
import type { ShopInfo } from "./App";

/** Do'kon yozgan yetkazish shartlari, mijoz tilida (ruschasi bo'lmasa — o'zbekchasi). */
export function pickNote(shop: ShopInfo): string | null {
  return (currentLocale() === "ru" && shop.delivery_note_ru) || shop.delivery_note_uz;
}
