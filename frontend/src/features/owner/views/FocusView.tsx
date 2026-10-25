import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Gem, Users, Wallet, CalendarCheck, ChevronDown, ArrowRight } from "lucide-react";
import { fmt, fmtM, type Ctx } from "../shared";
import { useLocalPref, cn } from "@/lib/cmd";

type FocusKey = "profit" | "students" | "debt" | "attendance";

export default function FocusView({ dash, branches, isLoading }: Ctx) {
  const navigate = useNavigate();
  const [focus, setFocus] = useLocalPref<FocusKey>("owner:focus", "profit");
  const [expanded, setExpanded] = useState(false);
  const fin = dash?.financial; const ov = dash?.overview; const debt = dash?.debt; const att = dash?.attendance;

  const options: { key: FocusKey; label: string; icon: typeof Gem }[] = [
    { key: "profit", label: "Moliyaviy holat", icon: Gem },
    { key: "students", label: "Bolalar", icon: Users },
    { key: "debt", label: "Qarzdorlik", icon: Wallet },
    { key: "attendance", label: "Davomat", icon: CalendarCheck },
  ];

  const M: Record<FocusKey, { title: string; value: string; unit: string; tone: string; support: { l: string; v: string }[]; action: { l: string; to: string }; bars: number[] }> = {
    profit: { title: "Sof foyda (oylik)", value: fmtM(fin?.monthly_net_profit ?? 0), unit: "so'm", tone: (fin?.monthly_net_profit ?? 0) >= 0 ? "text-emerald-600" : "text-rose-600",
      support: [{ l: "Tushum", v: `${fmtM(fin?.monthly_income ?? 0)} so'm` }, { l: "Xarajat", v: `${fmtM(fin?.monthly_expense ?? 0)} so'm` }], action: { l: "Moliyaviy hisobot", to: "/reports" }, bars: branches.map((b) => b.net_profit) },
    students: { title: "Aktiv bolalar", value: `${ov?.students?.active ?? 0}`, unit: `/ ${ov?.students?.total ?? 0}`, tone: "text-gray-900",
      support: [{ l: "Jami", v: `${ov?.students?.total ?? 0}` }, { l: "Faol guruh", v: `${ov?.groups?.active ?? 0}` }], action: { l: "Bolalar ro'yxati", to: "/students" }, bars: branches.map((b) => b.active_students) },
    debt: { title: "Umumiy qarzdorlik", value: fmtM(debt?.total_debt ?? 0), unit: "so'm", tone: (debt?.total_debt ?? 0) > 0 ? "text-rose-600" : "text-emerald-600",
      support: [{ l: "Qarzdorlar", v: `${debt?.debtor_count ?? 0} ta` }], action: { l: "Qarzdorlar bilan ishlash", to: "/debtors" }, bars: branches.map((b) => b.total_debt) },
    attendance: { title: "Bugungi davomat", value: `${att?.today_rate ?? 0}`, unit: "%", tone: (att?.today_rate ?? 0) >= 80 ? "text-emerald-600" : "text-amber-600",
      support: [{ l: "Keldi", v: `${att?.today_present ?? 0}` }, { l: "Jami", v: `${att?.today_total ?? 0}` }], action: { l: "Davomat jadvali", to: "/attendance" }, bars: [] },
  };
  const m = M[focus];
  const maxBar = Math.max(...m.bars.map((v) => Math.abs(v)), 1);

  return (
    <div className="px-4 md:px-6 pb-10 flex justify-center">
      <div className="w-full max-w-xl mt-2">
        {/* Fokus tanlash */}
        <div data-tour="fo-select" className="flex items-center justify-center gap-1.5 mb-8 flex-wrap">
          <span className="text-xs text-gray-400 mr-1">Mening fokusim:</span>
          {options.map((o) => (
            <button key={o.key} onClick={() => setFocus(o.key)} className={cn("inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium transition-colors", focus === o.key ? "bg-primary-600 text-white" : "bg-white border border-gray-200 text-gray-600 hover:border-primary-300")}>
              <o.icon className="w-3.5 h-3.5" /> {o.label}
            </button>
          ))}
        </div>

        {/* Asosiy metrika */}
        <div data-tour="fo-metric" className="text-center">
          <p className="text-sm text-gray-500">{m.title}</p>
          {isLoading ? <div className="h-14 w-64 bg-gray-100 rounded mx-auto mt-3 animate-pulse" /> : (
            <p className="mt-2 flex items-baseline justify-center gap-2">
              <span className={cn("text-5xl md:text-6xl font-extrabold tabular-nums tracking-tight", m.tone)}>{m.value}</span>
              <span className="text-lg text-gray-400">{m.unit}</span>
            </p>
          )}

          {/* Mini sparkline (filiallar bo'yicha) */}
          {m.bars.length > 0 && (
            <div className="flex items-end justify-center gap-1.5 h-12 mt-5">
              {m.bars.map((v, i) => (
                <div key={i} className="w-6 rounded-sm bg-primary-200" style={{ height: `${Math.max(6, (Math.abs(v) / maxBar) * 100)}%`, opacity: v < 0 ? 0.5 : 1 }} title={fmt(v)} />
              ))}
            </div>
          )}

          {/* Yordamchi sonlar */}
          <div className="flex items-center justify-center gap-8 mt-6">
            {m.support.map((s) => (<div key={s.l}><p className="text-xs text-gray-400">{s.l}</p><p className="text-lg font-semibold text-gray-800 tabular-nums">{s.v}</p></div>))}
          </div>

          {/* Primary action */}
          <button data-tour="fo-action" onClick={() => navigate(m.action.to)} className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-primary-600 text-white text-sm font-semibold hover:bg-primary-700 mt-8">
            {m.action.l} <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Collapsible batafsil */}
        <div className="mt-10 border-t border-gray-100 pt-3">
          <button onClick={() => setExpanded((v) => !v)} className="w-full flex items-center justify-center gap-1.5 text-xs text-gray-400 hover:text-gray-600">
            {expanded ? "Yashirish" : "Batafsil ko'rsatkichlar"} <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", expanded && "rotate-180")} />
          </button>
          {expanded && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-gray-200 border border-gray-200 rounded-xl overflow-hidden mt-3 animate-fade-in">
              {options.filter((o) => o.key !== focus).map((o) => {
                const mm = M[o.key];
                return <button key={o.key} onClick={() => setFocus(o.key)} className="bg-white p-3 text-left hover:bg-gray-50"><p className="text-[11px] text-gray-400">{mm.title}</p><p className={cn("text-base font-bold tabular-nums mt-0.5", mm.tone)}>{mm.value}<span className="text-[11px] text-gray-400 font-normal ml-0.5">{mm.unit}</span></p></button>;
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
