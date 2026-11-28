/** Brauzerdagi xaridorning tokeni — shu qurilmada saqlanadi (buyurtmalar tarixi uchun). */
const key = (slug: string) => `tz.guest.${slug}`;

export function loadGuest(slug: string): string | null {
  try {
    return localStorage.getItem(key(slug));
  } catch {
    return null;
  }
}

export function saveGuest(slug: string, token: string | null) {
  try {
    if (token) localStorage.setItem(key(slug), token);
    else localStorage.removeItem(key(slug));
  } catch {
    /* xotira yopiq bo'lsa token faqat shu sahifada yashaydi */
  }
}
