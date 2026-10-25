/**
 * O'zbekiston telefon raqamlari uchun yagona formatlash yordamchisi.
 *
 * Ko'rinish (shablon):  +998 (90) 123 45-67
 * Bazada / qo'ng'iroq / nusxa:  +998901234567  (oddiy, bo'sh joysiz)
 *
 * `phoneDigits` — 998 prefiks olib tashlangan, 9 ta muhim raqam.
 * `phoneStored` — bazaga yoziladigan oddiy shakl (+998XXXXXXXXX).
 * `phoneDial`   — tel: va nusxa uchun (phoneStored bilan bir xil).
 * `phoneDisplay`— shablon bo'yicha chiroyli ko'rinish (qisman kiritishda ham ishlaydi).
 */

export function phoneDigits(raw?: string | null): string {
  let d = (raw ?? "").replace(/\D/g, "");
  if (d.startsWith("998")) d = d.slice(3);
  return d.slice(0, 9);
}

export function phoneStored(raw?: string | null): string {
  const d = phoneDigits(raw);
  return d ? "+998" + d : "";
}

export function phoneDial(raw?: string | null): string {
  return phoneStored(raw);
}

export function phoneDisplay(raw?: string | null): string {
  const d = phoneDigits(raw);
  if (!d) return "";
  // "Dangasa" formatlash — ajratuvchi (`)`, bo'shliq, `-`) faqat undan keyin raqam bo'lganda qo'shiladi.
  // Shu tufayli qatorning oxirgi belgisi doim raqam bo'ladi va backspace formatlash belgisiga
  // "tralib" qolmaydi (masalan `+998 (90` — `)` yo'q, raqamni bemalol o'chirish mumkin).
  let out = "+998 (" + d.slice(0, 2);
  if (d.length > 2) out += ") " + d.slice(2, 5);
  if (d.length > 5) out += " " + d.slice(5, 7);
  if (d.length > 7) out += "-" + d.slice(7, 9);
  return out;
}
