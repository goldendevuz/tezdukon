import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Eye, Pencil, Wallet, ArrowRightCircle, Bell, Archive, X,
  ChevronDown, GraduationCap, Tag, Users2, ClipboardPaste, SearchX, Bookmark,
  Filter, Building2, Baby, Phone, ArrowUpRight, CalendarCheck, RotateCcw,
} from "lucide-react";
import { api } from "@/api/axios";
import toast from "react-hot-toast";
import { extractApiError } from "@/api/errors";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { useBranchStore } from "@/store/branchStore";
import AddChildWizard from "./AddChildWizard";
import BulkEnroll from "./BulkEnroll";
import { DataTable, SplitButton, Menu, Kbd, Button, CopyText, PhoneInput, ClearIcon, type Column, type MenuItem } from "@/components/ui";
import { cn, useLocalPref } from "@/lib/cmd";
import { phoneDial, phoneDisplay } from "@/lib/phone";

interface Student {
  id: number; first_name: string; last_name: string; full_name: string; phone: string;
  gender: string; birth_date: string | null; branch: number | null; branch_name: string | null;
  group: number | null; group_name: string | null; status: string; status_display: string;
  discount_percent: number; enrollment_date: string; created_at: string;
  parent?: number | null; parent_name?: string | null; parent_phone?: string | null;
  debt_status?: "debtor" | "creditor" | "clean";
}

// Qarz holati ustuni uchun ranglar/nomlar (backend debt_status bilan mos)
const DEBT_CONFIG: Record<string, { label: string; cls: string; dot: string }> = {
  debtor:   { label: "Qarzdor",     cls: "bg-rose-100 text-rose-700",   dot: "#e11d48" },
  creditor: { label: "Haqdor",      cls: "bg-blue-100 text-blue-700",   dot: "#2563eb" },
  clean:    { label: "Qarzi yo'q",  cls: "bg-green-100 text-green-700", dot: "#16a34a" },
};

// Tug'ilgan sanadan yosh (to'liq yil)
function ageOf(bd?: string | null): number | null {
  if (!bd) return null;
  const d = new Date(bd);
  if (isNaN(d.getTime())) return null;
  const t = new Date();
  let a = t.getFullYear() - d.getFullYear();
  const m = t.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && t.getDate() < d.getDate())) a--;
  return a < 0 ? null : a;
}
interface PaymentHistory { id: number; amount: number; payment_month: number; payment_year: number; payment_date: string; method: string; method_display: string; status: string; status_display: string; receipt_number: string; comment: string; }
interface ScheduleInfo { weekday_display: string; start_time: string; end_time: string; room: string; teacher_name: string | null; }
interface GroupInfo { id: number; name: string; branch_name: string | null; room: string; teacher: { name: string; phone: string } | null; assistant: { name: string; phone: string } | null; schedules: ScheduleInfo[]; }
interface DebtInfo { expected: number; gross_expected: number; monthly_fee: number; monthly_net_fee: number; discount_percent: number; scholarship_amount: number; discount_savings: number; total_paid: number; debt: number; overpayment: number; months_calculated: number; group_info: GroupInfo | null; recent_payments: PaymentHistory[]; period_label?: string; planned_lessons?: number; period_lessons?: number; lesson_price?: number; enrollment_date?: string; is_adjusted?: boolean; adjustment?: { attended_lessons: number; held_lessons: number; lesson_price: number; original_expected: number; adjusted_expected: number; reason: string } | null; }
interface Branch { id: number; name: string }
interface Group { id: number; name: string; branch: number }

const STATUS_CONFIG: Record<string, { color: string; label: string; dot: string }> = {
  ACTIVE:    { color: "bg-green-100 text-green-700",   label: "Faol",        dot: "#16a34a" },
  TRIAL:     { color: "bg-blue-100 text-blue-700",     label: "Sinov",       dot: "#2563eb" },
  PAUSED:    { color: "bg-yellow-100 text-yellow-700", label: "To'xtatilgan", dot: "#ca8a04" },
  LEFT:      { color: "bg-gray-100 text-gray-600",     label: "Ketgan",      dot: "#6b7280" },
  GRADUATED: { color: "bg-purple-100 text-purple-700", label: "Tugatgan",    dot: "#9333ea" },
};
const GENDER_LABELS: Record<string, string> = { M: "Erkak", F: "Ayol" };
const MONTHS_UZ = ["", "Yan", "Fev", "Mar", "Apr", "May", "Iyn", "Iyl", "Avg", "Sen", "Okt", "Noy", "Dek"];
const fmt = (n: number) => new Intl.NumberFormat("uz-UZ").format(Math.round(n || 0));

function Row({ label, value, valueClass = "text-gray-900" }: { label: string; value: string; valueClass?: string }) {
  return <div className="flex justify-between items-center px-3 py-2"><span className="text-gray-500">{label}</span><span className={valueClass}>{value}</span></div>;
}

const emptyForm = { first_name: "", last_name: "", phone: "", gender: "M", birth_date: "", branch: "", group: "", status: "ACTIVE", discount_percent: "0", enrollment_date: new Date().toISOString().split("T")[0] };

interface SavedView { name: string; status: string; branch: string; group: string; debt: string; ageMin: string; ageMax: string; }

