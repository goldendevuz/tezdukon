import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, Pencil, Trash2, Table2, LayoutGrid } from "lucide-react";
import { api } from "@/api/axios";
import toast from "react-hot-toast";
import { extractApiError } from "@/api/errors";
import { DataTable, Button, PhoneLink, type Column, type MenuItem } from "@/components/ui";
import { cn, useLocalPref } from "@/lib/cmd";

interface BranchStat {
  id: number;
  name: string;
  address: string;
  phone: string;
  status: string;
  capacity: number;
  rent_amount: number;
  working_hours: string;
  opening_date: string | null;
  description: string;
  manager: number | null;
  manager_name: string | null;
  student_count: number;
  student_paused: number;
  student_left: number;
  student_total: number;
  utilization: number;
  retention: number;
  income_total: number;
  income_month: number;
  expense_total: number;
  expense_month: number;
  net_profit: number;
  net_month: number;
  debt: number;
  rating: number;
  rank: number;
}

type SortKey = "rating" | "net_profit" | "income_total" | "expense_total" | "student_count" | "debt" | "retention" | "utilization";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "rating", label: "Reyting" },
  { key: "net_profit", label: "Sof foyda" },
  { key: "income_total", label: "Tushum" },
  { key: "expense_total", label: "Xarajat" },
  { key: "student_count", label: "Bola soni" },
  { key: "debt", label: "Qarzdorlik" },
  { key: "retention", label: "Ushlab qolish (feedback)" },
  { key: "utilization", label: "To'ldirilganlik" },
];

interface Employee { user: number; full_name: string }

const STATUS_LABELS: Record<string, string> = { ACTIVE: "Faol", INACTIVE: "Nofaol", CLOSED: "Yopilgan" };
const STATUS_COLORS: Record<string, string> = {
  ACTIVE: "bg-green-100 text-green-700",
  INACTIVE: "bg-yellow-100 text-yellow-700",
  CLOSED: "bg-red-100 text-red-700",
};

function fmtSom(n: number): string {
  const v = Math.round(n || 0);
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `${(v / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)} mln`;
  if (abs >= 1_000) return `${Math.round(v / 1_000)} ming`;
  return new Intl.NumberFormat("uz-UZ").format(v);
}

function ratingMeta(r: number) {
  if (r >= 80) return { label: "A'lo", color: "text-emerald-600", bg: "bg-emerald-500" };
  if (r >= 60) return { label: "Yaxshi", color: "text-blue-600", bg: "bg-blue-500" };
  if (r >= 40) return { label: "O'rta", color: "text-amber-600", bg: "bg-amber-500" };
  return { label: "Past", color: "text-rose-600", bg: "bg-rose-500" };
}

const emptyForm = {
  name: "", address: "", phone: "", status: "ACTIVE",
  capacity: "", working_hours: "", rent_amount: "",
  opening_date: "", description: "", manager: "",
};

