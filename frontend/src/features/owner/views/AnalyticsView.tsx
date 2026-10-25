import { useState, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  ResponsiveContainer, ComposedChart, BarChart, Bar, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, PieChart, Pie, Cell, AreaChart, Area, LineChart, ReferenceLine,
} from "recharts";
import {
  TrendingUp, TrendingDown, Wallet, PiggyBank, Users, CalendarCheck, AlertTriangle,
  ArrowRight, Minus, Target, Download, SlidersHorizontal, Printer, FileSpreadsheet,
  GripVertical, Eye, EyeOff, RotateCcw, Check, Sparkles, X, Building2, RefreshCw,
  GitCompareArrows, Bell, Coins, Armchair,
} from "lucide-react";
import { useBranchStore } from "@/store/branchStore";
import { useOwnerAnalytics, useOwnerData, fmt, fmtM, type Ctx } from "../shared";
import { useLocalPref, cn, exportCsv } from "@/lib/cmd";
import { Menu } from "@/components/ui";

// Neon "analytics hub" palitrasi — yorqin siyan/binafsha/apelsin (rasmdagi uslub)
const C = { income: "#22d3ee", expense: "#fb923c", profit: "#a855f7", prev: "#64748b" };
const PIE = ["#22d3ee", "#a855f7", "#3b82f6", "#2dd4bf", "#fb923c", "#f472b6", "#818cf8", "#38bdf8"];
const AGING = ["#2dd4bf", "#fbbf24", "#fb923c", "#f43f5e"];

function useDark() {
  const [dark, setDark] = useState(() => typeof document !== "undefined" && document.documentElement.classList.contains("dark"));
  useEffect(() => {
    const o = new MutationObserver(() => setDark(document.documentElement.classList.contains("dark")));
    o.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => o.disconnect();
  }, []);
  return dark;
}

function Spark({ data, color }: { data: number[]; color: string }) {
  const d = data.slice(-8);
  if (d.length < 2) return null;
  const min = Math.min(...d), max = Math.max(...d), rng = max - min || 1;
  const pts = d.map((v, i) => `${(i / (d.length - 1)) * 100},${26 - ((v - min) / rng) * 22 - 2}`).join(" ");
  return <svg viewBox="0 0 100 26" preserveAspectRatio="none" className="w-full h-6 mt-1"><polyline points={pts} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>;
}

function Delta({ v, unit = "%", goodUp = true, suffix }: { v: number | null; unit?: string; goodUp?: boolean; suffix?: string }) {
  if (v === null || v === undefined) return <span className="text-[11px] text-gray-300 inline-flex items-center gap-0.5"><Minus className="w-3 h-3" /></span>;
  const up = v > 0, flat = v === 0;
  const good = flat ? "neutral" : up === goodUp ? "good" : "bad";
  const cls = good === "good" ? "text-green-600" : good === "bad" ? "text-rose-600" : "text-gray-400";
  const Icon = flat ? Minus : up ? TrendingUp : TrendingDown;
  return <span className={cn("text-[11px] font-medium inline-flex items-center gap-0.5 tabular-nums", cls)}><Icon className="w-3 h-3" />{up ? "+" : ""}{v}{unit}{suffix}</span>;
}

function Card({ title, sub, children, action }: { title: string; sub?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-4 md:p-5 h-full dark:ring-1 dark:ring-white/[0.06] dark:shadow-[0_10px_40px_-12px_rgba(0,0,0,0.6)]">
      <div className="flex items-baseline justify-between mb-3 gap-2">
        <div className="min-w-0"><h3 className="text-sm font-semibold text-gray-900 truncate">{title}</h3>{sub && <p className="text-[11px] text-gray-400 mt-0.5">{sub}</p>}</div>
        {action}
      </div>
      {children}
    </div>
  );
}
function Empty() { return <div className="h-[180px] flex items-center justify-center text-sm text-gray-400">Ma'lumot yo'q</div>; }

const ALL_WIDGETS: { key: string; label: string; span: "full" | "half" | "third" }[] = [
  { key: "trend", label: "Moliyaviy trend", span: "full" },
  { key: "insights", label: "Avtomatik xulosa", span: "half" },
  { key: "metrics", label: "Biznes ko'rsatkichlari", span: "half" },
  { key: "collection", label: "Yig'ilish darajasi", span: "third" },
  { key: "payroll", label: "Maosh ulushi", span: "third" },
  { key: "capacity", label: "Sig'im va bo'sh joylar", span: "third" },
  { key: "expense", label: "Xarajat tarkibi", span: "half" },
  { key: "revenue", label: "Daromad — kurs bo'yicha", span: "half" },
  { key: "aging", label: "Qarzdorlik yoshi", span: "third" },
  { key: "method", label: "To'lov usullari", span: "third" },
  { key: "status", label: "Bolalar holati", span: "third" },
  { key: "enrollment", label: "Yangi qabullar", span: "half" },
  { key: "attendance", label: "Davomat trendi", span: "half" },
  { key: "attWeekday", label: "Davomat — hafta kuni", span: "third" },
  { key: "attStatus", label: "Davomat — sabab", span: "third" },
  { key: "age", label: "Yosh taqsimoti", span: "third" },
  { key: "cohort", label: "Kohort / retention", span: "half" },
  { key: "branches", label: "Filiallar solishtiruvi", span: "half" },
  { key: "funnel", label: "Qabul voronkasi", span: "half" },
  { key: "groups", label: "Eng band guruhlar", span: "half" },
];
const SPAN_CLS: Record<string, string> = { full: "col-span-6", half: "col-span-6 lg:col-span-3", third: "col-span-6 md:col-span-3 lg:col-span-2" };
const PERIODS = [{ v: 3, l: "3 oy" }, { v: 6, l: "6 oy" }, { v: 12, l: "12 oy" }, { v: 24, l: "24 oy" }];

