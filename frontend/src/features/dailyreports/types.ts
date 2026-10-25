/** §7.4 Kunlik jurnal tiplari va konfiguratsiyasi. */

export type ReportStatusKey = "DRAFT" | "IN_PROGRESS" | "SENT" | "VIEWED" | "COMMENTED";
export type MoodKey = "HAPPY" | "CALM" | "TIRED" | "UPSET" | "SICK";
export type PortionKey = "NONE" | "PARTIAL" | "FULL";
export type SleepQualityKey = "GOOD" | "RESTLESS" | "NONE";

export interface DailyReport {
  id: number;
  student: number;
  student_name: string;
  group: number | null;
  group_name: string | null;
  report_date: string;
  status: ReportStatusKey;
  status_display: string;

  mood: MoodKey | "";
  activity_level: number | null;
  general_comment: string;

  breakfast: PortionKey | "";
  lunch: PortionKey | "";
  snack: PortionKey | "";
  water_glasses: number | null;
  meal_note: string;

  sleep_start: string | null;
  sleep_end: string | null;
  sleep_quality: SleepQualityKey | "";
  sleep_minutes: number | null;

  activities: string;
  learned_topic: string;
  achievement: string;

  toilet_count: number | null;
  clothes_changed: boolean;
  hygiene_note: string;

  temperature: string | null;
  medication_given: string;
  symptoms: string;
  nurse_note: string;

  photo_urls: string[];
  recommendation: string;

  parent_comment: string;
  parent_commented_at: string | null;

  created_by_name: string | null;
  sent_at: string | null;
  viewed_at: string | null;
}

export interface GroupDayRow {
  student_id: number;
  full_name: string;
  report: DailyReport | null;
}

export interface GroupDayResponse {
  group: { id: number; name: string };
  date: string;
  totals: { children: number; filled: number; sent: number };
  rows: GroupDayRow[];
}

export const REPORT_STATUS: Record<ReportStatusKey, { label: string; cls: string }> = {
  DRAFT:       { label: "Qoralama",           cls: "bg-gray-100 text-gray-600" },
  IN_PROGRESS: { label: "To'ldirilmoqda",     cls: "bg-amber-100 text-amber-700" },
  SENT:        { label: "Yuborildi",          cls: "bg-blue-100 text-blue-700" },
  VIEWED:      { label: "Ota-ona ko'rdi",     cls: "bg-green-100 text-green-700" },
  COMMENTED:   { label: "Izoh qoldirildi",    cls: "bg-purple-100 text-purple-700" },
};

export const MOOD: Record<MoodKey, { label: string; icon: string }> = {
  HAPPY: { label: "Xursand",   icon: "😊" },
  CALM:  { label: "Xotirjam",  icon: "🙂" },
  TIRED: { label: "Charchagan",icon: "😴" },
  UPSET: { label: "Xafa",      icon: "😟" },
  SICK:  { label: "Kasal",     icon: "🤒" },
};

export const PORTION: Record<PortionKey, { label: string; icon: string }> = {
  NONE:    { label: "Yemadi",      icon: "✕" },
  PARTIAL: { label: "Qisman",      icon: "◐" },
  FULL:    { label: "To'liq",      icon: "●" },
};

export const SLEEP_QUALITY: Record<SleepQualityKey, { label: string }> = {
  GOOD:     { label: "Yaxshi" },
  RESTLESS: { label: "Bezovta" },
  NONE:     { label: "Uxlamadi" },
};
