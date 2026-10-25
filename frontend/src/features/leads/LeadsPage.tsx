/**
 * §13 Qabul CRM va lead voronkasi.
 */

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { UserPlus, LayoutList, Table2, Eye, X } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import type { FunnelStats, Lead } from "./types";
import { SOURCE_OPTIONS, STATUS_CLS, sourceIcon } from "./types";
import LeadDrawer from "./LeadDrawer";
import { DataTable, Button, Kbd, PhoneLink, type Column, type MenuItem } from "@/components/ui";
import { cn, useLocalPref } from "@/lib/cmd";

function unwrap<T>(d: any): T[] { return Array.isArray(d) ? d : d?.results ?? []; }

export default function LeadsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<Lead | null>(null);
  const [view, setView] = useLocalPref<"list" | "table">("leads:view", "table");

  const { data: funnel } = useQuery<FunnelStats>({ queryKey: ["lead-funnel"], queryFn: () => api.get("/leads/funnel/").then((r) => r.data) });
  const { data, isLoading } = useQuery({ queryKey: ["leads", search, stageFilter], queryFn: () => api.get(`/leads/?search=${encodeURIComponent(search)}${stageFilter ? `&status=${stageFilter}` : ""}`).then((r) => r.data) });
  const leads = unwrap<Lead>(data);

  const columns: Column<Lead>[] = [
    { key: "name", header: "Lead", alwaysVisible: true, sortValue: (l) => l.full_name.toLowerCase(), exportValue: (l) => l.full_name, cell: (l) => (<div><p className="font-medium text-gray-900">{l.full_name}</p>{l.child_name && <p className="text-xs text-gray-400">bola: {l.child_name}</p>}</div>) },
    { key: "phone", header: "Telefon", exportValue: (l) => l.phone, filterValue: (l) => l.phone, cell: (l) => <PhoneLink phone={l.phone} /> },
    { key: "source", header: "Manba", sortValue: (l) => l.source, exportValue: (l) => l.source_display, cell: (l) => <span className="text-gray-600 text-sm inline-flex items-center gap-1">{sourceIcon(l.source)} {l.source_display}</span> },
    { key: "branch", header: "Filial", defaultHidden: true, exportValue: (l) => l.branch_name ?? "", cell: (l) => <span className="text-gray-500 text-xs">{l.branch_name ?? "—"}</span> },
    { key: "status", header: "Holat", align: "center", sortValue: (l) => l.status, exportValue: (l) => l.status_display, cell: (l) => <span className={`text-xs px-2 py-1 rounded-full font-medium ${STATUS_CLS[l.status] ?? "bg-gray-100 text-gray-500"}`}>{l.status_display}</span> },
  ];
  const rowMenu = (l: Lead): MenuItem[] => [{ id: "open", label: "Ochish / bosqichni o'zgartirish", icon: <Eye className="w-4 h-4" />, shortcut: "↵", onSelect: () => setSelected(l) }];

  return (
    <div className="p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div><h1 className="text-2xl font-bold text-gray-900 tracking-tight">Qabul</h1><p className="text-gray-500 text-sm mt-0.5">Lead voronkasi va qabul jarayoni</p></div>
        <Button onClick={() => setShowForm(true)} icon={<UserPlus className="w-4 h-4" />}>Yangi lead</Button>
      </div>

      {funnel && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          <div className="bg-white border border-gray-200 rounded-xl p-4"><p className="text-xs text-gray-500">Jami (90 kun)</p><p className="text-lg font-bold text-gray-900">{funnel.total}</p></div>
          <div className="bg-white border border-gray-200 rounded-xl p-4"><p className="text-xs text-gray-500">Faol</p><p className="text-lg font-bold text-primary-600">{funnel.active}</p></div>
          <div className="bg-white border border-gray-200 rounded-xl p-4"><p className="text-xs text-gray-500">Qabul qilindi</p><p className="text-lg font-bold text-green-600">{funnel.converted}</p></div>
          <div className="bg-white border border-gray-200 rounded-xl p-4"><p className="text-xs text-gray-500">Konversiya</p><p className="text-lg font-bold text-gray-900">{funnel.conversion_rate}%</p></div>
        </div>
      )}

      {funnel && (
        <div className="flex gap-2 overflow-x-auto pb-2 mb-3">
          <button onClick={() => setStageFilter(null)} className={cn("shrink-0 px-3 py-1.5 rounded-full text-xs font-medium", !stageFilter ? "bg-primary-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200")}>Barchasi</button>
          {funnel.stages.map((s) => (
            <button key={s.status} onClick={() => setStageFilter(stageFilter === s.status ? null : s.status)} className={cn("shrink-0 px-3 py-1.5 rounded-full text-xs font-medium", stageFilter === s.status ? "bg-primary-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200")}>{s.label} <span className="opacity-60">({s.count})</span></button>
          ))}
        </div>
      )}

      {view === "table" ? (
        <DataTable<Lead>
          rows={leads} columns={columns} getId={(l) => l.id} storageKey="leads" loading={isLoading} rowMenu={rowMenu} exportName="leadlar"
          onRowClick={(l) => setSelected(l)}
          emptyState={<div className="text-center py-12 text-gray-400"><UserPlus className="w-8 h-8 mx-auto mb-2 opacity-50" /><p className="text-sm">Lead yo'q</p></div>}
          toolbarLeft={<div className="relative w-full max-w-xs"><input data-search value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ism yoki telefon…" className="w-full h-9 pl-3 pr-9 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500" /><Kbd className="absolute right-2 top-1/2 -translate-y-1/2">/</Kbd></div>}
          toolbarRight={<ViewSwitcher view={view} setView={setView} />}
        />
      ) : (
        <>
          <div className="flex items-center gap-2 mb-3">
            <div className="relative w-full max-w-xs"><input data-search value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ism yoki telefon…" className="w-full h-9 pl-3 pr-9 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500" /><Kbd className="absolute right-2 top-1/2 -translate-y-1/2">/</Kbd></div>
            <div className="ml-auto"><ViewSwitcher view={view} setView={setView} /></div>
          </div>
          {isLoading ? <div className="h-40 bg-white rounded-xl border animate-pulse" /> : leads.length === 0 ? (
            <div className="bg-white rounded-xl border p-10 text-center text-gray-400">Lead yo'q</div>
          ) : (
            <div className="space-y-2">
              {leads.map((lead) => (
                <button key={lead.id} onClick={() => setSelected(lead)} className="w-full bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-3 text-left hover:bg-gray-50">
                  <div className="text-xl shrink-0">{sourceIcon(lead.source)}</div>
                  <div className="flex-1 min-w-0"><p className="font-semibold text-gray-900 text-sm">{lead.full_name}{lead.child_name && <span className="text-gray-400 font-normal"> · bola: {lead.child_name}</span>}</p><p className="text-xs text-gray-400">{lead.phone}{lead.branch_name && ` · ${lead.branch_name}`}{lead.source_display && ` · ${lead.source_display}`}</p></div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0 ${STATUS_CLS[lead.status] ?? "bg-gray-100 text-gray-500"}`}>{lead.status_display}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {showForm && <LeadForm onClose={() => setShowForm(false)} />}
      {selected && <LeadDrawer lead={selected} onClose={() => setSelected(null)} onChanged={() => { qc.invalidateQueries({ queryKey: ["leads"] }); qc.invalidateQueries({ queryKey: ["lead-funnel"] }); setSelected(null); }} />}
    </div>
  );
}

function ViewSwitcher({ view, setView }: { view: "list" | "table"; setView: (v: "list" | "table") => void }) {
  return (
    <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5">
      <button onClick={() => setView("table")} className={cn("inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium", view === "table" ? "bg-primary-50 text-primary-700" : "text-gray-500 hover:text-gray-800")}><Table2 className="w-4 h-4" /> Jadval</button>
      <button onClick={() => setView("list")} className={cn("inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium", view === "list" ? "bg-primary-50 text-primary-700" : "text-gray-500 hover:text-gray-800")}><LayoutList className="w-4 h-4" /> Ro'yxat</button>
    </div>
  );
}

function LeadForm({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ first_name: "", last_name: "", phone: "", parent_name: "", child_name: "", source: "INSTAGRAM", branch: "", comment: "" });
  const { data: branches = [] } = useQuery({ queryKey: ["lead-branches"], queryFn: () => api.get("/branches/?page_size=100").then((r) => unwrap<any>(r.data)) });
  const create = useMutation({
    mutationFn: () => api.post("/leads/", { ...f, branch: f.branch ? Number(f.branch) : null }),
    onSuccess: () => { toast.success("Lead qo'shildi"); qc.invalidateQueries({ queryKey: ["leads"] }); qc.invalidateQueries({ queryKey: ["lead-funnel"] }); onClose(); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });
  return (
    <div className="fixed inset-0 bg-black/40 flex items-end md:items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-lg p-5 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4"><h2 className="font-bold text-gray-900">Yangi lead</h2><button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
        <div className="grid grid-cols-2 gap-3">
          <input value={f.first_name} onChange={(e) => setF({ ...f, first_name: e.target.value })} placeholder="Ism" className="ds-input" />
          <input value={f.last_name} onChange={(e) => setF({ ...f, last_name: e.target.value })} placeholder="Familiya" className="ds-input" />
          <input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="Telefon" className="ds-input" />
          <input value={f.parent_name} onChange={(e) => setF({ ...f, parent_name: e.target.value })} placeholder="Ota-ona ismi" className="ds-input" />
          <input value={f.child_name} onChange={(e) => setF({ ...f, child_name: e.target.value })} placeholder="Bola ismi" className="ds-input" />
          <select value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} className="ds-input">{SOURCE_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
          <select value={f.branch} onChange={(e) => setF({ ...f, branch: e.target.value })} className="ds-input col-span-2"><option value="">Filial tanlang</option>{branches.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
        </div>
        <textarea value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} placeholder="Izoh" rows={2} className="ds-input w-full mt-3" />
        <div className="flex gap-2 mt-4"><Button className="flex-1" loading={create.isPending} disabled={!f.first_name.trim() || !f.phone.trim()} onClick={() => create.mutate()}>Qo'shish</Button><Button variant="secondary" onClick={onClose}>Bekor</Button></div>
      </div>
    </div>
  );
}
