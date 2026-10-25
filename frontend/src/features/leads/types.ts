export interface Lead {
  id: number;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  parent_name: string;
  child_name: string;
  branch: number | null;
  branch_name: string | null;
  interested_course: number | null;
  course_name: string | null;
  interested_group: number | null;
  group_name: string | null;
  expected_start_date: string | null;
  source: string;
  source_display: string;
  status: string;
  status_display: string;
  assigned_to_name: string | null;
  follow_up_date: string | null;
  trial_date: string | null;
  comment: string;
  lost_reason: string;
  converted_at: string | null;
  converted_student: number | null;
  converted_student_name: string | null;
  created_at: string;
}

export interface FunnelStats {
  period_days: number;
  total: number;
  active: number;
  converted: number;
  lost: number;
  conversion_rate: number;
  stages: { status: string; label: string; count: number }[];
  lost_breakdown: { status: string; label: string; count: number }[];
}

export interface StatusHistory {
  id: number;
  old_status_display: string;
  new_status_display: string;
  changed_by_name: string | null;
  comment: string;
  created_at: string;
}

// §13.1 Voronka bosqichlari (tartib bilan)
export const FUNNEL_STAGES = [
  { value: "NEW", label: "Yangi murojaat" },
  { value: "CONTACTED", label: "Bog'lanildi" },
  { value: "MEETING_SCHEDULED", label: "Uchrashuv belgilandi" },
  { value: "VISITED", label: "Tashrif buyurdi" },
  { value: "TRIAL_SCHEDULED", label: "Sinov kuni belgilandi" },
  { value: "TRIAL_ATTENDED", label: "Sinovga keldi" },
  { value: "DOCS_PENDING", label: "Hujjatlar kutilmoqda" },
  { value: "CONTRACT_READY", label: "Shartnoma tayyor" },
  { value: "PAYMENT_PENDING", label: "To'lov kutilmoqda" },
  { value: "CONVERTED", label: "Qabul qilindi" },
] as const;

// §13.2 Yo'qotish statuslari (sabab talab qiladi)
export const LOST_STAGES = [
  { value: "NO_ANSWER", label: "Javob bermadi" },
  { value: "CALL_LATER", label: "Keyinroq bog'lanish" },
  { value: "TRIAL_MISSED", label: "Sinovga kelmadi" },
  { value: "CHOSE_OTHER", label: "Boshqa bog'chani tanladi" },
  { value: "PRICE_MISMATCH", label: "Narx mos kelmadi" },
  { value: "NO_SPACE", label: "Joy mavjud emas" },
  { value: "REJECTED", label: "Rad etildi" },
  { value: "LOST", label: "Yo'qotilgan" },
] as const;

export const SOURCE_OPTIONS = [
  { value: "INSTAGRAM", label: "Instagram", icon: "📸" },
  { value: "TELEGRAM", label: "Telegram", icon: "✈️" },
  { value: "WEBSITE", label: "Veb-sayt", icon: "🌐" },
  { value: "WALK_IN", label: "Bevosita", icon: "🚶" },
  { value: "REFERRAL", label: "Tavsiya", icon: "👥" },
  { value: "CALL", label: "Qo'ng'iroq", icon: "📞" },
  { value: "ADS", label: "Reklama", icon: "📢" },
  { value: "OTHER", label: "Boshqa", icon: "❓" },
];

export const STATUS_CLS: Record<string, string> = {
  NEW: "bg-blue-100 text-blue-700",
  CONTACTED: "bg-indigo-100 text-indigo-700",
  MEETING_SCHEDULED: "bg-purple-100 text-purple-700",
  VISITED: "bg-violet-100 text-violet-700",
  TRIAL_SCHEDULED: "bg-cyan-100 text-cyan-700",
  TRIAL_ATTENDED: "bg-teal-100 text-teal-700",
  DOCS_PENDING: "bg-amber-100 text-amber-700",
  CONTRACT_READY: "bg-orange-100 text-orange-700",
  PAYMENT_PENDING: "bg-yellow-100 text-yellow-700",
  CONVERTED: "bg-green-100 text-green-700",
  ARCHIVED: "bg-gray-100 text-gray-400",
};

export function sourceIcon(source: string): string {
  return SOURCE_OPTIONS.find((s) => s.value === source)?.icon ?? "❓";
}

export function isLostStatus(status: string): boolean {
  return LOST_STAGES.some((s) => s.value === status);
}