interface Targets { income: number; attendance: number; occupancy: number; debtMax: number }

export default function AnalyticsView({ isLoading: dashLoading, branchName }: Ctx) {
  const navigate = useNavigate();
  const dark = useDark();
  const qc = useQueryClient();
  const { activeBranch, setActiveBranch } = useBranchStore();
  const [months, setMonths] = useLocalPref<number>("owner:analytics:months", 12);
  const [custom, setCustom] = useLocalPref<{ from: string; to: string } | null>("owner:analytics:custom", null);
  const [compare, setCompare] = useLocalPref<boolean>("owner:analytics:compare", false);
  const [targets, setTargets] = useLocalPref<Targets>("owner:analytics:targets", { income: 0, attendance: 0, occupancy: 0, debtMax: 0 });
  const [cfg, setCfg] = useLocalPref<{ order: string[]; hidden: string[] }>("owner:analytics:widgets", { order: ALL_WIDGETS.map((w) => w.key), hidden: [] });
  const [customizing, setCustomizing] = useState(false);
  const [showTargets, setShowTargets] = useState(false);
  const dragIdx = useRef<number | null>(null);

  // Custom sana qoralamasi — terish paytida so'rov yubormaydi; faqat "Qo'llash"/Enter'da qo'llanadi
  const [dateDraft, setDateDraft] = useState<{ from: string; to: string }>({ from: custom?.from ?? "", to: custom?.to ?? "" });
  useEffect(() => { setDateDraft({ from: custom?.from ?? "", to: custom?.to ?? "" }); }, [custom?.from, custom?.to]);
  const draftChanged = dateDraft.from !== (custom?.from ?? "") || dateDraft.to !== (custom?.to ?? "");
  const applyDates = () => { if (dateDraft.from && dateDraft.to) setCustom({ from: dateDraft.from, to: dateDraft.to }); };

  // custom oraliq: ikkala sana ham bo'lsa ishlatamiz; teskari kiritilsa almashtiramiz (aks holda backend bo'sh oyna oladi)
  const range = custom?.from && custom?.to
    ? (custom.from <= custom.to ? { months, from: custom.from, to: custom.to } : { months, from: custom.to, to: custom.from })
    : { months };
  const { data: a, isLoading, isFetching, isError, refetch } = useOwnerAnalytics(activeBranch || undefined, range);
  const { branches: allBranches } = useOwnerData();
  const loading = (isLoading || dashLoading) && !isError;
  const resetFilters = () => { setCustom(null); setMonths(12); setActiveBranch(""); };

  useEffect(() => {
    const missing = ALL_WIDGETS.map((w) => w.key).filter((k) => !cfg.order.includes(k));
    if (missing.length) setCfg((c) => ({ ...c, order: [...c.order, ...missing] }));
  }, []); // eslint-disable-line

  const grid = dark ? "#2a2f3d" : "#e8e8ef";
  const tick = { fontSize: 11, fill: dark ? "#8a90a3" : "#9aa0b0" };
  const catTick = { fontSize: 12, fill: dark ? "#8a90a3" : "#9aa0b0" };
  const tipStyle = { borderRadius: 10, border: `1px solid ${grid}`, fontSize: 12, background: dark ? "#171a23" : "#fff", color: dark ? "#eef0f6" : "#111" };

  // Xato holati — skeleton'da qotib qolmaslik uchun chiqish yo'li (filtrni tozalash / qayta urinish)
  if (isError || (!loading && !a)) {
    return (
      <div className="px-4 md:px-6 pb-8">
        <div className="bg-white border border-rose-200 rounded-xl p-8 text-center max-w-lg mx-auto">
          <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto mb-3" />
          <p className="font-semibold text-gray-900 mb-1">Ma'lumotni yuklab bo'lmadi</p>
          <p className="text-sm text-gray-500 mb-4">Tanlangan sana oralig'i yoki filtrда muammo bo'lishi mumkin. Filtrlarni tozalab qayta urinib ko'ring.</p>
          <div className="flex items-center justify-center gap-2">
            <button onClick={() => { resetFilters(); setTimeout(() => refetch(), 50); }} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary-600 text-white text-sm font-medium hover:bg-primary-700"><RotateCcw className="w-4 h-4" /> Filtrlarni tozalash</button>
            <button onClick={() => refetch()} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50"><RefreshCw className="w-4 h-4" /> Qayta urinish</button>
          </div>
        </div>
      </div>
    );
  }
  if (loading || !a) {
    return (
      <div className="px-4 md:px-6 pb-8 space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">{[...Array(5)].map((_, i) => <div key={i} className="h-28 bg-white border border-gray-200 rounded-xl animate-pulse" />)}</div>
        <div className="h-72 bg-white border border-gray-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  const k = a.kpis;
  const kpiCards = [
    { key: "income", label: "Oylik tushum", value: fmtM(k.income.value), unit: "so'm", delta: <Delta v={k.income.delta} />, spark: a.sparklines.income, color: C.income, icon: Wallet, tone: "text-gray-900", to: "/payments" },
    { key: "profit", label: "Sof foyda", value: fmtM(k.profit.value), unit: "so'm", delta: <Delta v={k.profit.delta} />, spark: a.sparklines.profit, color: C.profit, icon: PiggyBank, tone: k.profit.value < 0 ? "text-rose-600" : "text-gray-900", to: "/reports" },
    { key: "students", label: "Faol bolalar", value: fmt(k.active_students.value), unit: "ta", delta: <Delta v={k.active_students.delta} unit="" suffix=" ta" />, spark: a.sparklines.students, color: C.income, icon: Users, tone: "text-gray-900", to: "/students" },
    { key: "att", label: "Bugungi davomat", value: `${k.attendance.value}`, unit: "%", delta: <Delta v={k.attendance.delta} unit="pp" />, spark: a.sparklines.attendance, color: C.profit, icon: CalendarCheck, tone: "text-gray-900", to: "/attendance" },
    { key: "debt", label: "Qarzdorlik", value: fmtM(k.debt.value), unit: "so'm", delta: <span className="text-[11px] text-rose-500 font-medium">{k.debt.debtor_count} qarzdor</span>, spark: null, color: C.expense, icon: AlertTriangle, tone: k.debt.value > 0 ? "text-rose-600" : "text-gray-900", to: "/debtors" },
  ];

  const branchData = allBranches.map((b) => ({ id: b.id, name: b.name.replace(" filiali", ""), Tushum: Math.round(b.total_income), Xarajat: Math.round(b.total_expense), Foyda: Math.round(b.net_profit) }));

  // Trend + oldingi davr overlay + prognoz
  const trendData: any[] = a.trend.map((t, i) => ({ ...t, prevIncome: a.trend_prev[i]?.income ?? null, prevProfit: a.trend_prev[i]?.profit ?? null }));
  trendData.push({ month: a.forecast.month, income: null, expense: null, profit: null, forecast: a.forecast.income, prevIncome: null, prevProfit: null });

  const exportCsvData = () => exportCsv("analitik-trend", a.trend, [
    { key: "month", label: "Oy", value: (r) => r.month }, { key: "income", label: "Tushum", value: (r) => r.income },
    { key: "expense", label: "Xarajat", value: (r) => r.expense }, { key: "profit", label: "Sof foyda", value: (r) => r.profit },
  ]);

  const tMetrics = [
    { l: "Ketish (churn)", v: `${a.metrics.churn}%`, bad: a.metrics.churn >= 10 },
    { l: "Lead konversiyasi", v: `${a.metrics.conversion}%`, bad: false },
    { l: "O'rtacha chek", v: fmtM(a.metrics.avg_check), bad: false },
    { l: "O'qituvchi yuklamasi", v: `${a.metrics.teacher_load} bola`, bad: a.metrics.teacher_load > 15 },
    { l: "O'rtacha to'ldirilganlik", v: `${a.metrics.avg_occupancy}%`, bad: a.metrics.avg_occupancy < 50 },
    { l: "Bu oy: +qabul / −ketgan", v: `+${a.metrics.new_this_month} / −${a.metrics.left_this_month}`, bad: false },
  ];

  // Ogohlantirishlar — maqsadlar chegaraga aylanadi
  const alerts: string[] = [];
  if (targets.attendance > 0 && k.attendance.value < targets.attendance) alerts.push(`Davomat maqsaddan past: ${k.attendance.value}% (maqsad ${targets.attendance}%)`);
  if (targets.occupancy > 0 && a.metrics.avg_occupancy < targets.occupancy) alerts.push(`To'ldirilganlik past: ${a.metrics.avg_occupancy}% (maqsad ${targets.occupancy}%)`);
  if (targets.income > 0 && k.income.value < targets.income) alerts.push(`Tushum maqsaddan past: ${fmtM(k.income.value)} (maqsad ${fmtM(targets.income)})`);
  if (targets.debtMax > 0 && k.debt.value > targets.debtMax) alerts.push(`Qarzdorlik chegaradan yuqori: ${fmtM(k.debt.value)} (chegara ${fmtM(targets.debtMax)})`);

  const collRate = a.collection.rate;

  const renderWidget = (key: string): ReactNode => {
    switch (key) {
      case "trend": return (
        <Card title="Moliyaviy trend" sub={`${a.months} oy · tushum, xarajat, foyda${compare ? " · oldingi davr bilan" : ""} · prognoz`}>
          <ResponsiveContainer width="100%" height={290}>
            <ComposedChart data={trendData} barGap={2} barCategoryGap="26%">
              <defs>
                <linearGradient id="barCyan" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.income} stopOpacity={0.95} /><stop offset="100%" stopColor={C.income} stopOpacity={0.35} /></linearGradient>
                <linearGradient id="barOrange" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.expense} stopOpacity={0.95} /><stop offset="100%" stopColor={C.expense} stopOpacity={0.35} /></linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} />
              <XAxis dataKey="month" tick={catTick} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={fmtM} tick={tick} axisLine={false} tickLine={false} width={52} />
              <Tooltip formatter={(v: number, n: string) => [`${fmt(v)} so'm`, n]} contentStyle={tipStyle} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
              {targets.income > 0 && <ReferenceLine y={targets.income} stroke={C.profit} strokeDasharray="5 4" label={{ value: `Maqsad ${fmtM(targets.income)}`, position: "insideTopRight", fontSize: 10, fill: C.profit }} />}
              <Bar name="Tushum" dataKey="income" fill="url(#barCyan)" radius={[5, 5, 0, 0]} maxBarSize={26} />
              <Bar name="Xarajat" dataKey="expense" fill="url(#barOrange)" radius={[5, 5, 0, 0]} maxBarSize={26} />
              <Line name="Sof foyda" type="monotone" dataKey="profit" stroke={C.profit} strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} connectNulls={false} />
              {compare && <Line name="Oldingi tushum" type="monotone" dataKey="prevIncome" stroke={C.prev} strokeWidth={2} strokeDasharray="4 3" dot={false} connectNulls />}
              <Line name={`Prognoz (${fmtM(a.forecast.low)}–${fmtM(a.forecast.high)})`} type="monotone" dataKey="forecast" stroke={C.income} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 4 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </Card>
      );
      case "insights": return (
        <Card title="Avtomatik xulosa" sub="ma'lumotdan olingan diqqat nuqtalari" action={<Sparkles className="w-4 h-4 text-primary-500" />}>
          {a.insights.length === 0 ? <div className="py-8 text-center text-sm text-gray-400">Hammasi barqaror</div> : (
            <div className="space-y-2">{a.insights.map((ins, i) => {
              const c = ins.tone === "bad" ? "border-rose-100 bg-rose-50/50 text-rose-700" : ins.tone === "good" ? "border-green-100 bg-green-50/50 text-green-700" : ins.tone === "warning" ? "border-amber-100 bg-amber-50/50 text-amber-700" : "border-blue-100 bg-blue-50/50 text-blue-700";
              return <div key={i} className={cn("rounded-lg border px-3 py-2 text-sm", c)}>{ins.text}</div>;
            })}</div>
          )}
        </Card>
      );
      case "metrics": return (
        <Card title="Biznes ko'rsatkichlari" sub="operatsion samaradorlik">
          <div className="grid grid-cols-2 gap-3">{tMetrics.map((m) => (
            <div key={m.l} className="rounded-lg border border-gray-100 bg-gray-50/60 p-3"><p className="text-[11px] text-gray-500 truncate">{m.l}</p><p className={cn("text-lg font-bold tabular-nums mt-0.5", m.bad ? "text-rose-600" : "text-gray-900")}>{m.v}</p></div>
          ))}</div>
        </Card>
      );
      case "collection": return (
        <Card title="Yig'ilish darajasi" sub="joriy oy · kutilgan vs yig'ilgan" action={<Coins className="w-4 h-4 text-primary-500" />}>
          <div className="flex items-center gap-4">
            <div className="relative w-24 h-24 shrink-0">
              <svg viewBox="0 0 36 36" className="w-24 h-24 -rotate-90"><circle cx="18" cy="18" r="15.5" fill="none" stroke={grid} strokeWidth="3.5" /><circle cx="18" cy="18" r="15.5" fill="none" stroke={collRate >= 80 ? C.profit : collRate >= 50 ? C.income : C.expense} strokeWidth="3.5" strokeDasharray={`${Math.min(collRate, 100) * 0.974} 100`} strokeLinecap="round" /></svg>
              <div className="absolute inset-0 flex items-center justify-center"><span className="text-xl font-bold tabular-nums text-gray-900">{collRate}%</span></div>
            </div>
            <div className="text-sm space-y-1.5">
              <div><p className="text-[11px] text-gray-400">Yig'ilgan</p><p className="font-semibold text-green-700 tabular-nums">{fmtM(a.collection.collected)} so'm</p></div>
              <div><p className="text-[11px] text-gray-400">Kutilgan</p><p className="font-semibold text-gray-700 tabular-nums">{fmtM(a.collection.expected)} so'm</p></div>
            </div>
          </div>
        </Card>
      );
      case "payroll": return (
        <Card title="Maosh ulushi" sub={`${a.payroll.month} · tushumga nisbatan`}>
          <div className="flex items-center gap-4">
            <div className="relative w-24 h-24 shrink-0">
              <svg viewBox="0 0 36 36" className="w-24 h-24 -rotate-90"><circle cx="18" cy="18" r="15.5" fill="none" stroke={grid} strokeWidth="3.5" /><circle cx="18" cy="18" r="15.5" fill="none" stroke={a.payroll.ratio > 60 ? C.expense : C.income} strokeWidth="3.5" strokeDasharray={`${Math.min(a.payroll.ratio, 100) * 0.974} 100`} strokeLinecap="round" /></svg>
              <div className="absolute inset-0 flex items-center justify-center"><span className={cn("text-xl font-bold tabular-nums", a.payroll.ratio > 60 ? "text-rose-600" : "text-gray-900")}>{a.payroll.ratio}%</span></div>
            </div>
            <div className="text-sm"><p className="text-[11px] text-gray-400">Maosh fondi</p><p className="font-semibold text-gray-800 tabular-nums">{fmtM(a.payroll.amount)} so'm</p><p className="text-[11px] text-gray-400 mt-1.5">{a.payroll.ratio > 60 ? "Yuqori — diqqat" : "Sog'lom oraliq"}</p></div>
          </div>
        </Card>
      );
      case "capacity": return (
        <Card title="Sig'im va bo'sh joylar" sub="o'sish imkoniyati" action={<Armchair className="w-4 h-4 text-primary-500" />}>
          <div className="text-center py-1"><p className="text-3xl font-bold text-primary-700 tabular-nums">{a.capacity.free}</p><p className="text-[11px] text-gray-400">bo'sh o'rin ({a.capacity.filled}/{a.capacity.total} band)</p></div>
          <div className="h-2 rounded-full bg-gray-100 overflow-hidden mt-2"><div className="h-full rounded-full bg-primary-500" style={{ width: `${Math.min(a.capacity.occupancy, 100)}%` }} /></div>
          <div className="flex justify-between mt-2 text-xs"><span className="text-gray-400">To'ldirilganlik {a.capacity.occupancy}%</span><button onClick={() => navigate("/leads")} className="text-primary-600 hover:underline">Navbatda {a.capacity.waitlist} →</button></div>
        </Card>
      );
      case "expense": return (
        <Card title="Xarajat tarkibi" sub="joriy oy · kategoriya bo'yicha">
          {a.expense_by_category.length === 0 ? <Empty /> : (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart><Pie data={a.expense_by_category} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={42} outerRadius={72} paddingAngle={2}>{a.expense_by_category.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}</Pie><Tooltip formatter={(v: number) => `${fmt(v)} so'm`} contentStyle={tipStyle} /><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} /></PieChart>
            </ResponsiveContainer>
          )}
        </Card>
      );
      case "revenue": return (
        <Card title="Daromad — kurs bo'yicha" sub="joriy oy tushumi" action={<button onClick={() => navigate("/courses")} className="text-[11px] text-primary-600 hover:underline">Kurslar →</button>}>
          {a.revenue_by_course.length === 0 ? <Empty /> : (
            <ResponsiveContainer width="100%" height={Math.max(180, a.revenue_by_course.length * 34)}>
              <BarChart data={a.revenue_by_course} layout="vertical" margin={{ left: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={grid} horizontal={false} /><XAxis type="number" tickFormatter={fmtM} tick={tick} axisLine={false} tickLine={false} /><YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: dark ? "#aeb4c6" : "#6b7280" }} axisLine={false} tickLine={false} width={130} />
                <Tooltip formatter={(v: number) => `${fmt(v)} so'm`} contentStyle={tipStyle} /><Bar dataKey="value" name="Daromad" fill={C.income} radius={[0, 5, 5, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>
      );
      case "aging": return (
        <Card title="Qarzdorlik yoshi" sub="kun bo'yicha (aging)" action={<button onClick={() => navigate("/debtors")} className="text-[11px] text-primary-600 hover:underline">Qarzdorlar →</button>}>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={a.debt_aging}>
              <CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} /><XAxis dataKey="name" tick={catTick} axisLine={false} tickLine={false} /><YAxis tickFormatter={fmtM} tick={tick} axisLine={false} tickLine={false} width={44} />
              <Tooltip formatter={(v: number) => `${fmt(v)} so'm`} contentStyle={tipStyle} /><Bar dataKey="value" name="Qarz" radius={[5, 5, 0, 0]} maxBarSize={44}>{a.debt_aging.map((_, i) => <Cell key={i} fill={AGING[i % AGING.length]} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
      );
      case "method": return (
        <Card title="To'lov usullari" sub="joriy oy tushumi">
          {a.income_by_method.length === 0 ? <Empty /> : (
            <ResponsiveContainer width="100%" height={200}><PieChart><Pie data={a.income_by_method} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={42} outerRadius={70} paddingAngle={2} onClick={() => navigate("/payments")} className="cursor-pointer">{a.income_by_method.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}</Pie><Tooltip formatter={(v: number) => `${fmt(v)} so'm`} contentStyle={tipStyle} /><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} /></PieChart></ResponsiveContainer>
          )}
        </Card>
      );
      case "status": return (
        <Card title="Bolalar holati" sub="bosing → filtrlangan ro'yxat">
          <ResponsiveContainer width="100%" height={200}><PieChart><Pie data={a.status_dist} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={72} onClick={(d: any) => navigate(`/students${d?.payload?.key ? `?status=${d.payload.key}` : ""}`)} className="cursor-pointer">{a.status_dist.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}</Pie><Tooltip formatter={(v: number) => `${v} ta`} contentStyle={tipStyle} /><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} /></PieChart></ResponsiveContainer>
        </Card>
      );
      case "enrollment": return (
        <Card title="Yangi qabullar" sub="oyiga qo'shilgan bolalar">
          <ResponsiveContainer width="100%" height={210}><AreaChart data={a.enrollment}><defs><linearGradient id="enrollG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.income} stopOpacity={0.35} /><stop offset="100%" stopColor={C.income} stopOpacity={0.02} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} /><XAxis dataKey="month" tick={catTick} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={tick} axisLine={false} tickLine={false} width={28} /><Tooltip formatter={(v: number) => `${v} ta`} contentStyle={tipStyle} /><Area type="monotone" dataKey="new" name="Yangi bola" stroke={C.income} strokeWidth={2.5} fill="url(#enrollG)" dot={{ r: 2.5 }} /></AreaChart></ResponsiveContainer>
        </Card>
      );
      case "attendance": return (
        <Card title="Davomat trendi" sub="oyiga o'rtacha kelish foizi">
          <ResponsiveContainer width="100%" height={210}><LineChart data={a.attendance_trend}><CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} /><XAxis dataKey="month" tick={catTick} axisLine={false} tickLine={false} /><YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={tick} axisLine={false} tickLine={false} width={38} /><Tooltip formatter={(v: number) => `${v}%`} contentStyle={tipStyle} />{targets.attendance > 0 && <ReferenceLine y={targets.attendance} stroke={C.profit} strokeDasharray="5 4" label={{ value: `Maqsad ${targets.attendance}%`, position: "insideTopRight", fontSize: 10, fill: C.profit }} />}<Line type="monotone" dataKey="rate" name="Davomat" stroke={C.profit} strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} /></LineChart></ResponsiveContainer>
        </Card>
      );
      case "attWeekday": return (
        <Card title="Davomat — hafta kuni" sub="qaysi kun ko'p keladi">
          <ResponsiveContainer width="100%" height={200}><BarChart data={a.attendance_by_weekday}><CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} /><XAxis dataKey="day" tick={catTick} axisLine={false} tickLine={false} /><YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={tick} axisLine={false} tickLine={false} width={34} /><Tooltip formatter={(v: number) => `${v}%`} contentStyle={tipStyle} /><Bar dataKey="rate" name="Davomat" fill={C.profit} radius={[5, 5, 0, 0]} maxBarSize={40} /></BarChart></ResponsiveContainer>
        </Card>
      );
      case "attStatus": return (
        <Card title="Davomat — sabab" sub="joriy oy taqsimoti">
          {a.attendance_by_status.length === 0 ? <Empty /> : (
            <ResponsiveContainer width="100%" height={200}><PieChart><Pie data={a.attendance_by_status} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70}>{a.attendance_by_status.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}</Pie><Tooltip formatter={(v: number) => `${v} ta`} contentStyle={tipStyle} /><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 10 }} /></PieChart></ResponsiveContainer>
          )}
        </Card>
      );
      case "age": return (
        <Card title="Yosh taqsimoti" sub="faol bolalar (2–5 yosh)">
          <ResponsiveContainer width="100%" height={200}><BarChart data={a.age_dist}><CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} /><XAxis dataKey="name" tick={catTick} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={tick} axisLine={false} tickLine={false} width={26} /><Tooltip formatter={(v: number) => `${v} ta`} contentStyle={tipStyle} /><Bar dataKey="value" name="Bolalar" radius={[5, 5, 0, 0]} maxBarSize={44}>{a.age_dist.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}</Bar></BarChart></ResponsiveContainer>
        </Card>
      );
      case "cohort": return (
        <Card title="Kohort / retention" sub="qabul oyi bo'yicha hozir faol ulush">
          {a.cohort.length === 0 ? <Empty /> : (
            <div className="space-y-2.5">{a.cohort.map((co) => (
              <div key={co.month}>
                <div className="flex items-center justify-between text-xs mb-1"><span className="font-medium text-gray-700">{co.month}</span><span className="text-gray-400 tabular-nums">{co.active}/{co.enrolled} · {co.retention}%</span></div>
                <div className="h-2 rounded-full bg-gray-100 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${co.retention}%`, background: co.retention >= 70 ? C.profit : co.retention >= 40 ? C.income : C.expense }} /></div>
              </div>
            ))}</div>
          )}
        </Card>
      );
      case "branches": return (
        <Card title="Filiallar solishtiruvi" sub="ustunni bosing → o'sha filialga fokus" action={activeBranch ? <button onClick={() => setActiveBranch("")} className="text-[11px] text-primary-600 hover:underline">Fokusni tozalash</button> : undefined}>
          {branchData.length === 0 ? <Empty /> : (
            <ResponsiveContainer width="100%" height={210}><BarChart data={branchData} barGap={2} barCategoryGap="28%"><CartesianGrid strokeDasharray="3 3" stroke={grid} vertical={false} /><XAxis dataKey="name" tick={catTick} axisLine={false} tickLine={false} /><YAxis tickFormatter={fmtM} tick={tick} axisLine={false} tickLine={false} width={48} /><Tooltip formatter={(v: number) => `${fmt(v)} so'm`} contentStyle={tipStyle} /><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, paddingTop: 6 }} /><Bar name="Tushum" dataKey="Tushum" fill={C.income} radius={[4, 4, 0, 0]} maxBarSize={22} className="cursor-pointer" onClick={(d: any) => d?.id && setActiveBranch(String(d.id))} /><Bar name="Xarajat" dataKey="Xarajat" fill={C.expense} radius={[4, 4, 0, 0]} maxBarSize={22} className="cursor-pointer" onClick={(d: any) => d?.id && setActiveBranch(String(d.id))} /><Bar name="Foyda" dataKey="Foyda" fill={C.profit} radius={[4, 4, 0, 0]} maxBarSize={22} className="cursor-pointer" onClick={(d: any) => d?.id && setActiveBranch(String(d.id))} /></BarChart></ResponsiveContainer>
          )}
        </Card>
      );
      case "funnel": return (
        <Card title="Qabul voronkasi" sub="bosqichlar bo'yicha murojaatlar" action={<button onClick={() => navigate("/leads")} className="text-[11px] text-primary-600 hover:underline inline-flex items-center gap-0.5">Qabul <ArrowRight className="w-3 h-3" /></button>}>
          <ResponsiveContainer width="100%" height={Math.max(200, a.lead_funnel.length * 28)}><BarChart data={a.lead_funnel} layout="vertical" margin={{ left: 8 }}><CartesianGrid strokeDasharray="3 3" stroke={grid} horizontal={false} /><XAxis type="number" allowDecimals={false} tick={tick} axisLine={false} tickLine={false} /><YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: dark ? "#aeb4c6" : "#6b7280" }} axisLine={false} tickLine={false} width={140} /><Tooltip formatter={(v: number) => `${v} ta`} contentStyle={tipStyle} /><Bar dataKey="value" name="Murojaat" fill={C.income} radius={[0, 5, 5, 0]} maxBarSize={18} className="cursor-pointer" onClick={() => navigate("/leads")} /></BarChart></ResponsiveContainer>
        </Card>
      );
      case "groups": return (
        <Card title="Eng band guruhlar" sub="to'ldirilganlik va oylik daromad" action={<button onClick={() => navigate("/groups")} className="text-[11px] text-primary-600 hover:underline inline-flex items-center gap-0.5">Guruhlar <ArrowRight className="w-3 h-3" /></button>}>
          {a.top_groups.length === 0 ? <Empty /> : (
            <div className="space-y-2.5">{a.top_groups.map((g) => (
              <div key={g.name}><div className="flex items-center justify-between text-xs mb-1"><span className="font-medium text-gray-700 truncate">{g.name}</span><span className="text-gray-400 tabular-nums shrink-0 ml-2">{g.students}/{g.capacity} · {fmtM(g.revenue)}</span></div><div className="h-2 rounded-full bg-gray-100 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${Math.min(g.occupancy, 100)}%`, background: g.occupancy >= 85 ? C.expense : g.occupancy >= 50 ? C.income : C.profit }} /></div></div>
            ))}</div>
          )}
        </Card>
      );
      default: return null;
    }
  };

  const visibleOrder = cfg.order.filter((k2) => !cfg.hidden.includes(k2));
  const move = (from: number, to: number) => setCfg((c) => { const o = [...c.order]; const [m] = o.splice(from, 1); o.splice(to, 0, m); return { ...c, order: o }; });
  const toggleHide = (key: string) => setCfg((c) => ({ ...c, hidden: c.hidden.includes(key) ? c.hidden.filter((x) => x !== key) : [...c.hidden, key] }));

  return (
    <div className="analytics-hub px-4 md:px-6 pb-10 space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 no-print">
        {branchName && <span className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 bg-primary-50 border border-primary-200 rounded-full px-2 py-1"><Building2 className="w-3 h-3" /> {branchName}</span>}
        <div data-tour="an-period" className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5">
          {PERIODS.map((p) => <button key={p.v} onClick={() => { setMonths(p.v); setCustom(null); }} className={cn("h-8 px-2.5 rounded-md text-xs font-medium transition-colors", !custom && months === p.v ? "bg-primary-50 text-primary-700" : "text-gray-500 hover:text-gray-800")}>{p.l}</button>)}
        </div>
        {/* Custom date range — terish paytida qidirmaydi, faqat Qo'llash/Enter'da */}
        <div className={cn("inline-flex items-center gap-1 rounded-lg border bg-white px-1.5 h-8", draftChanged ? "border-primary-300" : "border-gray-200")}>
          <input type="date" value={dateDraft.from} onChange={(e) => setDateDraft((d) => ({ ...d, from: e.target.value }))} onKeyDown={(e) => { if (e.key === "Enter") applyDates(); }} className="text-xs bg-transparent outline-none w-[112px] text-gray-600" title="Maxsus: dan" />
          <span className="text-gray-300 text-xs">–</span>
          <input type="date" value={dateDraft.to} onChange={(e) => setDateDraft((d) => ({ ...d, to: e.target.value }))} onKeyDown={(e) => { if (e.key === "Enter") applyDates(); }} className="text-xs bg-transparent outline-none w-[112px] text-gray-600" title="Maxsus: gacha" />
          {draftChanged && dateDraft.from && dateDraft.to ? (
            <button onClick={applyDates} title="Qo'llash (Enter)" className="ml-0.5 h-6 px-2 inline-flex items-center gap-1 rounded-md bg-primary-600 text-white text-[11px] font-medium hover:bg-primary-700"><Check className="w-3 h-3" /> Qo'llash</button>
          ) : custom ? (
            <button onClick={() => setCustom(null)} title="Tozalash" className="text-gray-300 hover:text-gray-600"><X className="w-3.5 h-3.5" /></button>
          ) : null}
        </div>
        <button data-tour="an-compare" onClick={() => setCompare((v) => !v)} className={cn("inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-xs font-medium", compare ? "border-primary-300 bg-primary-50 text-primary-700" : "border-gray-200 bg-white text-gray-600 hover:border-primary-300")} title="Oldingi davr bilan taqqoslash"><GitCompareArrows className="w-3.5 h-3.5" /> Taqqoslash</button>

        <div className="ml-auto flex items-center gap-2">
          <span className="text-[11px] text-gray-400 hidden md:inline">Yangilangan: {a.generated_at}</span>
          <button onClick={() => qc.invalidateQueries({ queryKey: ["owner-analytics"] })} className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 hover:text-primary-700 hover:border-primary-300" title="Yangilash"><RefreshCw className={cn("w-3.5 h-3.5", isFetching && "animate-spin")} /></button>
          <button data-tour="an-target" onClick={() => setShowTargets(true)} className={cn("inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-xs font-medium", alerts.length ? "border-amber-300 bg-amber-50 text-amber-700" : "border-gray-200 bg-white text-gray-600 hover:border-primary-300")}><Target className="w-3.5 h-3.5" /> Maqsad{alerts.length > 0 && <span className="ml-0.5 px-1 rounded-full bg-amber-500 text-white text-[10px]">{alerts.length}</span>}</button>
          <span data-tour="an-export"><Menu align="right" items={[{ header: "Eksport" }, { id: "print", label: "Chop etish / PDF", icon: <Printer className="w-4 h-4" />, onSelect: () => window.print() }, { id: "csv", label: "CSV (trend)", icon: <FileSpreadsheet className="w-4 h-4" />, onSelect: exportCsvData }]} trigger={({ toggle }) => <button onClick={toggle} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-600 hover:border-primary-300"><Download className="w-3.5 h-3.5" /> Eksport</button>} /></span>
          <button data-tour="an-customize" onClick={() => setCustomizing((v) => !v)} className={cn("inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-xs font-medium", customizing ? "border-primary-300 bg-primary-50 text-primary-700" : "border-gray-200 bg-white text-gray-600 hover:border-primary-300")}><SlidersHorizontal className="w-3.5 h-3.5" /> Sozlash</button>
        </div>
      </div>

      {/* Ogohlantirishlar */}
      {alerts.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 no-print">
          <div className="flex items-center gap-2 text-amber-800 text-sm font-semibold mb-1.5"><Bell className="w-4 h-4" /> Ogohlantirishlar ({alerts.length})</div>
          <ul className="space-y-1">{alerts.map((al, i) => <li key={i} className="text-xs text-amber-700 flex items-start gap-1.5"><span className="mt-1 w-1 h-1 rounded-full bg-amber-500 shrink-0" />{al}</li>)}</ul>
        </div>
      )}

      {/* Sozlash paneli */}
      {customizing && (
        <div className="bg-primary-50 border border-primary-200 rounded-xl p-3 animate-fade-in no-print">
          <div className="flex items-center justify-between mb-2"><span className="text-xs font-medium text-primary-800">Bo'limlarni sudrab tartiblang yoki yashiring</span><button onClick={() => setCfg({ order: ALL_WIDGETS.map((w) => w.key), hidden: [] })} className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700"><RotateCcw className="w-3.5 h-3.5" /> Standart</button></div>
          <div className="flex flex-wrap gap-1.5">{cfg.order.map((key, i) => {
            const w = ALL_WIDGETS.find((x) => x.key === key); if (!w) return null; const hidden = cfg.hidden.includes(key);
            return <div key={key} draggable onDragStart={() => (dragIdx.current = i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (dragIdx.current !== null) move(dragIdx.current, i); dragIdx.current = null; }} className={cn("inline-flex items-center gap-1.5 h-8 pl-2 pr-1 rounded-lg border bg-white text-xs cursor-move", hidden ? "border-gray-200 text-gray-400" : "border-primary-200 text-gray-700")}><GripVertical className="w-3.5 h-3.5 text-gray-300" />{w.label}<button onClick={() => toggleHide(key)} className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-gray-100">{hidden ? <EyeOff className="w-3.5 h-3.5 text-gray-400" /> : <Eye className="w-3.5 h-3.5 text-primary-500" />}</button></div>;
          })}</div>
        </div>
      )}

      {/* KPI strip */}
      <div data-tour="an-kpi" className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {kpiCards.map((c) => (
          <button key={c.key} onClick={() => navigate(c.to)} className="group bg-white border border-gray-200 rounded-xl p-4 text-left hover:border-primary-300 hover:shadow-sm transition-all">
            <div className="flex items-center justify-between mb-2"><span className="w-8 h-8 rounded-lg bg-gray-50 flex items-center justify-center text-gray-400 group-hover:bg-primary-50 group-hover:text-primary-600 transition-colors"><c.icon className="w-4 h-4" /></span>{c.delta}</div>
            <p className="text-[11px] text-gray-500">{c.label}</p>
            <p className="mt-0.5 flex items-baseline gap-1"><span className={cn("text-xl font-bold tabular-nums tracking-tight", c.tone)}>{c.value}</span><span className="text-[10px] text-gray-400">{c.unit}</span></p>
            {c.spark && c.spark.length > 1 ? <Spark data={c.spark} color={c.color} /> : <div className="h-6 mt-1" />}
          </button>
        ))}
      </div>

      {/* Widgetlar */}
      <div data-tour="an-grid" className="grid grid-cols-6 gap-4 print-grid">
        {visibleOrder.map((key) => { const w = ALL_WIDGETS.find((x) => x.key === key); if (!w) return null; return <div key={key} className={SPAN_CLS[w.span]}>{renderWidget(key)}</div>; })}
      </div>

      {/* Maqsad + ogohlantirish modali */}
      {showTargets && createPortal(
        <div className="fixed inset-0 bg-black/40 z-[80] flex items-center justify-center p-4" onClick={() => setShowTargets(false)}>
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-xl p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4"><h3 className="font-semibold text-gray-900 inline-flex items-center gap-2"><Target className="w-4 h-4 text-primary-600" /> Maqsad va ogohlantirish</h3><button onClick={() => setShowTargets(false)} className="text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button></div>
            <p className="text-xs text-gray-500 mb-3">Maqsadlar chartda chiziq bo'lib ko'rinadi va buzilganda ogohlantirish chiqadi. 0 = o'chirilgan.</p>
            <div className="space-y-3">
              {[{ k: "income", l: "Oylik tushum maqsadi (so'm)", step: 1000000 }, { k: "attendance", l: "Davomat maqsadi (%)", step: 5 }, { k: "occupancy", l: "To'ldirilganlik maqsadi (%)", step: 5 }, { k: "debtMax", l: "Qarzdorlik chegarasi (so'm)", step: 1000000 }].map((f) => (
                <label key={f.k} className="block"><span className="text-xs font-medium text-gray-600">{f.l}</span><input type="number" min={0} step={f.step} value={(targets as any)[f.k]} onChange={(e) => setTargets((t) => ({ ...t, [f.k]: Math.max(0, Number(e.target.value) || 0) }))} className="mt-1 w-full h-9 border border-gray-200 rounded-lg px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20" /></label>
              ))}
            </div>
            <button onClick={() => setShowTargets(false)} className="mt-4 w-full h-9 rounded-lg bg-primary-600 text-white text-sm font-medium hover:bg-primary-700 inline-flex items-center justify-center gap-1.5"><Check className="w-4 h-4" /> Tayyor</button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
