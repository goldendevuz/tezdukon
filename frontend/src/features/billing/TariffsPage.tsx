/**
 * §14.1 Tarif va qo'shimcha xizmatlar.
 */

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Power } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import SearchableSelect from "@/components/ui/SearchableSelect";
import type { ExtraService, Tariff } from "./types";
import { PERIODS, money } from "./types";
import { DataTable, Button, type Column, type MenuItem } from "@/components/ui";
import { cn } from "@/lib/cmd";

interface Branch { id: number; name: string }
function unwrap<T>(d: any): T[] { return Array.isArray(d) ? d : d?.results ?? []; }
function useBranches() { return useQuery<Branch[]>({ queryKey: ["billing-branches"], queryFn: () => api.get("/branches/?page_size=100").then((r) => unwrap<Branch>(r.data)) }); }

export default function TariffsPage() {
  const [tab, setTab] = useState<"tariffs" | "services">("tariffs");
  return (
    <div className="p-4 md:p-6">
      <div className="mb-4"><h1 className="text-2xl font-bold text-gray-900 tracking-tight">Tarif va xizmatlar</h1><p className="text-gray-500 text-sm mt-0.5">Oylik to'lov, kechikish jarimasi va qo'shimcha xizmatlar</p></div>
      <div className="flex gap-1 mb-5 border-b border-gray-200">
        {([["tariffs", "Tariflar"], ["services", "Qo'shimcha xizmatlar"]] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={cn("px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors", tab === k ? "border-primary-600 text-primary-700" : "border-transparent text-gray-500 hover:text-gray-800")}>{label}</button>
        ))}
      </div>
      {tab === "tariffs" ? <TariffsTab /> : <ServicesTab />}
    </div>
  );
}

