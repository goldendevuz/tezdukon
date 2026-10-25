/**
 * API xato xabarlarini o'qish uchun yagona manba.
 *
 * Backend (apps/common/exceptions.py) quyidagi shaklda qaytaradi:
 *   { success: false, error: "phone: This field may not be null.",
 *     detail: { phone: ["This field may not be null."] }, status_code: 400 }
 *
 * Ya'ni `detail` — OBYEKT, string emas. Uni to'g'ridan-to'g'ri ko'rsatish
 * "[object Object]" beradi. Shuning uchun avval `error` matni olinadi.
 */

function firstMessage(value: unknown): string | null {
  if (typeof value === "string") return value || null;
  if (Array.isArray(value)) {
    for (const v of value) {
      const m = firstMessage(v);
      if (m) return m;
    }
    return null;
  }
  if (value && typeof value === "object") {
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      const m = firstMessage(val);
      if (m) return key === "detail" || key === "non_field_errors" ? m : `${key}: ${m}`;
    }
  }
  return null;
}

export function extractApiError(e: any, fallback = "Xatolik yuz berdi"): string {
  // Tarmoq xatosi — javob umuman yo'q
  if (e?.response === undefined && e?.request) {
    return "Serverga ulanib bo'lmadi. Internetni tekshiring.";
  }

  const d = e?.response?.data;
  if (!d) return fallback;
  if (typeof d === "string") return d || fallback;

  // 1) Loyihaning custom handleri — tayyor, o'qiladigan matn
  if (typeof d.error === "string" && d.error.trim()) return d.error;

  // 2) Standart DRF shakllari
  return firstMessage(d.detail) ?? firstMessage(d) ?? fallback;
}