export default function StudentsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const { activeBranch } = useBranchStore();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ACTIVE");
  const [branchFilter, setBranchFilter] = useState(activeBranch);
  const [groupFilter, setGroupFilter] = useState("");
  const [debtFilter, setDebtFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [ageMin, setAgeMin] = useState("");
  const [ageMax, setAgeMax] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useLocalPref<number>("students:pageSize", 20);
  const [pageSizeInput, setPageSizeInput] = useState(String(pageSize));
  const [animFrom, setAnimFrom] = useState<number | undefined>(undefined);
  useEffect(() => { setPageSizeInput(String(pageSize)); }, [pageSize]);
  function commitPageSize() {
    const n = Math.max(10, Math.min(100, Math.round(Number(pageSizeInput)) || 20));
    setPageSize(n); setPageSizeInput(String(n)); setPage(1); setAnimFrom(undefined);
  }
  const [showFilters, setShowFilters] = useState(false);
  const [filterPos, setFilterPos] = useState<{ left: number; top: number } | null>(null);
  const filterBtnRef = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState<Student | null>(null);
  const [selection, setSelection] = useState<Set<number | string>>(new Set());
  const [showWizard, setShowWizard] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [views, setViews] = useLocalPref<SavedView[]>("students:views", []);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Global "+ Yaratish" → ?new=1
  useEffect(() => { if (sp.get("new")) { setShowWizard(true); sp.delete("new"); setSp(sp, { replace: true }); } }, [sp]);
  // Analitik paneldan drill-through: ?status=ACTIVE kabi
  useEffect(() => { const s = sp.get("status"); if (s !== null) { setStatusFilter(s); setPage(1); sp.delete("status"); setSp(sp, { replace: true }); } }, [sp]);

  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 400);
    return () => clearTimeout(debounceRef.current);
  }, [search]);
  useEffect(() => { setBranchFilter(activeBranch); setGroupFilter(""); setPage(1); }, [activeBranch]);
  // "/" bosilganda qidiruv maydoniga fokus (matn kiritilayotgan bo'lsa — o'tkazib yuboriladi)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // "Ko'proq ko'rish" — page = yuklangan partiyalar soni; bitta so'rovda hammasi keladi (accumulate)
  const params = new URLSearchParams({
    page: "1", page_size: String(pageSize * page),
    ...(debouncedSearch && { search: debouncedSearch }),
    ...(statusFilter && { status: statusFilter }),
    ...(branchFilter && { branch: branchFilter }),
    ...(groupFilter && { group: groupFilter }),
    ...(debtFilter && { has_debt: debtFilter }),
    ...(sourceFilter && { source: sourceFilter }),
    ...(ageMin && { age_min: ageMin }),
    ...(ageMax && { age_max: ageMax }),
  });

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["students", page, pageSize, debouncedSearch, statusFilter, branchFilter, groupFilter, debtFilter, sourceFilter, ageMin, ageMax],
    queryFn: () => api.get(`/students/?${params}`).then((r) => r.data),
    staleTime: 30_000,
  });
  // Filtr o'zgarganda animatsiya bazasini tozalash (yangi yuklash animatsiyasiz)
  useEffect(() => { setAnimFrom(undefined); }, [debouncedSearch, statusFilter, branchFilter, groupFilter, debtFilter, sourceFilter, ageMin, ageMax, pageSize]);
  const { data: stats } = useQuery<{ total: number; by_status: Record<string, number>; debtors: number }>({
    queryKey: ["students-stats", branchFilter, groupFilter],
    queryFn: () => api.get(`/students/stats/?${new URLSearchParams({ ...(branchFilter && { branch: branchFilter }), ...(groupFilter && { group: groupFilter }) })}`).then((r) => r.data),
    staleTime: 60_000,
  });
  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ["branches-list"], queryFn: () => api.get("/branches/?page_size=100").then((r) => r.data.results ?? r.data),
  });
  const { data: allGroups = [] } = useQuery<Group[]>({
    queryKey: ["groups-filter-list", branchFilter],
    queryFn: () => api.get(`/groups/?page_size=100${branchFilter ? `&branch=${branchFilter}` : ""}`).then((r) => r.data.results ?? r.data),
  });
  const { data: groups = [] } = useQuery<Group[]>({
    queryKey: ["groups-list", form.branch],
    queryFn: () => api.get(`/groups/?page_size=100${form.branch ? `&branch=${form.branch}` : ""}`).then((r) => r.data.results ?? r.data),
    enabled: showForm,
  });
  const { data: debtInfo, isLoading: debtLoading } = useQuery<DebtInfo>({
    queryKey: ["student-debt", selected?.id],
    queryFn: () => api.get(`/students/${selected!.id}/debt/`).then((r) => r.data),
    enabled: !!selected,
  });

  const saveMutation = useMutation({
    mutationFn: (payload: object) => (editing ? api.patch(`/students/${editing.id}/`, payload) : api.post("/students/", payload)),
    onSuccess: () => { toast.success(editing ? "Bola yangilandi" : "Bola qo'shildi"); qc.invalidateQueries({ queryKey: ["students"] }); closeForm(); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });
  // #inline-edit — jadvalda katakni ikki marta bosib bitta maydonni tahrirlash
  const patchField = useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: object }) => api.patch(`/students/${id}/`, patch),
    onSuccess: () => { toast.success("Yangilandi"); qc.invalidateQueries({ queryKey: ["students"] }); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  // ── "Kelgan darslar uchun hisoblash" (faqat joriy davr) ──
  const [attPreview, setAttPreview] = useState<any | null>(null);
  const refreshDebt = () => { qc.invalidateQueries({ queryKey: ["student-debt"] }); qc.invalidateQueries({ queryKey: ["students"] }); qc.invalidateQueries({ queryKey: ["students-stats"] }); };
  const previewAttended = useMutation({
    mutationFn: () => api.get(`/students/${selected!.id}/debt-attended-preview/`).then((r) => r.data),
    onSuccess: (d) => setAttPreview(d),
    onError: (e: any) => toast.error(extractApiError(e)),
  });
  const applyAttended = useMutation({
    mutationFn: () => api.post(`/students/${selected!.id}/debt-attended-apply/`),
    onSuccess: () => { toast.success("Qatnashilgan darslar bo'yicha qayta hisoblandi"); setAttPreview(null); refreshDebt(); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });
  const revertAdj = useMutation({
    mutationFn: () => api.post(`/students/${selected!.id}/debt-adjust-revert/`),
    onSuccess: () => { toast.success("Dastlabki hisob-kitob tiklandi"); refreshDebt(); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  // ── Bulk: optimistik (#01) — qatorlar darhol o'zgaradi, xato bo'lsa qaytadi ──
  const bulkPatch = useMutation({
    mutationFn: async ({ ids, patch }: { ids: number[]; patch: object }) => {
      await Promise.all(ids.map((id) => api.patch(`/students/${id}/`, patch)));
    },
    onMutate: async ({ ids, patch }: { ids: number[]; patch: object }) => {
      await qc.cancelQueries({ queryKey: ["students"] });
      const prev = qc.getQueriesData({ queryKey: ["students"] });
      qc.setQueriesData({ queryKey: ["students"] }, (old: any) => {
        if (!old?.results) return old;
        return { ...old, results: old.results.map((s: Student) => (ids.includes(s.id) ? { ...s, ...patch } : s)) };
      });
      return { prev };
    },
    onError: (e: any, _v, ctx: any) => {
      ctx?.prev?.forEach(([key, data]: [unknown, unknown]) => qc.setQueryData(key as any, data));
      toast.error(extractApiError(e) + " — o'zgarish qaytarildi");
    },
    onSettled: () => { qc.invalidateQueries({ queryKey: ["students"] }); qc.invalidateQueries({ queryKey: ["students-stats"] }); },
  });

  const students: Student[] = data?.results ?? [];
  const count = data?.count ?? 0;
  const hasMore = students.length < count;
  const selArr = Array.from(selection) as number[];
  function loadMore() { setAnimFrom(students.length); setPage((p) => p + 1); }

  function bulkStatus(status: string, label: string) {
    const rows = students.filter((s) => selection.has(s.id));
    const prev = rows.map((s) => ({ id: s.id, status: s.status }));
    bulkPatch.mutate({ ids: selArr, patch: { status } }, {
      onSuccess: () => {
        setSelection(new Set());
        toast.success(
          (t) => (
            <span className="flex items-center gap-3">
              {rows.length} ta bola → {label}
              <button
                onClick={() => { toast.dismiss(t.id); Promise.all(prev.map((p) => api.patch(`/students/${p.id}/`, { status: p.status }))).then(() => { qc.invalidateQueries({ queryKey: ["students"] }); qc.invalidateQueries({ queryKey: ["students-stats"] }); }); }}
                className="text-primary-600 font-semibold hover:underline"
              >Bekor qilish</button>
            </span>
          ), { duration: 6000 },
        );
      },
    });
  }
  function bulkAssignGroup(g: Group) {
    bulkPatch.mutate({ ids: selArr, patch: { group: g.id, branch: g.branch } }, {
      onSuccess: () => { setSelection(new Set()); toast.success(`${selArr.length} ta bola "${g.name}" guruhiga biriktirildi`); },
    });
  }
  function bulkSource(source: string, label: string) {
    bulkPatch.mutate({ ids: selArr, patch: { source } }, {
      onSuccess: () => { setSelection(new Set()); toast.success(`${selArr.length} ta bola "${label}" deb belgilandi`); },
    });
  }

  function openEdit(s: Student) {
    setEditing(s);
    setForm({ first_name: s.first_name, last_name: s.last_name, phone: s.phone ?? "", gender: s.gender ?? "M", birth_date: s.birth_date ?? "", branch: String(s.branch ?? ""), group: String(s.group ?? ""), status: s.status, discount_percent: String(s.discount_percent ?? 0), enrollment_date: s.enrollment_date ?? new Date().toISOString().split("T")[0] });
    setShowForm(true);
  }
  function closeForm() { setEditing(null); setShowForm(false); setForm(emptyForm); }
  function toggleFilters() {
    if (showFilters) { setShowFilters(false); return; }
    const r = filterBtnRef.current?.getBoundingClientRect();
    if (r) {
      const W = 304;
      const left = Math.min(r.left, window.innerWidth - W - 12);
      setFilterPos({ left: Math.max(12, left), top: r.bottom + 6 });
    }
    setShowFilters(true);
  }
  function resetFilters() { setBranchFilter(""); setGroupFilter(""); setDebtFilter(""); setSourceFilter(""); setAgeMin(""); setAgeMax(""); setPage(1); }
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    saveMutation.mutate({ first_name: form.first_name, last_name: form.last_name, phone: form.phone.trim(), gender: form.gender, birth_date: form.birth_date || null, branch: form.branch ? Number(form.branch) : null, group: form.group ? Number(form.group) : null, status: form.status, discount_percent: Number(form.discount_percent) || 0, enrollment_date: form.enrollment_date });
  }

  const activeFilterChips = [
    branchFilter && { key: "branch", label: `Filial: ${branches.find((b) => String(b.id) === branchFilter)?.name ?? branchFilter}`, clear: () => setBranchFilter("") },
    groupFilter && { key: "group", label: `Guruh: ${allGroups.find((g) => String(g.id) === groupFilter)?.name ?? groupFilter}`, clear: () => setGroupFilter("") },
    debtFilter && { key: "debt", label: debtFilter === "true" ? "Faqat qarzdorlar" : "Qarzi yo'qlar", clear: () => setDebtFilter("") },
    sourceFilter && { key: "source", label: sourceFilter === "IMPORT" ? "Import qilingan" : "Qo'lda qo'shilgan", clear: () => setSourceFilter("") },
    (ageMin || ageMax) && { key: "age", label: `Yosh: ${ageMin || "0"}–${ageMax || "∞"}`, clear: () => { setAgeMin(""); setAgeMax(""); } },
  ].filter(Boolean) as { key: string; label: string; clear: () => void }[];

  // ── Ustunlar ──
  const columns: Column<Student>[] = [
    {
      key: "name", header: "Bola", alwaysVisible: true, sortValue: (s) => s.full_name.toLowerCase(),
      exportValue: (s) => s.full_name,
      cell: (s) => (
        <div>
          <Link to={`/students/${s.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-gray-900 hover:text-primary-700 hover:underline">{s.full_name}</Link>
          <p className="text-xs text-gray-400 flex items-center gap-1.5">
            <CopyText value={String(s.id)} className="text-gray-400 hover:text-gray-600 font-mono">#{s.id}</CopyText>
            <span className="text-gray-300">·</span>
            <span>{s.gender ? GENDER_LABELS[s.gender] : ""}{s.birth_date ? ` · ${s.birth_date.slice(0, 4)}` : ""}</span>
          </p>
        </div>
      ),
    },
    { key: "parent_phone", header: "Ota-ona", exportValue: (s) => `${s.parent_phone ? phoneDisplay(s.parent_phone) : ""}${s.parent_name ? ` (${s.parent_name})` : ""}`, filterValue: (s) => s.parent_phone ?? "", cell: (s) => (s.parent_phone || s.parent_name) ? (
      <span className="group/par relative inline-flex items-center gap-1.5 min-w-0 whitespace-nowrap">
        {s.parent_phone ? <CopyText value={phoneDial(s.parent_phone)} className="text-gray-600 shrink-0 whitespace-nowrap">{phoneDisplay(s.parent_phone)}</CopyText> : <span className="text-gray-400 shrink-0">raqamsiz</span>}
        {s.parent_phone && <a href={`tel:${phoneDial(s.parent_phone)}`} onClick={(e) => e.stopPropagation()} title="Qo'ng'iroq qilish" className="text-gray-300 hover:text-primary-600 shrink-0"><Phone className="w-3.5 h-3.5" /></a>}
        {s.parent && (
          <Link to={`/parents/${s.parent}`} onClick={(e) => e.stopPropagation()} title="Ota-ona profilini ochish"
            className="text-gray-300 hover:text-primary-600 group-hover/par:text-primary-500 shrink-0 transition-colors"><ArrowUpRight className="w-3.5 h-3.5" /></Link>
        )}
        {s.parent_name && (
          <span className="pointer-events-none absolute left-0 bottom-full mb-1 z-30 hidden group-hover/par:block whitespace-nowrap rounded-lg bg-white border border-gray-200 text-gray-800 text-xs px-2 py-1 shadow-lg">
            {s.parent_name}
          </span>
        )}
      </span>
    ) : <span className="text-gray-400">—</span> },
    { key: "phone", header: "Telefon", defaultHidden: true, exportValue: (s) => phoneDisplay(s.phone), cell: (s) => s.phone ? (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <CopyText value={phoneDial(s.phone)} className="text-gray-600 whitespace-nowrap">{phoneDisplay(s.phone)}</CopyText>
        <a href={`tel:${phoneDial(s.phone)}`} onClick={(e) => e.stopPropagation()} title="Qo'ng'iroq qilish" className="text-gray-300 hover:text-primary-600 shrink-0"><Phone className="w-3.5 h-3.5" /></a>
      </span>
    ) : <span className="text-gray-400">—</span> },
    { key: "group", header: "Guruh", sortValue: (s) => s.group_name ?? "", exportValue: (s) => s.group_name ?? "",
      filterType: "select", filterValue: (s) => String(s.group ?? ""), filterOptions: allGroups.map((g) => ({ value: String(g.id), label: g.name })),
      cell: (s) => s.group ? <Link to={`/groups/${s.group}`} onClick={(e) => e.stopPropagation()} className="text-gray-700 hover:text-primary-600 hover:underline">{s.group_name}</Link> : <span className="text-gray-400">—</span> },
    {
      key: "debt_status", header: "Qarz holati", align: "center",
      filterType: "select", filterValue: (s) => s.debt_status ?? "clean", sortValue: (s) => s.debt_status ?? "clean",
      filterOptions: [
        { value: "debtor", label: "Qarzdor", dot: DEBT_CONFIG.debtor.dot },
        { value: "creditor", label: "Haqdor", dot: DEBT_CONFIG.creditor.dot },
        { value: "clean", label: "Qarzi/haqqi yo'q", dot: DEBT_CONFIG.clean.dot },
      ],
      exportValue: (s) => DEBT_CONFIG[s.debt_status ?? "clean"].label,
      cell: (s) => { const c = DEBT_CONFIG[s.debt_status ?? "clean"]; return <span className={`px-2 py-1 rounded-full text-xs font-medium ${c.cls}`}>{c.label}</span>; },
    },
    { key: "age", header: "Yosh", align: "center", defaultHidden: true, filterType: "number",
      filterValue: (s) => { const a = ageOf(s.birth_date); return a == null ? "" : a; },
      sortValue: (s) => ageOf(s.birth_date) ?? -1, exportValue: (s) => { const a = ageOf(s.birth_date); return a == null ? "" : a; },
      cell: (s) => { const a = ageOf(s.birth_date); return <span className="text-gray-600">{a == null ? "—" : `${a} yosh`}</span>; } },
    { key: "branch", header: "Filial", defaultHidden: true, sortValue: (s) => s.branch_name ?? "", exportValue: (s) => s.branch_name ?? "",
      filterType: "select", filterValue: (s) => String(s.branch ?? ""), filterOptions: branches.map((b) => ({ value: String(b.id), label: b.name })),
      cell: (s) => <span className="text-gray-500 text-xs">{s.branch_name ?? "—"}</span> },
    { key: "discount", header: "Chegirma", align: "center", filterType: "number", filterValue: (s) => Number(s.discount_percent), sortValue: (s) => Number(s.discount_percent), exportValue: (s) => s.discount_percent, editable: { type: "number", initial: (s) => String(s.discount_percent), save: (s, v) => Number(v) !== Number(s.discount_percent) && patchField.mutate({ id: s.id, patch: { discount_percent: Number(v) || 0 } }) }, cell: (s) => <span className="text-gray-600">{Number(s.discount_percent) > 0 ? `${s.discount_percent}%` : "—"}</span> },
    { key: "enroll", header: "Qabul sanasi", defaultHidden: true, filterType: "date", sortValue: (s) => s.enrollment_date, exportValue: (s) => s.enrollment_date, cell: (s) => <span className="text-gray-500 text-xs">{s.enrollment_date ?? "—"}</span> },
    {
      key: "status", header: "Holat", align: "center", sortValue: (s) => s.status,
      filterType: "select", filterValue: (s) => s.status, filterDisabled: !!statusFilter,
      filterOptions: Object.entries(STATUS_CONFIG).map(([value, v]) => ({ value, label: v.label, dot: v.dot })),
      exportValue: (s) => STATUS_CONFIG[s.status]?.label ?? s.status,
      cell: (s) => { const c = STATUS_CONFIG[s.status] ?? { color: "bg-gray-100 text-gray-500", label: s.status }; return <span className={`px-2 py-1 rounded-full text-xs font-medium ${c.color}`}>{c.label}</span>; },
    },
  ];

  const rowMenu = (s: Student): MenuItem[] => [
    { id: "open", label: "Profilni ochish", icon: <Eye className="w-4 h-4" />, shortcut: "↵", onSelect: () => navigate(`/students/${s.id}`) },
    { id: "edit", label: "Tahrirlash", icon: <Pencil className="w-4 h-4" />, shortcut: "E", onSelect: () => openEdit(s) },
    { id: "fin", label: "Moliyaviy holat", icon: <Wallet className="w-4 h-4" />, onSelect: () => setSelected(s) },
    ...(s.group ? [{ id: "grp", label: "Guruhga o'tish", icon: <ArrowRightCircle className="w-4 h-4" />, onSelect: () => navigate(`/groups/${s.group}`) }] : []),
    { id: "msg", label: "Xabar yuborish", icon: <Bell className="w-4 h-4" />, onSelect: () => navigate("/notifications") },
    { separator: true },
    { id: "arch", label: "Arxivlash (to'xtatish)", icon: <Archive className="w-4 h-4" />, danger: true, onSelect: () => { setSelection(new Set([s.id])); bulkStatus("PAUSED", "To'xtatilgan"); } },
  ];

  const statusTabs = [
    { key: "", label: "Barchasi", count: stats?.total },
    { key: "ACTIVE", label: "Faol", count: stats?.by_status?.ACTIVE },
    { key: "TRIAL", label: "Sinov", count: stats?.by_status?.TRIAL },
    { key: "PAUSED", label: "To'xtatilgan", count: stats?.by_status?.PAUSED },
    { key: "LEFT", label: "Ketgan", count: stats?.by_status?.LEFT },
    { key: "GRADUATED", label: "Bitirgan", count: stats?.by_status?.GRADUATED },
  ];

  const savedViewMenu: MenuItem[] = [
    { header: "Saqlangan filtrlar" },
    ...(views.length === 0 ? [{ id: "none", label: "Hali saqlanmagan", disabled: true, onSelect: () => {} }] : views.map((v, i) => ({
      id: `v${i}`, label: v.name, icon: <Bookmark className="w-4 h-4" />,
      onSelect: () => { setStatusFilter(v.status); setBranchFilter(v.branch); setGroupFilter(v.group); setDebtFilter(v.debt); setAgeMin(v.ageMin); setAgeMax(v.ageMax); setPage(1); },
    }))),
    { separator: true },
    { id: "save", label: "Joriy filtrlarni saqlash…", icon: <Tag className="w-4 h-4" />, onSelect: () => {
      const name = window.prompt("Ko'rinish nomi:");
      if (name) setViews((vs) => [...vs, { name, status: statusFilter, branch: branchFilter, group: groupFilter, debt: debtFilter, ageMin, ageMax }]);
    } },
  ];

  return (
    <div className="p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Bolalar</h1>
          <p className="text-gray-500 text-sm mt-0.5">
            Jami {stats?.total ?? data?.count ?? 0} ta{stats?.debtors ? <> · <button onClick={() => { setDebtFilter(debtFilter === "true" ? "" : "true"); setPage(1); }} title="Faqat qarzdorlarni ko'rsatish" className={cn("font-medium hover:underline", debtFilter === "true" ? "text-rose-700" : "text-rose-600")}>{stats.debtors} qarzdor</button></> : null}
          </p>
        </div>
        <SplitButton
          label="Bola qo'shish"
          onClick={() => setShowWizard(true)}
          items={[
            { id: "wiz", label: "To'liq sehrgar (4 qadam)", icon: <GraduationCap className="w-4 h-4" />, onSelect: () => setShowWizard(true) },
            { id: "bulk", label: "Ro'yxatdan ommaviy qabul (paste)", icon: <ClipboardPaste className="w-4 h-4" />, onSelect: () => setShowBulk(true) },
          ]}
        />
      </div>

      {/* Aktiv filtr chiplari — alohida qator (toolbarni buzmaydi) */}
      {activeFilterChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          <span className="text-xs text-gray-400">Filtrlar:</span>
          {activeFilterChips.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-primary-50 border border-primary-100 text-primary-700 text-xs">
              {c.label}<button onClick={c.clear} className="hover:text-primary-900"><X className="w-3 h-3" /></button>
            </span>
          ))}
          <button onClick={resetFilters} className="text-xs text-gray-400 hover:text-rose-600 ml-1 inline-flex items-center gap-1"><ClearIcon className="w-3.5 h-3.5" /> Tozalash</button>
        </div>
      )}

      <DataTable<Student>
        rows={students}
        columns={columns}
        getId={(s) => s.id}
        storageKey="students"
        loading={isLoading}
        pageSize={0}
        animatedTailFrom={animFrom}
        activeId={selected?.id ?? null}
        onRowClick={(s) => setSelected(selected?.id === s.id ? null : s)}
        onEditRow={openEdit}
        rowMenu={rowMenu}
        selection={selection}
        onSelectionChange={setSelection}
        exportName="bolalar"
        emptyState={
          search || activeFilterChips.length > 0 ? (
            <div className="text-center py-12 text-gray-400">
              <SearchX className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm text-gray-500">{search ? <>"{search}" bo'yicha </> : ""}{activeFilterChips.length > 0 ? `${activeFilterChips.length} ta filtr bilan ` : ""}bola topilmadi</p>
              <button onClick={() => { setSearch(""); setBranchFilter(""); setGroupFilter(""); setDebtFilter(""); setAgeMin(""); setAgeMax(""); setPage(1); }} className="mt-2 text-sm text-primary-600 hover:underline inline-flex items-center gap-1"><ClearIcon className="w-3.5 h-3.5" /> Qidiruv va filtrlarni tozalash</button>
            </div>
          ) : (
            <div className="text-center py-12 text-gray-400">
              <GraduationCap className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm text-gray-500">Bu ro'yxatda hali bola yo'q</p>
              <button onClick={() => setShowWizard(true)} className="mt-2 text-sm text-primary-600 hover:underline">Birinchi bolani qo'shish</button>
            </div>
          )
        }
        toolbarRight={<Menu align="right" items={savedViewMenu} trigger={({ toggle, open }) => (
          <button data-tour="students-views" title="Filtr birikmalarini saqlab, keyin bir bosishda qayta qo'llash" onClick={toggle} className={cn("h-9 px-3 rounded-lg border text-sm inline-flex items-center gap-1.5", open || views.length ? "border-primary-300 text-primary-700 bg-primary-50" : "border-gray-200 text-gray-600 hover:bg-gray-50")}><Bookmark className="w-4 h-4" /> Saqlangan{views.length > 0 && <span className="tabular-nums text-xs">· {views.length}</span>}</button>
        )} />}
        toolbarLeft={
          <div className="flex items-center gap-2 flex-1 min-w-0 flex-wrap">
            {/* Kengaytirilgan filtr — qidiruvning chap tomonida */}
            <button ref={filterBtnRef} data-tour="students-filter" onClick={toggleFilters}
              className={cn("h-9 px-3 rounded-lg border text-sm inline-flex items-center gap-1.5 shrink-0",
                activeFilterChips.length || showFilters ? "border-primary-300 text-primary-700 bg-primary-50" : "border-gray-200 text-gray-600 hover:bg-gray-50")}>
              <Filter className="w-4 h-4" /> Filtr {activeFilterChips.length > 0 && <span className="tabular-nums px-1 rounded-full bg-primary-100 text-primary-700 text-[11px]">{activeFilterChips.length}</span>}
            </button>
            {/* Qidiruv */}
            <div data-tour="students-search" className="relative w-full sm:w-64 shrink-0">
              <input data-search ref={searchInputRef} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ism, telefon yoki ota-ona…"
                className="w-full h-9 pl-3 pr-9 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500" />
              <Kbd className="absolute right-2 top-1/2 -translate-y-1/2">/</Kbd>
            </div>
            {/* Ajratuvchi */}
            <div className="w-px h-6 bg-gray-200 shrink-0 hidden md:block" />
            {/* Holat — segmented guruh */}
            <div data-tour="students-status" className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-gray-100 shrink-0">
              {statusTabs.map(({ key, label, count }) => (
                <button key={key} onClick={() => { setStatusFilter(key); setPage(1); }}
                  className={cn("px-2.5 h-7 rounded-md text-[13px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap",
                    statusFilter === key ? "bg-white text-primary-700 shadow-sm" : "text-gray-500 hover:text-gray-800")}>
                  {label}
                  {count !== undefined && <span className={cn("text-[10px] px-1 rounded-full tabular-nums", statusFilter === key ? "bg-primary-100 text-primary-700" : "bg-gray-200/70 text-gray-500")}>{count}</span>}
                </button>
              ))}
            </div>
          </div>
        }
        bulkBar={(ids, clear) => (
          <>
            <Menu align="left" items={[
              { header: "Holatni o'zgartirish" },
              { id: "s-active", label: "Faol", onSelect: () => bulkStatus("ACTIVE", "Faol") },
              { id: "s-pause", label: "To'xtatilgan", onSelect: () => bulkStatus("PAUSED", "To'xtatilgan") },
              { id: "s-left", label: "Ketgan", onSelect: () => bulkStatus("LEFT", "Ketgan") },
              { id: "s-grad", label: "Bitirgan", onSelect: () => bulkStatus("GRADUATED", "Bitirgan") },
            ]} trigger={({ toggle }) => <Button size="sm" variant="secondary" onClick={toggle} icon={<Tag className="w-3.5 h-3.5" />}>Holat</Button>} />
            <Menu align="left" items={[
              { header: "Guruhga biriktirish" },
              ...allGroups.slice(0, 12).map((g) => ({ id: `g${g.id}`, label: g.name, icon: <Users2 className="w-4 h-4" />, onSelect: () => bulkAssignGroup(g) })),
            ]} trigger={({ toggle }) => <Button size="sm" variant="secondary" onClick={toggle} icon={<Users2 className="w-3.5 h-3.5" />}>Guruhga</Button>} />
            <Menu align="left" items={[
              { header: "Qo'shilish usulini belgilash" },
              { id: "src-import", label: "Import qilingan", icon: <ClipboardPaste className="w-4 h-4" />, onSelect: () => bulkSource("IMPORT", "Import qilingan") },
              { id: "src-manual", label: "Qo'lda", icon: <Pencil className="w-4 h-4" />, onSelect: () => bulkSource("MANUAL", "Qo'lda") },
            ]} trigger={({ toggle }) => <Button size="sm" variant="secondary" onClick={toggle} icon={<ClipboardPaste className="w-3.5 h-3.5" />}>Manba</Button>} />
            <Button size="sm" variant="secondary" icon={<Archive className="w-3.5 h-3.5" />} onClick={() => bulkStatus("PAUSED", "To'xtatilgan")}>Arxivlash</Button>
            <span className="text-xs text-gray-400 ml-1">{ids.length} ta · <button onClick={clear} className="hover:underline">tozalash</button></span>
          </>
        )}
      />

      {/* Ko'proq ko'rish (accumulate) */}
      {count > 0 && (
        <div className="flex flex-col items-center gap-2.5 mt-5">
          {hasMore ? (
            <button onClick={loadMore} disabled={isFetching}
              className="h-10 px-6 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:border-primary-300 hover:text-primary-700 hover:bg-primary-50/40 transition-colors inline-flex items-center gap-2 disabled:opacity-60 shadow-sm">
              {isFetching ? (
                <><span className="w-4 h-4 border-2 border-primary-300 border-t-primary-600 rounded-full animate-spin" /> Yuklanmoqda…</>
              ) : (
                <><ChevronDown className="w-4 h-4" /> Ko'proq ko'rish <span className="text-gray-400">· yana {Math.min(pageSize, count - students.length)} ta</span></>
              )}
            </button>
          ) : null}
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <span className="tabular-nums"><span className="text-gray-600 font-medium">{students.length}</span> / {count} ta ko'rsatilmoqda</span>
            <span className="text-gray-300">·</span>
            <label className="flex items-center gap-1.5">Har partiyada:
              <input type="number" min={10} max={100} value={pageSizeInput}
                onChange={(e) => setPageSizeInput(e.target.value)}
                onBlur={commitPageSize}
                onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                title="10 dan 100 gacha istalgan son"
                className="h-7 w-14 px-2 rounded-lg border border-gray-200 bg-white text-gray-600 text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-400" />
            </label>
          </div>
        </div>
      )}

      {/* Kengaytirilgan filtr — tugma ostiga biriktirilgan panel */}
      {showFilters && filterPos && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShowFilters(false)} />
          <div style={{ position: "fixed", left: filterPos.left, top: filterPos.top, width: 304 }}
            className="z-50 bg-white border border-gray-200 rounded-xl shadow-2xl overflow-hidden">
            {/* Sarlavha */}
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100 bg-gray-50/70">
              <p className="font-semibold text-sm text-gray-900 inline-flex items-center gap-1.5"><Filter className="w-4 h-4 text-primary-600" /> Filtrlar{activeFilterChips.length > 0 && <span className="text-[11px] font-medium px-1.5 rounded-full bg-primary-100 text-primary-700 tabular-nums">{activeFilterChips.length}</span>}</p>
              <button onClick={() => setShowFilters(false)} className="text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 space-y-3.5">
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 flex items-center gap-1.5"><Building2 className="w-3.5 h-3.5 text-gray-400" /> Filial</label>
                <SearchableSelect value={branchFilter} onChange={(v) => { setBranchFilter(v); setGroupFilter(""); setPage(1); }} emptyLabel="Barcha filiallar" placeholder="Barcha filiallar" options={branches.map((b) => ({ value: String(b.id), label: b.name }))} />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 flex items-center gap-1.5"><Users2 className="w-3.5 h-3.5 text-gray-400" /> Guruh</label>
                <SearchableSelect value={groupFilter} onChange={(v) => { setGroupFilter(v); setPage(1); }} emptyLabel="Barcha guruhlar" placeholder="Barcha guruhlar" options={allGroups.map((g) => ({ value: String(g.id), label: g.name }))} />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1.5 flex items-center gap-1.5"><Wallet className="w-3.5 h-3.5 text-gray-400" /> Qarzdorlik</label>
                <div className="grid grid-cols-3 gap-1">
                  {[{ v: "", l: "Barchasi" }, { v: "true", l: "Qarzdor" }, { v: "false", l: "Qarzsiz" }].map((o) => (
                    <button key={o.v} onClick={() => { setDebtFilter(o.v); setPage(1); }}
                      className={cn("h-8 rounded-lg text-xs font-medium border transition-colors", debtFilter === o.v ? "border-primary-500 bg-primary-50 text-primary-700" : "border-gray-200 text-gray-600 hover:bg-gray-50")}>{o.l}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1.5 flex items-center gap-1.5"><ClipboardPaste className="w-3.5 h-3.5 text-gray-400" /> Qo'shilish usuli</label>
                <div className="grid grid-cols-3 gap-1">
                  {[{ v: "", l: "Hammasi" }, { v: "IMPORT", l: "Import" }, { v: "MANUAL", l: "Qo'lda" }].map((o) => (
                    <button key={o.v} onClick={() => { setSourceFilter(o.v); setPage(1); }}
                      className={cn("h-8 rounded-lg text-xs font-medium border transition-colors", sourceFilter === o.v ? "border-primary-500 bg-primary-50 text-primary-700" : "border-gray-200 text-gray-600 hover:bg-gray-50")}>{o.l}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1.5 flex items-center gap-1.5"><Baby className="w-3.5 h-3.5 text-gray-400" /> Yosh oralig'i</label>
                <div className="flex items-center gap-2">
                  <input type="number" min="0" max="18" placeholder="dan" value={ageMin} onChange={(e) => { setAgeMin(e.target.value); setPage(1); }} className="border border-gray-200 rounded-lg px-2.5 h-9 text-sm w-full focus:outline-none focus:ring-2 focus:ring-primary-500/20" />
                  <span className="text-gray-300">–</span>
                  <input type="number" min="0" max="18" placeholder="gacha" value={ageMax} onChange={(e) => { setAgeMax(e.target.value); setPage(1); }} className="border border-gray-200 rounded-lg px-2.5 h-9 text-sm w-full focus:outline-none focus:ring-2 focus:ring-primary-500/20" />
                </div>
              </div>
            </div>
            {/* Amallar */}
            <div className="flex items-center gap-2 px-4 py-2.5 border-t border-gray-100 bg-gray-50/70">
              <button onClick={resetFilters} disabled={activeFilterChips.length === 0}
                className="flex-1 h-8 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 border border-gray-200 text-gray-600 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 disabled:opacity-40 disabled:hover:text-gray-600 disabled:hover:bg-transparent disabled:hover:border-gray-200">
                <ClearIcon className="w-3.5 h-3.5" /> Tozalash
              </button>
              <button onClick={() => setShowFilters(false)} className="flex-1 h-8 rounded-lg text-xs font-medium bg-primary-600 text-white hover:bg-primary-700">Tayyor</button>
            </div>
          </div>
        </>,
        document.body,
      )}

      {/* ── Inspector (moliyaviy holat) ── */}
      {selected && (
        <div className="fixed inset-y-0 right-0 w-full sm:w-96 bg-white shadow-2xl border-l z-50 flex flex-col animate-slide-up">
          <div className="flex items-center justify-between px-5 py-4 border-b">
            <h3 className="font-semibold text-gray-900">Bola ma'lumoti</h3>
            <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button>
          </div>
          <div className="p-5 flex-1 overflow-y-auto">
            <div className="mb-5">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-12 h-12 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-bold text-lg">{selected.first_name[0]}{selected.last_name[0]}</div>
                <div>
                  <p className="font-semibold text-gray-900">{selected.full_name}</p>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_CONFIG[selected.status]?.color}`}>{STATUS_CONFIG[selected.status]?.label}</span>
                </div>
              </div>
              <div className="space-y-2 text-sm">
                {[
                  { label: "Telefon", value: selected.phone ? phoneDisplay(selected.phone) : "—" },
                  { label: "Jins", value: GENDER_LABELS[selected.gender] ?? "—" },
                  { label: "Tug'ilgan sana", value: selected.birth_date ?? "—" },
                  { label: "Guruh", value: selected.group_name ?? "—" },
                  { label: "Filial", value: selected.branch_name ?? "—" },
                  { label: "Chegirma", value: Number(selected.discount_percent) > 0 ? `${selected.discount_percent}%` : "Yo'q" },
                  { label: "Qabul sanasi", value: selected.enrollment_date ?? "—" },
                ].map(({ label, value }) => (
                  <div key={label} className="flex justify-between"><span className="text-gray-500">{label}</span><span className="text-gray-900 font-medium text-right max-w-[160px]">{value}</span></div>
                ))}
              </div>
            </div>
            {debtInfo?.group_info && (
              <><hr className="my-4" /><div>
                <p className="font-medium text-gray-900 mb-3">Guruh va tarbiyachi</p>
                <div className="bg-primary-50/60 border border-primary-100 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-sm"><span className="text-gray-500">Guruh</span><span className="font-medium text-gray-900">{debtInfo.group_info.name}</span></div>
                  <div className="flex items-center justify-between text-sm"><span className="text-gray-500">Filial</span><span className="font-medium text-gray-900">{debtInfo.group_info.branch_name ?? "—"}</span></div>
                  {debtInfo.group_info.teacher && (
                    <div className="bg-white rounded-lg p-2.5 border border-primary-100"><p className="text-xs text-gray-400 mb-0.5">Tarbiyachi</p><p className="text-sm font-semibold text-gray-900">{debtInfo.group_info.teacher.name}</p>{debtInfo.group_info.teacher.phone && <a href={`tel:${debtInfo.group_info.teacher.phone}`} className="text-xs text-primary-600">{debtInfo.group_info.teacher.phone}</a>}</div>
                  )}
                  {debtInfo.group_info.schedules.length > 0 && (
                    <div><p className="text-xs text-gray-400 mb-1.5">Dars kunlari</p><div className="space-y-1">
                      {debtInfo.group_info.schedules.map((s, i) => (
                        <div key={i} className="flex items-center justify-between text-xs bg-white rounded-lg px-2.5 py-1.5 border border-primary-50"><span className="font-medium text-gray-700">{s.weekday_display}</span><span className="text-gray-500">{s.start_time}–{s.end_time}</span><span className="text-primary-600 truncate max-w-[110px]">{s.teacher_name ?? "—"}</span></div>
                      ))}
                    </div></div>
                  )}
                </div>
              </div></>
            )}
            <hr className="my-4" />
            <div>
              <p className="font-medium text-gray-900 mb-3">Moliyaviy holat</p>
              {debtLoading && <div className="space-y-2 animate-pulse">{[...Array(5)].map((_, i) => <div key={i} className="h-8 bg-gray-100 rounded" />)}</div>}
              {debtInfo && (
                <div className="space-y-4">
                  {debtInfo.debt > 0 ? (
                    <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-center"><p className="text-xs text-red-600 mb-0.5">Qarzdorlik</p><p className="text-2xl font-bold text-red-600">{fmt(debtInfo.debt)} so'm</p></div>
                  ) : debtInfo.overpayment > 0 ? (
                    <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-center"><p className="text-xs text-blue-600 mb-0.5">Haqdorlik (ortiqcha to'lov)</p><p className="text-2xl font-bold text-blue-600">{fmt(debtInfo.overpayment)} so'm</p></div>
                  ) : (
                    <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-center"><p className="text-sm font-semibold text-green-700">Qarzdorlik yo'q</p></div>
                  )}
                  <div className="border border-gray-200 rounded-xl divide-y divide-gray-100 text-sm">
                    {debtInfo.period_label && <Row label="Hisob-kitob davri" value={debtInfo.period_label} valueClass="font-medium text-primary-700" />}
                    {debtInfo.enrollment_date && <Row label="Guruhga qo'shilgan" value={debtInfo.enrollment_date} />}
                    <Row label="Oylik narx (asl)" value={`${fmt(debtInfo.monthly_fee)} so'm`} />
                    {Number(debtInfo.discount_percent) > 0 && <Row label="Chegirma" value={`−${debtInfo.discount_percent}%`} valueClass="text-amber-600" />}
                    {Number(debtInfo.scholarship_amount) > 0 && <Row label="Stipendiya (oyiga)" value={`−${fmt(debtInfo.scholarship_amount)} so'm`} valueClass="text-amber-600" />}
                    <Row label="Oylik (chegirma bilan)" value={`${fmt(debtInfo.monthly_net_fee)} so'm`} valueClass="font-medium" />
                    {!!debtInfo.planned_lessons && <Row label="Rejalashtirilgan darslar" value={`${debtInfo.period_lessons ?? debtInfo.planned_lessons}${debtInfo.period_lessons && debtInfo.period_lessons !== debtInfo.planned_lessons ? ` / ${debtInfo.planned_lessons}` : ""} ta`} />}
                    {!!debtInfo.lesson_price && <Row label="Bir dars narxi" value={`${fmt(debtInfo.lesson_price)} so'm`} />}
                    <Row label="To'lashi kerak (joriy oy)" value={`${fmt(debtInfo.expected)} so'm`} valueClass="font-bold text-gray-900" />
                    <Row label="Bu oy to'langan" value={`${fmt(debtInfo.total_paid)} so'm`} valueClass="font-semibold text-green-700" />
                  </div>

                  {/* Kelgan darslar uchun hisoblash / tiklash */}
                  <div className="space-y-2">
                    {debtInfo.is_adjusted && (
                      <div className="flex items-start justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                        <span className="text-[11px] text-amber-800 leading-snug">
                          Qatnashilgan darslar bo'yicha qayta hisoblangan
                          {debtInfo.adjustment ? ` (${debtInfo.adjustment.attended_lessons}/${debtInfo.adjustment.held_lessons} dars)` : ""}
                        </span>
                        <button onClick={() => revertAdj.mutate()} disabled={revertAdj.isPending}
                          className="text-[11px] font-medium text-amber-700 hover:underline shrink-0 inline-flex items-center gap-1">
                          <RotateCcw className="w-3 h-3" /> Tiklash
                        </button>
                      </div>
                    )}
                    <button onClick={() => previewAttended.mutate()} disabled={previewAttended.isPending}
                      className="w-full h-10 rounded-xl border border-primary-200 bg-primary-50 text-primary-700 text-sm font-medium hover:bg-primary-100 inline-flex items-center justify-center gap-2 disabled:opacity-50">
                      <CalendarCheck className="w-4 h-4" />
                      {previewAttended.isPending ? "Hisoblanmoqda…" : "Kelgan darslar uchun hisoblash"}
                    </button>
                  </div>
                  <div>
                    <p className="font-medium text-gray-900 mb-2 text-sm">To'lov tarixi</p>
                    {debtInfo.recent_payments?.length > 0 ? (
                      <div className="space-y-1.5">{debtInfo.recent_payments.map((p) => (
                        <div key={p.id} className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2"><div className="min-w-0"><p className="text-sm font-medium text-gray-900">{fmt(p.amount)} so'm</p><p className="text-xs text-gray-400">{p.payment_date}{p.payment_month ? ` · ${MONTHS_UZ[p.payment_month]} ${p.payment_year}` : ""}{p.method_display ? ` · ${p.method_display}` : ""}</p></div><span className={`text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0 ${p.status === "CONFIRMED" ? "bg-green-100 text-green-700" : p.status === "REFUNDED" ? "bg-red-100 text-red-700" : p.status === "PENDING" ? "bg-yellow-100 text-yellow-700" : "bg-gray-100 text-gray-600"}`}>{p.status_display}</span></div>
                      ))}</div>
                    ) : <p className="text-sm text-gray-400 text-center py-3 bg-gray-50 rounded-lg">Hali to'lov qilinmagan</p>}
                  </div>
                </div>
              )}
            </div>
            <div className="flex gap-2 mt-5">
              <Button variant="secondary" className="flex-1" icon={<Pencil className="w-4 h-4" />} onClick={() => openEdit(selected)}>Tahrirlash</Button>
              <Button variant="secondary" className="flex-1" icon={<Eye className="w-4 h-4" />} onClick={() => navigate(`/students/${selected.id}`)}>Profil</Button>
            </div>
          </div>
        </div>
      )}

      {/* "Kelgan darslar uchun hisoblash" — oldindan ko'rish */}
      {attPreview && selected && createPortal(
        <div className="fixed inset-0 bg-black/40 z-[90] flex items-center justify-center p-4" onClick={() => setAttPreview(null)}>
          <div className="bg-white rounded-2xl w-full max-w-md shadow-xl p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-1">
              <h3 className="font-semibold text-gray-900 inline-flex items-center gap-2"><CalendarCheck className="w-4 h-4 text-primary-600" /> Kelgan darslar uchun hisoblash</h3>
              <button onClick={() => setAttPreview(null)} className="text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-gray-400 mb-3">{selected.full_name} · {attPreview.period_label}</p>

            <div className="border border-gray-200 rounded-xl divide-y divide-gray-100 text-sm mb-3">
              <Row label="O'tkazilgan darslar" value={`${attPreview.held_lessons} ta`} />
              <Row label="Qatnashgan" value={`${attPreview.attended_lessons} ta`} valueClass="font-semibold text-green-700" />
              <Row label="Kelmagan" value={`${attPreview.missed_lessons} ta`} valueClass="text-rose-600" />
              {attPreview.not_held_lessons > 0 && <Row label="Bekor/ko'chirilgan" value={`${attPreview.not_held_lessons} ta (hisobga olinmaydi)`} valueClass="text-gray-400" />}
              <Row label="Bir dars narxi" value={`${fmt(attPreview.lesson_price)} so'm`} />
            </div>

            <div className="rounded-xl bg-gray-50 border border-gray-200 p-3 space-y-1.5 text-sm mb-4">
              <div className="flex justify-between"><span className="text-gray-500">Avvalgi qarzdorlik</span><span className="tabular-nums text-gray-800">{fmt(attPreview.current_debt)} so'm</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Kelmagan darslar chegirmasi</span><span className="tabular-nums text-amber-600">−{fmt(attPreview.discount)} so'm</span></div>
              <div className="flex justify-between border-t border-gray-200 pt-1.5"><span className="font-medium text-gray-700">Yangi qarzdorlik</span><span className="tabular-nums font-bold text-gray-900">{fmt(attPreview.new_debt)} so'm</span></div>
            </div>

            <div className="flex gap-2">
              <button onClick={() => applyAttended.mutate()} disabled={applyAttended.isPending}
                className="flex-1 h-10 rounded-xl bg-primary-600 text-white text-sm font-semibold hover:bg-primary-700 disabled:opacity-50">
                {applyAttended.isPending ? "Saqlanmoqda…" : "Tasdiqlash"}
              </button>
              <button onClick={() => setAttPreview(null)} className="flex-1 h-10 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50">Bekor qilish</button>
            </div>
            <p className="text-[11px] text-gray-400 mt-2">Faqat {attPreview.period_label} davriga ta'sir qiladi. Oldingi oylar va to'lov tarixi o'zgarmaydi.</p>
          </div>
        </div>,
        document.body,
      )}

      {/* Ommaviy qabul (smart paste) */}
      {showBulk && <BulkEnroll onClose={() => setShowBulk(false)} />}

      {/* Bola qo'shish sehrgari */}
      {showWizard && (
        <AddChildWizard
          onClose={() => setShowWizard(false)}
          onCreated={(student) => {
            setShowWizard(false);
            toast.success(
              (t) => (
                <span className="flex items-center gap-3">
                  Bola qo'shildi
                  {student && <button onClick={() => { toast.dismiss(t.id); navigate(`/students/${student.id}`); }} className="text-primary-600 font-semibold hover:underline">Profilni ochish</button>}
                  <button onClick={() => { toast.dismiss(t.id); setTimeout(() => setShowWizard(true), 50); }} className="text-gray-600 hover:underline">Yana qo'shish</button>
                </span>
              ),
              { duration: 6000 },
            );
          }}
        />
      )}

      {/* Tahrirlash modali */}
      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b sticky top-0 bg-white"><h2 className="font-semibold text-gray-900">{editing ? "Bolani tahrirlash" : "Yangi bola"}</h2><button onClick={closeForm} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Ism <span className="text-red-500">*</span></label><input required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Familiya <span className="text-red-500">*</span></label><input required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Telefon</label><PhoneInput value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Jins</label><SearchableSelect variant="filled" allowEmpty={false} value={form.gender} onChange={(v) => setForm({ ...form, gender: v })} options={[{ value: "M", label: "Erkak" }, { value: "F", label: "Ayol" }]} /></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Tug'ilgan sana</label><input type="date" value={form.birth_date} onChange={(e) => setForm({ ...form, birth_date: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Qabul sanasi</label><input type="date" value={form.enrollment_date} onChange={(e) => setForm({ ...form, enrollment_date: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
              </div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Filial</label><SearchableSelect variant="filled" value={form.branch} onChange={(v) => setForm({ ...form, branch: v, group: "" })} emptyLabel="— Filial tanlang —" placeholder="Filial tanlang" options={branches.map((b) => ({ value: String(b.id), label: b.name }))} /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Guruh</label><SearchableSelect variant="filled" value={form.group} onChange={(v) => setForm({ ...form, group: v })} emptyLabel="— Guruh tanlang —" placeholder="Guruh tanlang" options={groups.filter((g) => !form.branch || g.branch === Number(form.branch)).map((g) => ({ value: String(g.id), label: g.name }))} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Holat</label><SearchableSelect variant="filled" allowEmpty={false} value={form.status} onChange={(v) => setForm({ ...form, status: v })} options={Object.entries(STATUS_CONFIG).map(([k, v]) => ({ value: k, label: v.label }))} /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Chegirma (%)</label><input type="number" min="0" max="100" value={form.discount_percent} onChange={(e) => setForm({ ...form, discount_percent: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
              </div>
              <div className="flex gap-3 pt-2">
                <Button type="submit" loading={saveMutation.isPending} className="flex-1">Saqlash</Button>
                <Button type="button" variant="secondary" className="flex-1" onClick={closeForm}>Bekor qilish</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
