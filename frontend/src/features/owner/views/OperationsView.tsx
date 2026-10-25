import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Wallet, Building2, UserPlus, Bell, Eye, ArrowRight, X, Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { api } from "@/api/axios";
import { PhoneLink } from "@/components/ui";
import { fmt, fmtM, type Ctx } from "../shared";
import { cn } from "@/lib/cmd";

interface Debtor { student_id: number; student_name: string; parent_phone: string | null; group_name: string | null; branch_name: string | null; debt: number; }
type QueueKey = "debt" | "loss" | "leads";
interface Item { id: string; title: string; sub: string; amount?: string; kind: QueueKey; raw: any }

export default function OperationsView({ branches, isLoading, branchName }: Ctx) {
  const navigate = useNavigate();
  const [queue, setQueue] = useState<QueueKey>("debt");
  const [selected, setSelected] = useState<Item | null>(null);

  const { data: debtorsAll = [] } = useQuery<Debtor[]>({ queryKey: ["debtors"], queryFn: () => api.get("/admin/finance/debts/").then((r) => r.data), staleTime: 5 * 60 * 1000 });
  const { data: leadsData } = useQuery<any>({ queryKey: ["leads-new-ops"], queryFn: () => api.get("/leads/?status=NEW&page_size=50").then((r) => r.data), staleTime: 5 * 60 * 1000 });
  const leadsAll: any[] = Array.isArray(leadsData) ? leadsData : leadsData?.results ?? [];
  // Tanlangan filialga filtrlash
  const debtors = branchName ? debtorsAll.filter((d) => d.branch_name === branchName) : debtorsAll;
  const leads = branchName ? leadsAll.filter((l) => (l.branch_name ?? "") === branchName) : leadsAll;
  const lossBranches = branches.filter((b) => b.net_profit < 0).sort((a, b) => a.net_profit - b.net_profit);

  const queues = [
    { key: "debt" as QueueKey, label: "Qarzdorlar", icon: Wallet, count: debtors.length, tone: "text-red-600" },
    { key: "loss" as QueueKey, label: "Zarardagi filiallar", icon: Building2, count: lossBranches.length, tone: "text-amber-600" },
    { key: "leads" as QueueKey, label: "Yangi so'rovlar", icon: UserPlus, count: leads.length, tone: "text-primary-600" },
  ];

  const items: Item[] =
    queue === "debt" ? debtors.map((d) => ({ id: `d${d.student_id}`, title: d.student_name, sub: `${d.group_name ?? "—"} · ${d.parent_phone ?? "tel yo'q"}`, amount: `${fmt(d.debt)} so'm`, kind: "debt", raw: d }))
    : queue === "loss" ? lossBranches.map((b) => ({ id: `b${b.id}`, title: b.name, sub: `${b.active_students} bola · tushum ${fmtM(b.total_income)}`, amount: fmtM(b.net_profit), kind: "loss", raw: b }))
    : leads.map((l) => ({ id: `l${l.id}`, title: l.full_name, sub: `${l.phone ?? ""}${l.source_display ? " · " + l.source_display : ""}`, kind: "leads", raw: l }));

  return (
    <div className="px-4 md:px-6 pb-6">
      <div className="grid grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)_320px] gap-3 lg:h-[calc(100vh-190px)]">
        {/* Chap: navbat */}
        <div data-tour="op-queue" className="bg-white border border-gray-200 rounded-xl p-2 lg:overflow-y-auto">
          <p className="px-2 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">Navbat</p>
          <div className="flex lg:flex-col gap-1.5 overflow-x-auto">
            {queues.map((q) => (
              <button key={q.key} onClick={() => { setQueue(q.key); setSelected(null); }} className={cn("flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors shrink-0 lg:w-full", queue === q.key ? "bg-primary-50 text-primary-800" : "hover:bg-gray-50 text-gray-700")}>
                <q.icon className={cn("w-4 h-4 shrink-0", queue === q.key ? "text-primary-600" : "text-gray-400")} />
                <span className="text-sm font-medium flex-1 whitespace-nowrap">{q.label}</span>
                <span className={cn("text-xs font-bold tabular-nums px-1.5 rounded-full", queue === q.key ? "bg-primary-100 text-primary-700" : "bg-gray-100 text-gray-500")}>{q.count}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Markaz: ro'yxat */}
        <div data-tour="op-list" className="bg-white border border-gray-200 rounded-xl flex flex-col min-h-[300px] lg:min-h-0">
          <div className="px-4 py-2.5 border-b border-gray-100 flex items-center justify-between shrink-0">
            <p className="text-sm font-semibold text-gray-900">{queues.find((q) => q.key === queue)?.label}</p>
            <span className="text-xs text-gray-400 tabular-nums">{items.length} ta</span>
          </div>
          <div className="flex-1 overflow-y-auto">
            {isLoading ? <div className="p-3 space-y-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-12 bg-gray-50 rounded-lg animate-pulse" />)}</div>
            : items.length === 0 ? <div className="h-full flex flex-col items-center justify-center text-gray-400 py-10"><Inbox className="w-7 h-7 mb-2 opacity-40" /><p className="text-sm">Bu navbat bo'sh — hammasi joyida</p></div>
            : items.map((it) => (
              <button key={it.id} onClick={() => setSelected(it)} className={cn("w-full text-left flex items-center gap-3 px-4 py-2.5 border-b border-gray-50 transition-colors", selected?.id === it.id ? "bg-primary-50/60" : "hover:bg-gray-50")}>
                <div className="flex-1 min-w-0"><p className="text-sm font-medium text-gray-900 truncate">{it.title}</p><p className="text-xs text-gray-400 truncate">{it.sub}</p></div>
                {it.amount && <span className={cn("text-sm font-semibold shrink-0", it.kind === "debt" ? "text-red-600" : it.kind === "loss" ? "text-amber-600" : "text-gray-700")}>{it.amount}</span>}
              </button>
            ))}
          </div>
        </div>

        {/* O'ng: inspektor (desktop) */}
        <div data-tour="op-inspector" className="hidden lg:block"><Inspector item={selected} onClose={() => setSelected(null)} navigate={navigate} /></div>
      </div>

      {/* Mobil inspektor — full-screen */}
      {selected && (
        <div className="lg:hidden fixed inset-0 z-50 bg-white flex flex-col animate-slide-up">
          <Inspector item={selected} onClose={() => setSelected(null)} navigate={navigate} mobile />
        </div>
      )}
    </div>
  );
}

function Inspector({ item, onClose, navigate, mobile }: { item: Item | null; onClose: () => void; navigate: (to: string) => void; mobile?: boolean }) {
  if (!item) return (
    <div className="bg-white border border-gray-200 rounded-xl h-full flex flex-col items-center justify-center text-gray-400 p-6 text-center">
      <Eye className="w-7 h-7 mb-2 opacity-40" /><p className="text-sm">Tafsilot va amallar uchun ro'yxatdan element tanlang</p>
    </div>
  );
  const r = item.raw;
  return (
    <div className={cn("bg-white flex flex-col h-full", mobile ? "" : "border border-gray-200 rounded-xl")}>
      <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between shrink-0">
        <p className="font-semibold text-gray-900 truncate">{item.title}</p>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button>
      </div>
      <div className="p-4 flex-1 overflow-y-auto space-y-3 text-sm">
        {item.kind === "debt" && <>
          <Field k="Guruh" v={r.group_name ?? "—"} /><Field k="Filial" v={r.branch_name ?? "—"} /><Field k="Telefon" v={r.parent_phone ? <PhoneLink phone={r.parent_phone} /> : "—"} />
          <div className="bg-red-50 border border-red-100 rounded-lg p-3 text-center"><p className="text-xs text-red-600">Qarzdorlik</p><p className="text-xl font-bold text-red-600">{fmt(r.debt)} so'm</p></div>
        </>}
        {item.kind === "loss" && <>
          <Field k="Bolalar" v={`${r.active_students}`} /><Field k="Tushum" v={`${fmtM(r.total_income)} so'm`} /><Field k="Xarajat" v={`${fmtM(r.total_expense)} so'm`} />
          <div className="bg-amber-50 border border-amber-100 rounded-lg p-3 text-center"><p className="text-xs text-amber-700">Sof foyda (zarar)</p><p className="text-xl font-bold text-amber-700">{fmtM(r.net_profit)} so'm</p></div>
        </>}
        {item.kind === "leads" && <>
          <Field k="Telefon" v={r.phone ? <PhoneLink phone={r.phone} /> : "—"} /><Field k="Manba" v={r.source_display ?? "—"} /><Field k="Holat" v={r.status_display ?? "—"} />
        </>}
      </div>
      <div className="p-3 border-t border-gray-100 flex gap-2 shrink-0">
        {item.kind === "debt" && <>
          <button onClick={() => navigate("/notifications")} className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-primary-600 text-white text-sm font-medium hover:bg-primary-700"><Bell className="w-4 h-4" /> Eslatma</button>
          <button onClick={() => navigate(`/students/${r.student_id}`)} className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50">Profil <ArrowRight className="w-4 h-4" /></button>
        </>}
        {item.kind === "loss" && <button onClick={() => navigate("/branches")} className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-primary-600 text-white text-sm font-medium hover:bg-primary-700">Filial tahlili <ArrowRight className="w-4 h-4" /></button>}
        {item.kind === "leads" && <button onClick={() => navigate("/leads")} className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-primary-600 text-white text-sm font-medium hover:bg-primary-700">Qabulni ochish <ArrowRight className="w-4 h-4" /></button>}
      </div>
    </div>
  );
}
function Field({ k, v }: { k: string; v: ReactNode }) { return <div className="flex justify-between"><span className="text-gray-500">{k}</span><span className="font-medium text-gray-900 text-right">{v}</span></div>; }