function TariffsTab() {
  const qc = useQueryClient();
  const { data: branches = [] } = useBranches();
  const [f, setF] = useState({ name: "", branch: "", price: "", late_fee_percent: "0", effective_from: "" });
  const { data, isLoading } = useQuery({ queryKey: ["tariffs"], queryFn: () => api.get("/billing/tariffs/?page_size=100").then((r) => r.data) });
  const tariffs = unwrap<Tariff>(data);

  const create = useMutation({
    mutationFn: () => api.post("/billing/tariffs/", { name: f.name.trim(), branch: f.branch ? Number(f.branch) : null, period: "MONTHLY", price: f.price, late_fee_percent: f.late_fee_percent || "0", effective_from: f.effective_from }),
    onSuccess: () => { toast.success("Tarif qo'shildi"); setF({ name: "", branch: "", price: "", late_fee_percent: "0", effective_from: "" }); qc.invalidateQueries({ queryKey: ["tariffs"] }); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });
  const toggle = useMutation({ mutationFn: (t: Tariff) => api.patch(`/billing/tariffs/${t.id}/`, { is_active: !t.is_active }), onSuccess: () => qc.invalidateQueries({ queryKey: ["tariffs"] }), onError: (e: any) => toast.error(extractApiError(e)) });
  const valid = f.name.trim() && f.price && f.effective_from;

  const columns: Column<Tariff>[] = [
    { key: "name", header: "Tarif", alwaysVisible: true, sortValue: (t) => t.name.toLowerCase(), exportValue: (t) => t.name, cell: (t) => <span className="font-medium text-gray-900">{t.name}</span> },
    { key: "branch", header: "Filial", sortValue: (t) => t.branch_name ?? "", exportValue: (t) => t.branch_name ?? "Barchasi", cell: (t) => t.branch_name ?? <span className="text-gray-400">Barchasi</span> },
    { key: "period", header: "Davr", defaultHidden: true, exportValue: (t) => PERIODS[t.period] ?? t.period_display, cell: (t) => PERIODS[t.period] ?? t.period_display },
    { key: "price", header: "Narxi", align: "right", sortValue: (t) => Number(t.price), exportValue: (t) => t.price, cell: (t) => <span className="font-medium text-gray-900">{money(t.price)}</span> },
    { key: "late", header: "Jarima", align: "center", exportValue: (t) => t.late_fee_percent, cell: (t) => Number(t.late_fee_percent) > 0 ? `${Number(t.late_fee_percent)}%` : "—" },
    { key: "eff", header: "Amal qiladi", defaultHidden: true, exportValue: (t) => t.effective_from, cell: (t) => <span className="text-sm text-gray-500">{t.effective_from}{t.effective_to ? ` — ${t.effective_to}` : ""}</span> },
    { key: "status", header: "Holat", align: "center", sortValue: (t) => (t.is_active ? 0 : 1), exportValue: (t) => (t.is_active ? "Faol" : "Nofaol"), cell: (t) => <span className={`px-2 py-1 rounded-full text-xs font-medium ${t.is_active ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>{t.is_active ? "Faol" : "Nofaol"}</span> },
  ];
  const rowMenu = (t: Tariff): MenuItem[] => [{ id: "toggle", label: t.is_active ? "Nofaol qilish" : "Faollashtirish", icon: <Power className="w-4 h-4" />, onSelect: () => toggle.mutate(t) }];

  return (
    <>
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-5">
        <p className="font-semibold text-gray-900 mb-3 text-sm">Yangi tarif</p>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Tarif nomi" className="ds-input" />
          <SearchableSelect value={f.branch} onChange={(v) => setF({ ...f, branch: v })} options={branches.map((b) => ({ value: String(b.id), label: b.name }))} placeholder="Barcha filiallar" allowEmpty />
          <input type="number" min={0} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder="Narxi" className="ds-input" />
          <input type="number" min={0} step="0.01" value={f.late_fee_percent} onChange={(e) => setF({ ...f, late_fee_percent: e.target.value })} placeholder="Jarima %" className="ds-input" />
          <input type="date" value={f.effective_from} onChange={(e) => setF({ ...f, effective_from: e.target.value })} className="ds-input" />
        </div>
        <Button className="mt-3" loading={create.isPending} disabled={!valid} onClick={() => create.mutate()}>Qo'shish</Button>
      </div>
      <DataTable<Tariff> rows={tariffs} columns={columns} getId={(t) => t.id} storageKey="tariffs" loading={isLoading} rowMenu={rowMenu} exportName="tariflar"
        emptyState={<div className="text-center py-12 text-gray-400 text-sm">Tarif yo'q</div>} />
    </>
  );
}

function ServicesTab() {
  const qc = useQueryClient();
  const { data: branches = [] } = useBranches();
  const [f, setF] = useState({ name: "", branch: "", price: "" });
  const { data, isLoading } = useQuery({ queryKey: ["extra-services"], queryFn: () => api.get("/billing/services/?page_size=100").then((r) => r.data) });
  const services = unwrap<ExtraService>(data);
  const create = useMutation({
    mutationFn: () => api.post("/billing/services/", { name: f.name.trim(), branch: f.branch ? Number(f.branch) : null, price: f.price, period: "MONTHLY" }),
    onSuccess: () => { toast.success("Xizmat qo'shildi"); setF({ name: "", branch: "", price: "" }); qc.invalidateQueries({ queryKey: ["extra-services"] }); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const columns: Column<ExtraService>[] = [
    { key: "name", header: "Xizmat", alwaysVisible: true, sortValue: (s) => s.name.toLowerCase(), exportValue: (s) => s.name, cell: (s) => <span className="font-medium text-gray-900">{s.name}</span> },
    { key: "branch", header: "Filial", exportValue: (s) => s.branch_name ?? "Barchasi", cell: (s) => s.branch_name ?? <span className="text-gray-400">Barchasi</span> },
    { key: "price", header: "Narxi", align: "right", sortValue: (s) => Number(s.price), exportValue: (s) => s.price, cell: (s) => <span className="font-medium text-gray-900">{money(s.price)}</span> },
    { key: "status", header: "Holat", align: "center", exportValue: (s) => (s.is_active ? "Faol" : "Nofaol"), cell: (s) => <span className={`px-2 py-1 rounded-full text-xs font-medium ${s.is_active ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>{s.is_active ? "Faol" : "Nofaol"}</span> },
  ];

  return (
    <>
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-5">
        <p className="font-semibold text-gray-900 mb-3 text-sm">Yangi xizmat</p>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ovqatlanish, transport..." className="ds-input" />
          <SearchableSelect value={f.branch} onChange={(v) => setF({ ...f, branch: v })} options={branches.map((b) => ({ value: String(b.id), label: b.name }))} placeholder="Barcha filiallar" allowEmpty />
          <input type="number" min={0} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder="Oylik narxi" className="ds-input" />
          <Button loading={create.isPending} disabled={!f.name.trim() || !f.price} onClick={() => create.mutate()}>Qo'shish</Button>
        </div>
      </div>
      <DataTable<ExtraService> rows={services} columns={columns} getId={(s) => s.id} storageKey="services" loading={isLoading} exportName="xizmatlar"
        emptyState={<div className="text-center py-12 text-gray-400 text-sm">Xizmat yo'q</div>} />
    </>
  );
}
