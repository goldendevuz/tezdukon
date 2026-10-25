import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { X, Info, Building2 } from "lucide-react";
import { api } from "@/api/axios";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { useBranchStore } from "@/store/branchStore";
import { DataTable, Kbd, SegmentedTabs, FilterPopover, PhoneLink, ClearIcon, type Column } from "@/components/ui";

interface Employee {
  id: number; full_name: string; phone: string; role: string; position: string;
  branch: number | null; branch_name: string | null; status: string;
  salary_type: string; base_salary: number; hire_date: string;
}
interface Branch { id: number; name: string }

const STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  ACTIVE: { color: "bg-green-100 text-green-700", label: "Faol" },
  ON_VACATION: { color: "bg-blue-100 text-blue-700", label: "Ta'tilda" },
  SUSPENDED: { color: "bg-yellow-100 text-yellow-700", label: "To'xtatilgan" },
  FIRED: { color: "bg-red-100 text-red-700", label: "Ishdan bo'shatilgan" },
  ARCHIVED: { color: "bg-gray-100 text-gray-600", label: "Arxivlangan" },
};
const STATUS_DOTS: Record<string, string> = { ACTIVE: "#16a34a", ON_VACATION: "#2563eb", SUSPENDED: "#ca8a04", FIRED: "#dc2626", ARCHIVED: "#6b7280" };
const SALARY_TYPE_LABELS: Record<string, string> = {
  FIXED: "Belgilangan", PER_CHILD: "Bola soni", HOURLY: "Soatlik",
  PER_LESSON: "Darslik", PERCENTAGE: "Foizlik", KPI_BASED: "KPI asosida", MIXED: "Aralash",
};
const fmt = (n: number) => new Intl.NumberFormat("uz-UZ").format(Math.round(n));
const MONTHS = ["", "Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];

interface Salary { id: number; period_month: number; period_year: number; base_amount: number; lesson_bonus: number; kpi_bonus: number; other_bonus: number; penalty: number; final_amount: number; status: string; status_display: string; paid_at: string | null; }
const SALARY_STATUS_COLORS: Record<string, string> = { PAID: "bg-green-100 text-green-700", APPROVED: "bg-blue-100 text-blue-700", CALCULATED: "bg-yellow-100 text-yellow-700", DRAFT: "bg-gray-100 text-gray-500", CANCELED: "bg-red-100 text-red-700" };

function SalaryHistory({ employeeId }: { employeeId: number }) {
  const { data = [], isLoading } = useQuery<Salary[]>({
    queryKey: ["employee-salaries", employeeId],
    queryFn: () => api.get(`/payroll/?employee=${employeeId}&page_size=50`).then((r) => r.data.results ?? r.data),
  });
  if (isLoading) return <div className="mt-4 h-16 bg-gray-100 rounded-lg animate-pulse" />;
  if (data.length === 0) return <p className="mt-4 text-sm text-gray-400">Maosh tarixi yo'q</p>;
  const totals = data.reduce((a, s) => ({ paid: a.paid + (s.status === "PAID" ? Number(s.final_amount) : 0), bonus: a.bonus + Number(s.lesson_bonus) + Number(s.kpi_bonus) + Number(s.other_bonus) }), { paid: 0, bonus: 0 });
  return (
    <div className="mt-4">
      <p className="text-sm font-semibold text-gray-800 mb-2">Maosh / to'lov tarixi</p>
      <div className="flex gap-4 text-xs text-gray-500 mb-2">
        <span>Jami to'langan: <span className="font-semibold text-green-700">{fmt(totals.paid)} so'm</span></span>
        <span>Jami premiya: <span className="font-semibold text-primary-700">{fmt(totals.bonus)} so'm</span></span>
      </div>
      <div className="space-y-1.5">
        {data.map((s) => {
          const bonus = Number(s.lesson_bonus) + Number(s.kpi_bonus) + Number(s.other_bonus);
          return (
            <div key={s.id} className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2">
              <div><p className="text-sm font-medium text-gray-900">{MONTHS[s.period_month]} {s.period_year}</p><p className="text-xs text-gray-400">Asosiy {fmt(Number(s.base_amount))}{bonus > 0 ? ` · +${fmt(bonus)} premiya` : ""}</p></div>
              <div className="text-right"><p className="font-bold text-gray-900 text-sm">{fmt(Number(s.final_amount))}</p><span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${SALARY_STATUS_COLORS[s.status] ?? "bg-gray-100 text-gray-500"}`}>{s.status_display}</span></div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function EmployeesPage() {
  const { activeBranch } = useBranchStore();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ACTIVE");
  const [branchFilter, setBranchFilter] = useState(activeBranch);
  const [selected, setSelected] = useState<Employee | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { setBranchFilter(activeBranch); }, [activeBranch]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      e.preventDefault(); searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const params = new URLSearchParams({ page_size: "100", ...(search && { search }), ...(statusFilter && { status: statusFilter }), ...(branchFilter && { branch: branchFilter }) });
  const { data, isLoading } = useQuery({ queryKey: ["employees", search, statusFilter, branchFilter], queryFn: () => api.get(`/employees/?${params}`).then((r) => r.data), staleTime: 60_000 });
  const { data: branches = [] } = useQuery<Branch[]>({ queryKey: ["branches-list"], queryFn: () => api.get("/branches/?page_size=100").then((r) => r.data.results ?? r.data) });

  const employees: Employee[] = data?.results ?? data ?? [];

  const columns: Column<Employee>[] = [
    { key: "name", header: "Xodim", alwaysVisible: true, sortValue: (e) => e.full_name.toLowerCase(), exportValue: (e) => e.full_name, cell: (e) => (<div><p className="font-medium text-gray-900">{e.full_name}</p>{e.position && <p className="text-xs text-gray-400">{e.position}</p>}</div>) },
    { key: "phone", header: "Telefon", defaultHidden: true, exportValue: (e) => e.phone, filterValue: (e) => e.phone, cell: (e) => <PhoneLink phone={e.phone} /> },
    { key: "role", header: "Lavozim", sortValue: (e) => e.role, exportValue: (e) => e.role, cell: (e) => <span className="text-gray-700">{e.role}</span> },
    { key: "branch", header: "Filial", defaultHidden: true, sortValue: (e) => e.branch_name ?? "", exportValue: (e) => e.branch_name ?? "", cell: (e) => <span className="text-gray-500 text-xs">{e.branch_name ?? "—"}</span> },
    { key: "salary_type", header: "Maosh turi", exportValue: (e) => SALARY_TYPE_LABELS[e.salary_type] ?? e.salary_type, cell: (e) => <span className="text-gray-600 text-xs">{SALARY_TYPE_LABELS[e.salary_type] ?? e.salary_type}</span> },
    { key: "salary", header: "Asosiy maosh", align: "right", sortValue: (e) => Number(e.base_salary), exportValue: (e) => e.base_salary, cell: (e) => <span className="font-medium text-gray-900">{Number(e.base_salary) > 0 ? `${fmt(Number(e.base_salary))} so'm` : "—"}</span> },
    { key: "status", header: "Holat", align: "center", sortValue: (e) => e.status, filterType: "select", filterValue: (e) => e.status, filterDisabled: !!statusFilter, filterOptions: Object.entries(STATUS_CONFIG).map(([value, v]) => ({ value, label: v.label, dot: STATUS_DOTS[value] })), exportValue: (e) => STATUS_CONFIG[e.status]?.label ?? e.status, cell: (e) => { const c = STATUS_CONFIG[e.status] ?? { color: "bg-gray-100 text-gray-500", label: e.status }; return <span className={`px-2 py-1 rounded-full text-xs font-medium ${c.color}`}>{c.label}</span>; } },
  ];

  return (
    <div className="p-4 md:p-6">
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Xodimlar</h1>
        <p className="text-gray-500 text-sm mt-0.5 flex items-center gap-1.5">
          {employees.length} ta xodim
          <span className="inline-flex items-center gap-1 text-xs text-amber-700 ml-1"><Info className="w-3.5 h-3.5" /> qo'shish/tahrir Admin panelida</span>
        </p>
      </div>

      {/* Aktiv filtr chiplari */}
      {branchFilter && (
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          <span className="text-xs text-gray-400">Filtrlar:</span>
          <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-primary-50 border border-primary-100 text-primary-700 text-xs">Filial: {branches.find((b) => String(b.id) === branchFilter)?.name ?? branchFilter}<button onClick={() => setBranchFilter("")} className="hover:text-primary-900"><X className="w-3 h-3" /></button></span>
          <button onClick={() => setBranchFilter("")} className="text-xs text-gray-400 hover:text-rose-600 ml-1 inline-flex items-center gap-1"><ClearIcon className="w-3.5 h-3.5" /> Tozalash</button>
        </div>
      )}

      <DataTable<Employee>
        rows={employees}
        columns={columns}
        getId={(e) => e.id}
        storageKey="employees"
        loading={isLoading}
        activeId={selected?.id ?? null}
        onRowClick={(e) => setSelected(selected?.id === e.id ? null : e)}
        exportName="xodimlar"
        emptyState={<div className="text-center py-12 text-gray-400"><p className="text-sm">Xodimlar topilmadi</p></div>}
        toolbarLeft={
          <div className="flex items-center gap-2 flex-1 min-w-0 flex-wrap">
            {/* Kengaytirilgan filtr */}
            <FilterPopover activeCount={branchFilter ? 1 : 0} onReset={() => setBranchFilter("")}>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 flex items-center gap-1.5"><Building2 className="w-3.5 h-3.5 text-gray-400" /> Filial</label>
                <SearchableSelect value={branchFilter} onChange={setBranchFilter} emptyLabel="Barcha filiallar" placeholder="Barcha filiallar" options={branches.map((b) => ({ value: String(b.id), label: b.name }))} />
              </div>
            </FilterPopover>
            {/* Qidiruv */}
            <div className="relative w-full sm:w-64 shrink-0">
              <input data-search ref={searchInputRef} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ism yoki telefon…" className="w-full h-9 pl-3 pr-9 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500" />
              <Kbd className="absolute right-2 top-1/2 -translate-y-1/2">/</Kbd>
            </div>
            {/* Ajratuvchi */}
            <div className="w-px h-6 bg-gray-200 shrink-0 hidden md:block" />
            {/* Holat — segmented */}
            <SegmentedTabs value={statusFilter} onChange={setStatusFilter} options={[{ key: "ACTIVE", label: "Faol" }, { key: "", label: "Barchasi" }, { key: "ON_VACATION", label: "Ta'tilda" }, { key: "FIRED", label: "Bo'shatilgan" }]} />
          </div>
        }
      />

      {selected && (
        <div className="fixed inset-y-0 right-0 w-full sm:w-96 bg-white shadow-2xl border-l z-50 flex flex-col animate-slide-up">
          <div className="flex items-center justify-between px-5 py-4 border-b"><h3 className="font-semibold text-gray-900">Xodim ma'lumoti</h3><button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button></div>
          <div className="p-5 flex-1 overflow-y-auto">
            <p className="font-semibold text-gray-900 text-lg">{selected.full_name}</p>
            <p className="text-sm text-gray-500">{selected.position || selected.role}</p>
            <div className="space-y-2 text-sm mt-4">
              <div className="flex justify-between items-center"><span className="text-gray-500">Telefon</span><span className="text-gray-900 font-medium"><PhoneLink phone={selected.phone} /></span></div>
              {[["Lavozim", selected.role], ["Filial", selected.branch_name ?? "—"], ["Maosh turi", SALARY_TYPE_LABELS[selected.salary_type] ?? selected.salary_type], ["Asosiy maosh", Number(selected.base_salary) > 0 ? `${fmt(Number(selected.base_salary))} so'm` : "—"], ["Yollangan", selected.hire_date ?? "—"]].map(([k, v]) => (
                <div key={k} className="flex justify-between"><span className="text-gray-500">{k}</span><span className="text-gray-900 font-medium">{v}</span></div>
              ))}
            </div>
            <hr className="my-4" />
            <SalaryHistory employeeId={selected.id} />
          </div>
        </div>
      )}
    </div>
  );
}
