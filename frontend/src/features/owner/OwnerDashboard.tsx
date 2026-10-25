import { useState, useEffect } from "react";
import { Gauge, ListChecks, Table2, Target, ChevronDown, Check, Building2, X, BarChart3, GraduationCap } from "lucide-react";
import { useOwnerData, scopeToBranch, type Period } from "./shared";
import { useBranchStore } from "@/store/branchStore";
import { useLocalPref, cn } from "@/lib/cmd";
import { startTour } from "@/components/tour/TourHost";
import AnalyticsView from "./views/AnalyticsView";
import ExecutiveView from "./views/ExecutiveView";
import OperationsView from "./views/OperationsView";
import DataView from "./views/DataView";
import FocusView from "./views/FocusView";

type ViewKey = "analytics" | "executive" | "operations" | "data" | "focus";

const VIEWS: { key: ViewKey; label: string; icon: typeof Gauge; who: string; desc: string }[] = [
  { key: "analytics", label: "Analitik panel", icon: BarChart3, who: "Biznes egasi · to'liq tahlil", desc: "Power BI uslubidagi trendlar, taqsimotlar va KPI — hammasi bir joyda" },
  { key: "executive", label: "Executive Overview", icon: Gauge, who: "Rahbar · tez qaror", desc: "KPI, trend va e'tibor talab holatlari bir qarashda" },
  { key: "operations", label: "Operations Workspace", icon: ListChecks, who: "Kundalik boshqaruv", desc: "Navbat, inspektor va inline amallar — modalsiz" },
  { key: "data", label: "Data & Analytics", icon: Table2, who: "Chuqur tahlil", desc: "Jadval, filtr, saralash, eksport va chart" },
  { key: "focus", label: "Focus Mode", icon: Target, who: "Bitta maqsad", desc: "Bitta ko'rsatkichga to'liq e'tibor, shovqinsiz" },
];

export default function OwnerDashboard() {
  const data = useOwnerData();
  const { activeBranch, setActiveBranch } = useBranchStore();
  const [view, setView] = useLocalPref<ViewKey>("owner:view", "analytics");
  const [period, setPeriod] = useLocalPref<Period>("owner:period", "month");
  const [open, setOpen] = useState(false);
  const [animKey, setAnimKey] = useState(0);
  useEffect(() => { setAnimKey((k) => k + 1); }, [view]);

  const current = VIEWS.find((v) => v.key === view) ?? VIEWS[0];

  // Navbardagi filial tanlansa — dashboardni shu filialga moslashtirish
  const selectedBranch = activeBranch ? data.branches.find((b) => String(b.id) === activeBranch) : undefined;
  const scopedBranches = selectedBranch ? [selectedBranch] : data.branches;
  const scopedDash = selectedBranch ? scopeToBranch(data.dash, selectedBranch) : data.dash;
  const ctx = { dash: scopedDash, branches: scopedBranches, isLoading: data.isLoading, error: data.error, period, branchName: selectedBranch?.name };

  return (
    <div className={cn("min-h-full", view === "focus" ? "bg-gray-50" : "")}>
      {/* Header — sarlavha + view switcher + davr */}
      <div className="flex flex-wrap items-center gap-3 px-4 md:px-6 pt-5 pb-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight leading-none">Bosh sahifa</h1>
          <div className="flex items-center gap-2 mt-1">
            <p className="text-sm text-gray-500">{new Date().toLocaleDateString("uz-UZ", { weekday: "long", day: "numeric", month: "long" })}</p>
            {selectedBranch && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 bg-primary-50 border border-primary-200 rounded-full pl-2 pr-1 py-0.5">
                <Building2 className="w-3 h-3" /> {selectedBranch.name}
                <button onClick={() => setActiveBranch("")} title="Barcha filiallar" className="hover:text-primary-900 ml-0.5"><X className="w-3 h-3" /></button>
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          {/* Davr konteksti (view'lar orasida saqlanadi) */}
          {view !== "data" && view !== "analytics" && (
            <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5">
              {(["today", "month"] as Period[]).map((p) => (
                <button key={p} onClick={() => setPeriod(p)} className={cn("h-8 px-3 rounded-md text-xs font-medium transition-colors", period === p ? "bg-primary-50 text-primary-700" : "text-gray-500 hover:text-gray-800")}>
                  {p === "today" ? "Bugun" : "Oy"}
                </button>
              ))}
            </div>
          )}

          {/* Ushbu ko'rinish qo'llanmasi (Tutor) */}
          <button
            data-tour="owner-help"
            onClick={() => startTour(`owner:${view}`)}
            title="Ushbu ko'rinish bo'yicha qo'llanma"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-600 hover:border-primary-300 hover:text-primary-700 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
          >
            <GraduationCap className="w-4 h-4" /> <span className="hidden sm:inline">Qo'llanma</span>
          </button>

          {/* View switcher — preview bilan */}
          <div className="relative">
            <button data-tour="owner-views" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-2 h-9 pl-3 pr-2.5 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40">
              <current.icon className="w-4 h-4 text-primary-600" />
              <span className="hidden sm:inline">{current.label}</span>
              <ChevronDown className="w-4 h-4 text-gray-400" />
            </button>
            {open && (
              <>
                <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
                <div className="absolute right-0 top-full mt-1.5 z-[61] w-80 rounded-xl border border-gray-200 bg-white shadow-lg p-1.5 animate-fade-in">
                  <p className="px-2.5 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">Ko'rinish</p>
                  {VIEWS.map((v) => (
                    <button key={v.key} onClick={() => { setView(v.key); setOpen(false); }} className={cn("w-full flex items-start gap-3 px-2.5 py-2 rounded-lg text-left transition-colors", view === v.key ? "bg-primary-50" : "hover:bg-gray-50")}>
                      <span className={cn("w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5", view === v.key ? "bg-primary-100 text-primary-700" : "bg-gray-100 text-gray-500")}><v.icon className="w-4 h-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5"><span className={cn("text-sm font-semibold", view === v.key ? "text-primary-800" : "text-gray-900")}>{v.label}</span>{view === v.key && <Check className="w-3.5 h-3.5 text-primary-600" />}</span>
                        <span className="block text-[11px] font-medium text-gray-400 mt-0.5">{v.who}</span>
                        <span className="block text-xs text-gray-500 mt-0.5 leading-snug">{v.desc}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Xato holati */}
      {data.error && !data.isLoading ? (
        <div className="px-4 md:px-6"><div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center text-sm text-red-700">Ma'lumotni yuklab bo'lmadi. Internetni tekshirib, sahifani yangilang.</div></div>
      ) : (
        <div key={animKey} className="animate-fade-in">
          {view === "analytics" && <AnalyticsView {...ctx} />}
          {view === "executive" && <ExecutiveView {...ctx} onPeriod={setPeriod} />}
          {view === "operations" && <OperationsView {...ctx} />}
          {view === "data" && <DataView {...ctx} />}
          {view === "focus" && <FocusView {...ctx} />}
        </div>
      )}
    </div>
  );
}
