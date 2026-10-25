import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { AlertTriangle, TrendingDown, ArrowRight, Wallet, Users, GraduationCap, UserPlus, Receipt, SlidersHorizontal, GripVertical, X, Plus, RotateCcw, Check } from "lucide-react";
import { fmt, fmtM, deriveInsights, type Ctx, type Period } from "../shared";
import { computeKpi, DEFAULT_EXEC, ALL_KPIS, type ExecConfig, type KpiKey } from "../customize";
import { useLocalPref, cn } from "@/lib/cmd";

interface Props extends Ctx { onPeriod: (p: Period) => void }
const toneCls: Record<string, string> = { good: "text-green-600", bad: "text-red-600", warn: "text-amber-600", neutral: "text-gray-900" };
// Statik — Tailwind JIT bularni source'dan ko'radi
const MD_COLS: Record<number, string> = { 1: "md:grid-cols-1", 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-4", 5: "md:grid-cols-5" };

export default function ExecutiveView({ dash, branches, isLoading, period }: Props) {
  const navigate = useNavigate();
  const [config, setConfig] = useLocalPref<ExecConfig>("owner:exec:config", DEFAULT_EXEC);
  const [customizing, setCustomizing] = useState(false);
  const [draft, setDraft] = useState<ExecConfig>(config);
  const dragIdx = useRef<number | null>(null);

  const cfg = customizing ? draft : config;
  const insights = deriveInsights(dash, branches);
  const chartData = branches.map((b) => ({ name: b.name.replace(" filiali", ""), Tushum: Math.round(b.total_income), Xarajat: Math.round(b.total_expense), Foyda: Math.round(b.net_profit) }));
  const hiddenKpis = ALL_KPIS.filter((k) => !cfg.order.includes(k));

  function startCustomize() { setDraft(config); setCustomizing(true); }
  function save() {
    const prev = config;
    setConfig(draft); setCustomizing(false);
    toast.success((t) => (<span className="flex items-center gap-3">Dashboard sozlandi<button onClick={() => { toast.dismiss(t.id); setConfig(prev); }} className="text-primary-600 font-semibold hover:underline">Bekor qilish</button></span>), { duration: 6000 });
  }
  function reorder(from: number, to: number) {
    setDraft((d) => { const o = [...d.order]; const [m] = o.splice(from, 1); o.splice(to, 0, m); return { ...d, order: o }; });
  }
  const hide = (k: KpiKey) => setDraft((d) => ({ ...d, order: d.order.filter((x) => x !== k) }));
  const add = (k: KpiKey) => setDraft((d) => ({ ...d, order: [...d.order, k] }));
  const toggleSection = (s: keyof ExecConfig["sections"]) => setDraft((d) => ({ ...d, sections: { ...d.sections, [s]: !d.sections[s] } }));

  return (
    <div className="px-4 md:px-6 pb-8">
      {/* Sozlash toolbari */}
      <div className="flex items-center justify-end mb-3 gap-2">
        {customizing ? (
          <div className="flex items-center gap-2 w-full bg-primary-50 border border-primary-200 rounded-lg px-3 py-2 animate-fade-in">
            <span className="text-sm font-medium text-primary-800 flex-1">Sozlash rejimi — KPI'larni sudrab tartiblang, yashiring yoki qo'shing</span>
            <button onClick={() => setDraft(DEFAULT_EXEC)} className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700"><RotateCcw className="w-3.5 h-3.5" /> Standart</button>
            <button onClick={() => setCustomizing(false)} className="text-xs text-gray-500 hover:text-gray-700 px-2">Bekor</button>
            <button onClick={save} className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700"><Check className="w-3.5 h-3.5" /> Saqlash</button>
          </div>
        ) : (
          <button data-tour="ex-customize" onClick={startCustomize} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-600 hover:border-primary-300 hover:text-primary-700"><SlidersHorizontal className="w-3.5 h-3.5" /> Sozlash</button>
        )}
      </div>

      {/* KPI qatori */}
      <div data-tour="ex-kpi" className={cn("grid grid-cols-2 gap-px bg-gray-200 border border-gray-200 rounded-xl overflow-hidden mb-5", MD_COLS[Math.min(cfg.order.length, 5)] ?? "md:grid-cols-5")}>
        {cfg.order.map((k, i) => {
          const c = computeKpi(k, dash, period);
          if (customizing) return (
            <div key={k} draggable onDragStart={() => (dragIdx.current = i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (dragIdx.current !== null) reorder(dragIdx.current, i); dragIdx.current = null; }} className="bg-white p-4 relative cursor-move ring-1 ring-transparent hover:ring-primary-200">
              <div className="flex items-center justify-between mb-1"><GripVertical className="w-4 h-4 text-gray-300" /><button onClick={() => hide(k)} className="text-gray-300 hover:text-red-500"><X className="w-3.5 h-3.5" /></button></div>
              <p className="text-xs text-gray-500">{c.label}</p><p className={cn("text-lg font-bold tabular-nums", toneCls[c.tone])}>{c.value}</p>
            </div>
          );
          return (
            <button key={k} onClick={() => navigate(c.link)} className="bg-white hover:bg-gray-50 text-left p-4 transition-colors group">
              <p className="text-xs text-gray-500">{c.label}</p>
              {isLoading ? <div className="h-7 w-20 bg-gray-100 rounded mt-1.5 animate-pulse" /> : <p className="mt-1 flex items-baseline gap-1"><span className={cn("text-xl font-bold tabular-nums tracking-tight", toneCls[c.tone])}>{c.value}</span><span className="text-[11px] text-gray-400">{c.unit}</span></p>}
              <span className="text-[11px] text-primary-600 opacity-0 group-hover:opacity-100 inline-flex items-center gap-0.5 mt-1">Batafsil <ArrowRight className="w-3 h-3" /></span>
            </button>
          );
        })}
      </div>

      {/* Yashirilgan KPI trayi + bo'lim toggle (sozlashda) */}
      {customizing && (
        <div className="mb-5 space-y-3 animate-fade-in">
          {hiddenKpis.length > 0 && (
            <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-gray-400">Qo'shish:</span>
              {hiddenKpis.map((k) => <button key={k} onClick={() => add(k)} className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-dashed border-gray-300 text-xs text-gray-500 hover:border-primary-400 hover:text-primary-600"><Plus className="w-3 h-3" /> {computeKpi(k, dash, period).label}</button>)}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3"><span className="text-xs text-gray-400">Bo'limlar:</span>
            {([["chart", "Grafik"], ["attention", "E'tibor paneli"], ["quick", "Tez amallar"]] as const).map(([s, label]) => (
              <button key={s} onClick={() => toggleSection(s)} className="inline-flex items-center gap-1.5 text-xs text-gray-600">
                <span className={cn("relative inline-flex h-4 w-7 items-center rounded-full transition-colors", cfg.sections[s] ? "bg-primary-600" : "bg-gray-300")}><span className={cn("inline-block h-3 w-3 transform rounded-full bg-white transition-transform", cfg.sections[s] ? "translate-x-3.5" : "translate-x-0.5")} /></span>{label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={cn("grid grid-cols-1 gap-4", cfg.sections.attention ? "lg:grid-cols-3" : "")}>
        {cfg.sections.chart && (
          <div data-tour="ex-chart" className={cn("bg-white border border-gray-200 rounded-xl p-5", cfg.sections.attention ? "lg:col-span-2" : "")}>
            <div className="flex items-baseline justify-between mb-1"><h3 className="text-sm font-semibold text-gray-900">Filiallar bo'yicha moliya</h3><span className="text-xs text-gray-400">tushum · xarajat · foyda</span></div>
            {isLoading ? <div className="h-56 bg-gray-50 rounded animate-pulse" /> : chartData.length === 0 ? <div className="h-56 flex items-center justify-center text-sm text-gray-400">Ma'lumot yo'q</div> : (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={chartData} barCategoryGap="32%" barGap={3}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 12, fill: "#9ca3af" }} axisLine={false} tickLine={false} /><YAxis tickFormatter={(v) => fmtM(v)} tick={{ fontSize: 11, fill: "#9ca3af" }} axisLine={false} tickLine={false} width={48} /><Tooltip formatter={(v: number) => `${fmt(v)} so'm`} contentStyle={{ borderRadius: 10, border: "1px solid #eee", fontSize: 12 }} /><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 6 }} /><Bar dataKey="Tushum" fill="#6d5cf0" radius={[4, 4, 0, 0]} /><Bar dataKey="Xarajat" fill="#f18b7f" radius={[4, 4, 0, 0]} /><Bar dataKey="Foyda" fill="#4bbd8a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        )}

        {cfg.sections.attention && (
          <div data-tour="ex-attention" className="bg-white border border-gray-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-1.5 mb-3"><AlertTriangle className="w-4 h-4 text-amber-500" /> E'tibor talab qiladi</h3>
            {isLoading ? <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-14 bg-gray-50 rounded-lg animate-pulse" />)}</div> : insights.length === 0 ? <div className="text-center py-8 text-sm text-gray-400"><TrendingDown className="w-6 h-6 mx-auto mb-1.5 opacity-40" />Hammasi joyida</div> : (
              <div className="space-y-2">
                {insights.map((ins) => (
                  <button key={ins.id} onClick={() => navigate(ins.link)} className={cn("w-full text-left rounded-lg border p-3 transition-colors", ins.tone === "danger" ? "border-red-100 bg-red-50/50 hover:bg-red-50" : "border-amber-100 bg-amber-50/50 hover:bg-amber-50")}>
                    <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-gray-900">{ins.title}</p><span className={cn("text-xs font-medium inline-flex items-center gap-0.5", ins.tone === "danger" ? "text-red-600" : "text-amber-700")}>{ins.cta} <ArrowRight className="w-3 h-3" /></span></div>
                    <p className="text-xs text-gray-500 mt-0.5">{ins.detail}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {cfg.sections.quick && (
        <div data-tour="ex-quick" className="mt-4 flex flex-wrap gap-2">
          <span className="text-xs text-gray-400 self-center mr-1">Tez amallar:</span>
          {[{ l: "Bola qabul", i: UserPlus, to: "/students?new=1" }, { l: "To'lov", i: Wallet, to: "/payments" }, { l: "Xarajat", i: Receipt, to: "/expenses" }, { l: "Guruh", i: GraduationCap, to: "/groups" }, { l: "Bolalar", i: Users, to: "/students" }].map((a) => (
            <button key={a.l} onClick={() => navigate(a.to)} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-600 hover:border-primary-300 hover:text-primary-700 transition-colors"><a.i className="w-3.5 h-3.5" /> {a.l}</button>
          ))}
        </div>
      )}
    </div>
  );
}