export default function BranchesPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("rating");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<BranchStat | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [view, setView] = useLocalPref<"cards" | "table">("branches:view", "cards");

  const { data = [], isLoading } = useQuery<BranchStat[]>({
    queryKey: ["branches-stats"],
    queryFn: () => api.get("/branches/stats/").then((r) => r.data),
  });

  const { data: employees = [] } = useQuery<Employee[]>({
    queryKey: ["branch-managers"],
    queryFn: () =>
      api.get("/employees/?page_size=100").then((r) => r.data.results ?? r.data),
    enabled: showForm,
  });

  const saveMutation = useMutation({
    mutationFn: (payload: object) =>
      editing ? api.patch(`/branches/${editing.id}/`, payload) : api.post("/branches/", payload),
    onSuccess: () => {
      toast.success(editing ? "Filial yangilandi" : "Filial qo'shildi");
      qc.invalidateQueries({ queryKey: ["branches-stats"] });
      qc.invalidateQueries({ queryKey: ["branches"] });
      qc.invalidateQueries({ queryKey: ["branches-list"] });
      closeForm();
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/branches/${id}/`),
    onSuccess: () => {
      toast.success("Filial o'chirildi");
      qc.invalidateQueries({ queryKey: ["branches-stats"] });
    },
    onError: () => toast.error("O'chirishda xatolik (bog'liq ma'lumotlar bor bo'lishi mumkin)"),
  });

  function openEdit(b: BranchStat) {
    setEditing(b);
    setForm({
      name: b.name, address: b.address, phone: b.phone ?? "", status: b.status,
      capacity: String(b.capacity ?? ""), working_hours: b.working_hours ?? "",
      rent_amount: String(b.rent_amount ?? ""), opening_date: b.opening_date ?? "",
      description: b.description ?? "", manager: b.manager ? String(b.manager) : "",
    });
    setShowForm(true);
  }

  function closeForm() {
    setEditing(null);
    setShowForm(false);
    setForm(emptyForm);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      name: form.name,
      address: form.address,
      phone: form.phone || "",
      status: form.status,
      capacity: Number(form.capacity) || 0,
      rent_amount: Number(form.rent_amount) || 0,
      working_hours: form.working_hours || "",
      description: form.description || "",
      opening_date: form.opening_date || null,
      manager: form.manager ? Number(form.manager) : null,
    };
    saveMutation.mutate(payload);
  }

  const filtered = data
    .filter((b) => !search || `${b.name} ${b.address} ${b.phone}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (b[sortBy] as number) - (a[sortBy] as number))
    .map((b, i) => ({ ...b, rank: i + 1 }));

  const sortLabel = SORT_OPTIONS.find((o) => o.key === sortBy)?.label ?? "Reyting";

  const columns: Column<BranchStat & { rank: number }>[] = [
    { key: "rank", header: "#", align: "center", width: "w-12", exportValue: (b) => b.rank, cell: (b) => <span className="text-gray-400 font-medium tabular-nums">{b.rank}</span> },
    { key: "name", header: "Filial", alwaysVisible: true, sortValue: (b) => b.name.toLowerCase(), exportValue: (b) => b.name, cell: (b) => (<div><p className="font-medium text-gray-900">{b.name}</p><span className={`inline-block mt-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium ${STATUS_COLORS[b.status]}`}>{STATUS_LABELS[b.status]}</span></div>) },
    { key: "students", header: "Bola", align: "center", sortValue: (b) => b.student_count, exportValue: (b) => b.student_count, cell: (b) => <span><span className="font-medium text-gray-900">{b.student_count}</span>{b.capacity ? <span className="text-gray-400">/{b.capacity}</span> : null}</span> },
    { key: "util", header: "To'ldirilganlik", align: "center", defaultHidden: true, sortValue: (b) => b.utilization, exportValue: (b) => `${b.utilization}%`, cell: (b) => `${b.utilization}%` },
    { key: "income", header: "Tushum", align: "right", sortValue: (b) => b.income_total, exportValue: (b) => b.income_total, cell: (b) => <span className="text-green-700 font-medium">{fmtSom(b.income_total)}</span> },
    { key: "expense", header: "Xarajat", align: "right", defaultHidden: true, sortValue: (b) => b.expense_total, exportValue: (b) => b.expense_total, cell: (b) => fmtSom(b.expense_total) },
    { key: "net", header: "Sof foyda", align: "right", sortValue: (b) => b.net_profit, exportValue: (b) => b.net_profit, cell: (b) => <span className={b.net_profit >= 0 ? "text-emerald-700 font-medium" : "text-rose-600 font-medium"}>{fmtSom(b.net_profit)}</span> },
    { key: "debt", header: "Qarz", align: "right", sortValue: (b) => b.debt, exportValue: (b) => b.debt, cell: (b) => <span className={b.debt > 0 ? "text-rose-600" : "text-gray-500"}>{fmtSom(b.debt)}</span> },
    { key: "rating", header: "Reyting", align: "center", sortValue: (b) => b.rating, exportValue: (b) => b.rating, cell: (b) => <span className={`font-bold ${ratingMeta(b.rating).color}`}>{b.rating}</span> },
  ];
  const rowMenu = (b: BranchStat): MenuItem[] => [
    { id: "edit", label: "Tahrirlash", icon: <Pencil className="w-4 h-4" />, shortcut: "E", onSelect: () => openEdit(b) },
    { separator: true },
    { id: "del", label: "O'chirish", icon: <Trash2 className="w-4 h-4" />, danger: true, onSelect: () => { if (confirm(`"${b.name}" filialini o'chirishni tasdiqlaysizmi?`)) deleteMutation.mutate(b.id); } },
  ];
  const ViewSwitch = () => (
    <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5">
      <button onClick={() => setView("cards")} className={cn("inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium", view === "cards" ? "bg-primary-50 text-primary-700" : "text-gray-500 hover:text-gray-800")}><LayoutGrid className="w-4 h-4" /> Kartalar</button>
      <button onClick={() => setView("table")} className={cn("inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium", view === "table" ? "bg-primary-50 text-primary-700" : "text-gray-500 hover:text-gray-800")}><Table2 className="w-4 h-4" /> Jadval</button>
    </div>
  );

  // Umumiy ko'rsatkichlar
  const totals = data.reduce(
    (a, b) => ({
      students: a.students + b.student_count,
      income: a.income + b.income_total,
      net: a.net + b.net_profit,
      debt: a.debt + b.debt,
    }),
    { students: 0, income: 0, net: 0, debt: 0 }
  );

  return (
    <div className="p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Filiallar</h1>
          <p className="text-gray-500 text-sm">{data.length} ta filial · {sortLabel} bo'yicha saralangan</p>
        </div>
        <div className="flex items-center gap-2">
          <ViewSwitch />
          <Button onClick={() => setShowForm(true)} icon={<Building2 className="w-4 h-4" />}>Filial qo'shish</Button>
        </div>
      </div>

      {/* Umumiy strip */}
      {data.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          {[
            { label: "Jami bola", value: String(totals.students) },
            { label: "Umumiy tushum", value: fmtSom(totals.income) },
            { label: "Sof foyda", value: fmtSom(totals.net), neg: totals.net < 0 },
            { label: "Umumiy qarzdorlik", value: fmtSom(totals.debt), neg: totals.debt > 0 },
          ].map((c) => (
            <div key={c.label} className="bg-white border border-gray-200 rounded-xl p-3 text-center">
              <p className={`text-lg sm:text-xl font-bold ${c.neg ? "text-rose-600" : "text-gray-900"}`}>{c.value}</p>
              <p className="text-[11px] text-gray-400 mt-0.5">{c.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Search + saralash */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <input
          type="text"
          placeholder="Filial qidirish..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="border border-gray-300 rounded-lg px-4 py-2 w-full sm:w-64 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500 shrink-0">Saralash:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {SORT_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
        </div>
      </div>

      {/* Saralash chiplari (tez tanlov) */}
      <div className="flex flex-wrap gap-2 mb-4">
        {SORT_OPTIONS.map((o) => (
          <button
            key={o.key}
            onClick={() => setSortBy(o.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              sortBy === o.key
                ? "bg-blue-600 text-white"
                : "bg-white border border-gray-200 text-gray-600 hover:border-blue-300"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>

      {/* Table view */}
      {view === "table" && (
        <DataTable<BranchStat & { rank: number }>
          rows={filtered} columns={columns} getId={(b) => b.id} storageKey="branches" loading={isLoading} rowMenu={rowMenu} exportName="filiallar"
          onRowClick={openEdit} onEditRow={openEdit}
          emptyState={<div className="text-center py-12 text-gray-400 text-sm">Filial topilmadi</div>}
        />
      )}

      {/* Cards */}
      {view === "cards" && (isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[...Array(4)].map((_, i) => <div key={i} className="h-56 bg-white rounded-2xl border animate-pulse" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border p-12 text-center text-gray-400">
          <p className="text-3xl mb-2">🏢</p>
          <p>Filial topilmadi</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((b) => {
            const rm = ratingMeta(b.rating);
            const isFirst = b.rank === 1;
            const isTopRating = isFirst && sortBy === "rating" && b.rating > 0;
            return (
              <div
                key={b.id}
                className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${
                  isTopRating ? "border-amber-300 ring-1 ring-amber-200" : isFirst ? "border-blue-300 ring-1 ring-blue-200" : "border-gray-200"
                }`}
              >
                {/* Top branch banner */}
                {isTopRating ? (
                  <div className="bg-gradient-to-r from-amber-400 to-amber-500 text-white text-xs font-semibold px-4 py-1.5 flex items-center gap-1.5">
                    🏆 Eng yuqori reytingli filial
                  </div>
                ) : isFirst ? (
                  <div className="bg-blue-50 text-blue-700 text-xs font-semibold px-4 py-1.5 flex items-center gap-1.5">
                    ⭐ {sortLabel} bo'yicha 1-o'rin
                  </div>
                ) : null}

                <div className="p-4">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className={`w-9 h-9 rounded-lg flex items-center justify-center text-white text-sm font-bold shrink-0 ${
                        isTopRating ? "bg-amber-500" : isFirst ? "bg-blue-600" : "bg-gray-700"
                      }`}>
                        #{b.rank}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-gray-900 truncate">{b.name}</p>
                        <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-medium ${STATUS_COLORS[b.status]}`}>
                          {STATUS_LABELS[b.status]}
                        </span>
                      </div>
                    </div>
                    {/* Rating */}
                    <div className="text-right shrink-0">
                      <p className={`text-2xl font-bold leading-none ${rm.color}`}>{b.rating}</p>
                      <p className={`text-[10px] font-medium ${rm.color}`}>{rm.label}</p>
                    </div>
                  </div>

                  {/* To'ldirilganlik bar */}
                  <div className="mb-3">
                    <div className="flex justify-between text-[11px] text-gray-500 mb-1">
                      <span>To'ldirilganlik</span>
                      <span>{b.student_count}{b.capacity ? `/${b.capacity}` : ""} · {b.utilization}%</span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div className={rm.bg + " h-full rounded-full"} style={{ width: `${Math.min(100, b.utilization)}%` }} />
                    </div>
                  </div>

                  {/* Moliya ko'rsatkichlari */}
                  <div className="grid grid-cols-3 gap-2 mb-3">
                    <Metric label="Bola" value={String(b.student_count)} sub={b.student_left ? `${b.student_left} ketgan` : "faol"} />
                    <Metric label="Tushum" value={fmtSom(b.income_total)} sub="jami" valueClass="text-green-700" />
                    <Metric
                      label="Sof foyda"
                      value={fmtSom(b.net_profit)}
                      sub="tushum−xarajat"
                      valueClass={b.net_profit >= 0 ? "text-emerald-700" : "text-rose-600"}
                    />
                  </div>

                  {/* Qo'shimcha: qarz + xarajat + retention */}
                  <div className="grid grid-cols-3 gap-2 mb-3 text-center">
                    <MiniStat
                      label="Qarzdorlik"
                      value={fmtSom(b.debt)}
                      valueClass={b.debt > 0 ? "text-rose-600" : "text-gray-700"}
                    />
                    <MiniStat label="Xarajat" value={fmtSom(b.expense_total)} />
                    <MiniStat label="Ushlab qolish" value={`${b.retention}%`} />
                  </div>

                  {/* Ma'lumotlar */}
                  <div className="space-y-1 text-xs text-gray-500 border-t border-gray-100 pt-2.5">
                    {b.manager_name && <p>👤 Menejer: <span className="text-gray-700">{b.manager_name}</span></p>}
                    {b.working_hours && <p>🕒 {b.working_hours}</p>}
                    {b.rent_amount > 0 && <p>🏠 Ijara: <span className="text-gray-700">{fmtSom(b.rent_amount)} so'm/oy</span></p>}
                    <p className="truncate">📍 {b.address}</p>
                    {b.phone && <div className="flex items-center gap-1.5"><span>📞</span><PhoneLink phone={b.phone} /></div>}
                  </div>

                  {/* Amallar */}
                  <div className="flex gap-2 mt-3 pt-3 border-t border-gray-100">
                    <button
                      onClick={() => openEdit(b)}
                      className="flex-1 text-sm border border-blue-200 text-blue-700 hover:bg-blue-50 rounded-lg py-2 font-medium transition-colors"
                    >
                      Tahrirlash
                    </button>
                    <button
                      onClick={() => { if (confirm(`"${b.name}" filialini o'chirishni tasdiqlaysizmi?`)) deleteMutation.mutate(b.id); }}
                      className="px-3 text-sm border border-gray-200 text-gray-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 rounded-lg py-2 transition-colors"
                    >
                      O'chirish
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ))}

      {/* Modal form */}
      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b sticky top-0 bg-white z-10">
              <h2 className="font-semibold text-gray-900">{editing ? "Filialni tahrirlash" : "Yangi filial"}</h2>
              <button onClick={closeForm} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Nomi <span className="text-red-500">*</span></label>
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Telefon</label>
                  <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+998..." className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Manzil <span className="text-red-500">*</span></label>
                <input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Menejer</label>
                <select value={form.manager} onChange={(e) => setForm({ ...form, manager: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  <option value="">— Menejer tanlang —</option>
                  {employees.map((emp) => <option key={emp.user} value={emp.user}>{emp.full_name}</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Holat</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="ACTIVE">Faol</option>
                    <option value="INACTIVE">Nofaol</option>
                    <option value="CLOSED">Yopilgan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Sig'im</label>
                  <input type="number" min="0" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                    className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Ijara (so'm/oy)</label>
                  <input type="number" min="0" value={form.rent_amount} onChange={(e) => setForm({ ...form, rent_amount: e.target.value })}
                    className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Ish vaqti</label>
                  <input placeholder="09:00 - 20:00" value={form.working_hours} onChange={(e) => setForm({ ...form, working_hours: e.target.value })}
                    className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Ochilgan sana</label>
                  <input type="date" value={form.opening_date} onChange={(e) => setForm({ ...form, opening_date: e.target.value })}
                    className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Izoh</label>
                <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Qo'shimcha ma'lumot..."
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none" />
              </div>

              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={saveMutation.isPending}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium py-2.5 rounded-lg text-sm">
                  {saveMutation.isPending ? "Saqlanmoqda..." : "Saqlash"}
                </button>
                <button type="button" onClick={closeForm}
                  className="flex-1 border border-gray-300 hover:bg-gray-50 text-gray-700 font-medium py-2.5 rounded-lg text-sm">
                  Bekor qilish
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function Metric({ label, value, sub, valueClass = "text-gray-900" }: { label: string; value: string; sub?: string; valueClass?: string }) {
  return (
    <div className="bg-gray-50 rounded-lg p-2 text-center">
      <p className={`text-base font-bold leading-tight ${valueClass}`}>{value}</p>
      <p className="text-[10px] text-gray-400 mt-0.5">{label}</p>
      {sub && <p className="text-[9px] text-gray-300">{sub}</p>}
    </div>
  );
}

function MiniStat({ label, value, valueClass = "text-gray-700" }: { label: string; value: string; valueClass?: string }) {
  return (
    <div>
      <p className={`text-sm font-semibold ${valueClass}`}>{value}</p>
      <p className="text-[10px] text-gray-400">{label}</p>
    </div>
  );
}
