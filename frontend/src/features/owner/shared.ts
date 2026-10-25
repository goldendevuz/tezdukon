import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/axios";

export interface BranchStat {
  id: number; name: string;
  total_income: number; total_expense: number; net_profit: number;
  active_students: number; trial_students: number; active_groups: number; total_debt: number;
}
export interface DashData {
  overview?: { students?: { active: number; total: number }; groups?: { active: number } };
  financial?: { today_income: number; monthly_income: number; monthly_expense: number; monthly_net_profit: number; income_by_method?: Record<string, { label: string; amount: number }> };
  debt?: { total_debt: number; debtor_count: number };
  attendance?: { today_rate: number; today_present: number; today_total: number };
}

export type Period = "today" | "month";

export interface Ctx {
  dash?: DashData;
  branches: BranchStat[];
  isLoading: boolean;
  error: boolean;
  period: Period;
  branchName?: string; // tanlangan filial nomi (scope qilinganda)
}

/** Butun-tashkilot dashboard'ini bitta filialga moslashtirish (branch-comparison qatoridan). */
export function scopeToBranch(dash: DashData | undefined, b: BranchStat | undefined): DashData | undefined {
  if (!dash || !b) return dash;
  return {
    ...dash,
    financial: { ...(dash.financial || { today_income: 0, monthly_income: 0, monthly_expense: 0, monthly_net_profit: 0 }), monthly_income: b.total_income, monthly_expense: b.total_expense, monthly_net_profit: b.net_profit },
    overview: { students: { active: b.active_students, total: dash.overview?.students?.total ?? b.active_students }, groups: { active: b.active_groups } },
    debt: { total_debt: b.total_debt, debtor_count: b.total_debt > 0 ? (dash.debt?.debtor_count ?? 0) : 0 },
  };
}

export interface Analytics {
  months: number;
  generated_at: string;
  trend: { month: string; income: number; expense: number; profit: number }[];
  trend_prev: { income: number; profit: number }[];
  forecast: { month: string; income: number; low: number; high: number };
  enrollment: { month: string; new: number }[];
  attendance_trend: { month: string; rate: number }[];
  income_by_method: { name: string; value: number }[];
  expense_by_category: { name: string; value: number }[];
  collection: { expected: number; collected: number; rate: number };
  debt_aging: { name: string; value: number }[];
  payroll: { amount: number; ratio: number; month: string };
  capacity: { total: number; filled: number; free: number; occupancy: number; waitlist: number };
  revenue_by_course: { name: string; value: number }[];
  cohort: { month: string; enrolled: number; active: number; retention: number }[];
  attendance_by_weekday: { day: string; rate: number }[];
  attendance_by_status: { name: string; value: number }[];
  status_dist: { name: string; value: number; key: string }[];
  gender_dist: { name: string; value: number }[];
  age_dist: { name: string; value: number }[];
  lead_funnel: { name: string; value: number }[];
  top_groups: { name: string; students: number; capacity: number; occupancy: number; revenue: number }[];
  kpis: {
    income: { value: number; delta: number | null };
    profit: { value: number; delta: number | null };
    active_students: { value: number; delta: number | null };
    attendance: { value: number; delta: number | null };
    debt: { value: number; debtor_count: number };
  };
  sparklines: { income: number[]; profit: number[]; attendance: number[]; students: number[] };
  metrics: {
    churn: number; conversion: number; avg_check: number; teacher_load: number;
    avg_occupancy: number; new_this_month: number; left_this_month: number;
  };
  insights: { tone: "good" | "bad" | "warning" | "info"; text: string }[];
}

export interface AnalyticsRange { months: number; from?: string; to?: string }

export function useOwnerAnalytics(branch?: string, range: AnalyticsRange = { months: 12 }) {
  const custom = range.from && range.to;
  const qs = custom ? `from=${range.from}&to=${range.to}` : `months=${range.months}`;
  return useQuery<Analytics>({
    queryKey: ["owner-analytics", branch || "", custom ? `${range.from}:${range.to}` : range.months],
    queryFn: () => api.get(`/owner/analytics/?${qs}${branch ? `&branch=${branch}` : ""}`).then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });
}

export function useOwnerData() {
  const dash = useQuery<DashData>({ queryKey: ["owner-dashboard"], queryFn: () => api.get("/owner/dashboard/").then((r) => r.data), staleTime: 5 * 60 * 1000 });
  const branches = useQuery<BranchStat[]>({ queryKey: ["branch-comparison"], queryFn: () => api.get("/owner/branch-comparison/").then((r) => r.data), staleTime: 5 * 60 * 1000 });
  return {
    dash: dash.data,
    branches: branches.data ?? [],
    isLoading: dash.isLoading || branches.isLoading,
    error: !!(dash.error || branches.error),
  };
}

export const fmt = (n: number) => new Intl.NumberFormat("uz-UZ").format(Math.round(n || 0));
export const fmtM = (n: number) => {
  const v = n || 0;
  if (Math.abs(v) >= 1_000_000) return `${(v / 1_000_000).toFixed(1)} mln`;
  if (Math.abs(v) >= 1_000) return `${Math.round(v / 1_000)} ming`;
  return fmt(v);
};

/** Ma'lumotdan olingan "e'tibor talab qiladigan" insightlar. */
export interface Insight { id: string; tone: "danger" | "warning" | "info"; title: string; detail: string; link: string; cta: string; }
export function deriveInsights(dash: DashData | undefined, branches: BranchStat[]): Insight[] {
  const out: Insight[] = [];
  const debt = dash?.debt;
  if (debt && debt.total_debt > 0) {
    out.push({ id: "debt", tone: "danger", title: `${debt.debtor_count} ta qarzdor`, detail: `Jami ${fmtM(debt.total_debt)} so'm to'lov muddati o'tgan`, link: "/debtors", cta: "Ko'rish" });
  }
  const loss = branches.filter((b) => b.net_profit < 0).sort((a, b) => a.net_profit - b.net_profit);
  if (loss.length) {
    out.push({ id: "loss", tone: "warning", title: `${loss.length} filial zararda`, detail: `Eng katta: ${loss[0].name} (${fmtM(loss[0].net_profit)})`, link: "/branches", cta: "Tahlil" });
  }
  const att = dash?.attendance;
  if (att && att.today_total > 0 && att.today_rate < 70) {
    out.push({ id: "att", tone: "warning", title: `Bugungi davomat past (${att.today_rate}%)`, detail: `${att.today_present}/${att.today_total} bola keldi`, link: "/attendance", cta: "Davomat" });
  }
  return out;
}
