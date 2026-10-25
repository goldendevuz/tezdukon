/**
 * Davomat statuslari uchun yagona konfiguratsiya — rang, icon, label.
 * Barcha davomat komponentlari shu yerdan foydalanadi.
 */

/** §12.2 — bola davomat statuslari (+ NOT_MARKED faqat UI uchun). */
export type AttendanceStatus =
  | "PRESENT"
  | "ABSENT"
  | "EXCUSED"
  | "UNEXCUSED"
  | "LATE"
  | "SICK"
  | "ON_VACATION"
  | "EARLY_LEAVE"
  | "NOT_PICKED_UP"
  | "NOT_MARKED";

export interface StatusMeta {
  label: string;
  short: string;
  icon: string;
  cell: string; // grid katak foni + matn
  solid: string; // to'liq tugma foni
  soft: string; // yumshoq pill
  dot: string; // legend nuqtasi
}

export const STATUS_CONFIG: Record<AttendanceStatus, StatusMeta> = {
  PRESENT: {
    label: "Keldi", short: "Keldi", icon: "✅",
    cell: "bg-emerald-50 text-emerald-700",
    solid: "bg-emerald-500 text-white", soft: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500",
  },
  ABSENT: {
    label: "Kelmadi", short: "Yo'q", icon: "❌",
    cell: "bg-rose-50 text-rose-700",
    solid: "bg-rose-500 text-white", soft: "bg-rose-50 text-rose-700", dot: "bg-rose-500",
  },
  EXCUSED: {
    label: "Uzrli", short: "Uzrli", icon: "🟡",
    cell: "bg-amber-50 text-amber-700",
    solid: "bg-amber-400 text-white", soft: "bg-amber-50 text-amber-700", dot: "bg-amber-400",
  },
  UNEXCUSED: {
    label: "Uzrsiz", short: "Uzrsiz", icon: "⚠️",
    cell: "bg-red-100 text-red-800",
    solid: "bg-red-600 text-white", soft: "bg-red-100 text-red-800", dot: "bg-red-600",
  },
  LATE: {
    label: "Kechikdi", short: "Kech", icon: "🟠",
    cell: "bg-orange-50 text-orange-700",
    solid: "bg-orange-500 text-white", soft: "bg-orange-50 text-orange-700", dot: "bg-orange-500",
  },
  SICK: {
    label: "Kasal", short: "Kasal", icon: "🤒",
    cell: "bg-purple-50 text-purple-700",
    solid: "bg-purple-500 text-white", soft: "bg-purple-50 text-purple-700", dot: "bg-purple-500",
  },
  ON_VACATION: {
    label: "Ta'tilda", short: "Ta'til", icon: "🌴",
    cell: "bg-teal-50 text-teal-700",
    solid: "bg-teal-500 text-white", soft: "bg-teal-50 text-teal-700", dot: "bg-teal-500",
  },
  EARLY_LEAVE: {
    label: "Erta ketdi", short: "Erta", icon: "🚪",
    cell: "bg-sky-50 text-sky-700",
    solid: "bg-sky-500 text-white", soft: "bg-sky-50 text-sky-700", dot: "bg-sky-500",
  },
  NOT_PICKED_UP: {
    label: "Hali olib ketilmagan", short: "Kutmoqda", icon: "⏳",
    cell: "bg-orange-50 text-orange-700",
    solid: "bg-orange-500 text-white", soft: "bg-orange-50 text-orange-700", dot: "bg-orange-500",
  },
  NOT_MARKED: {
    label: "Belgilanmagan", short: "—", icon: "⚪",
    cell: "bg-gray-50 text-gray-300",
    solid: "bg-gray-200 text-gray-600", soft: "bg-gray-100 text-gray-400", dot: "bg-gray-300",
  },
};

/** Picker'da tanlanadigan statuslar (NOT_MARKED'siz). */
export const SELECTABLE_STATUSES: AttendanceStatus[] = [
  "PRESENT", "LATE", "EARLY_LEAVE", "NOT_PICKED_UP",
  "ABSENT", "UNEXCUSED", "EXCUSED", "SICK", "ON_VACATION",
];

/** "Kelgan" deb hisoblanadigan statuslar (davomat foizi uchun) — backend bilan bir xil. */
export const PRESENT_STATUSES: AttendanceStatus[] = [
  "PRESENT", "LATE", "EARLY_LEAVE", "NOT_PICKED_UP",
];

/** Sabab majburiy bo'lgan statuslar. */
export const REASON_REQUIRED: AttendanceStatus[] = ["EXCUSED", "LATE", "SICK", "ON_VACATION"];

export const LOCK_ICON = "🔒";

// ── Monthly grid API tiplari ──────────────────────────────

export interface LessonDay {
  date: string; // ISO
  weekday: string;
  start_time: string;
  end_time: string;
  is_today: boolean;
  is_canceled: boolean;
  is_editable_for_current_user: boolean;
}

export interface CellData {
  id: number | null;
  status: AttendanceStatus;
  reason: string;
  is_locked: boolean;
}

export interface StudentRow {
  id: number;
  full_name: string;
  attendance: Record<string, CellData>;
}

export interface MonthlyResponse {
  group: { id: number; name: string };
  teacher: string | null;
  month: string;
  lesson_days: LessonDay[];
  students: StudentRow[];
}

export const MONTHS_UZ = [
  "", "Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun",
  "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr",
];

export function isReasonRequired(status: AttendanceStatus): boolean {
  return REASON_REQUIRED.includes(status);
}

/**
 * Eski importlarni buzmaslik uchun re-export.
 * Asl amalga oshirish: src/api/errors.ts
 */
export { extractApiError } from "@/api/errors";
