import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Wallet, Ban, ChevronLeft, ChevronRight, X, Info } from "lucide-react";
import { api } from "@/api/axios";
import toast from "react-hot-toast";
import { extractApiError } from "@/api/errors";
import { DataTable, Button, Kbd, CopyText, type Column, type MenuItem } from "@/components/ui";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { useLocalPref } from "@/lib/cmd";

interface Payment { id: number; student: number; student_name: string; branch_name: string; group_name: string | null; amount: number; payment_month: number; payment_year: number; payment_date: string; method: string; method_display: string; status: string; status_display: string; receipt_number: string; comment: string; created_by_name: string | null; created_at: string; }
interface PagedResult { results: Payment[]; count: number; total_pages: number; }
interface StudentOption { id: number; full_name: string; phone: string; group_name: string | null; branch_name: string; }

const MONTHS = ["", "Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];
const METHODS = [
  { value: "CASH", label: "Naqd", color: "bg-green-100 text-green-700" }, { value: "CARD", label: "Karta", color: "bg-blue-100 text-blue-700" }, { value: "CLICK", label: "Click", color: "bg-orange-100 text-orange-700" }, { value: "PAYME", label: "Payme", color: "bg-purple-100 text-purple-700" }, { value: "UZUM", label: "Uzum", color: "bg-red-100 text-red-700" }, { value: "BANK", label: "Bank o'tkazmasi", color: "bg-teal-100 text-teal-700" }, { value: "OTHER", label: "Boshqa", color: "bg-gray-100 text-gray-600" },
];
const STATUS_CONFIG: Record<string, { color: string; label: string }> = { PENDING: { color: "bg-yellow-100 text-yellow-700", label: "Kutilmoqda" }, CONFIRMED: { color: "bg-green-100 text-green-700", label: "Tasdiqlangan" }, CANCELED: { color: "bg-red-100 text-red-700", label: "Bekor" }, REFUNDED: { color: "bg-blue-100 text-blue-700", label: "Qaytarilgan" } };
const STATUS_DOTS: Record<string, string> = { PENDING: "#ca8a04", CONFIRMED: "#16a34a", CANCELED: "#dc2626", REFUNDED: "#2563eb" };
const fmt = (n: number) => new Intl.NumberFormat("uz-UZ").format(Math.round(n));
const today = () => new Date().toISOString().split("T")[0];
const methodColor = (m: string) => METHODS.find((x) => x.value === m)?.color ?? "bg-gray-100 text-gray-600";
const METHOD_DOTS: Record<string, string> = { CASH: "#16a34a", CARD: "#2563eb", CLICK: "#ea580c", PAYME: "#9333ea", UZUM: "#dc2626", BANK: "#0d9488", OTHER: "#6b7280" };

export default function PaymentsPage() {
  const qc = useQueryClient();
  const now = new Date();
  const [page, setPage] = useState(1);
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<StudentOption | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  // #04 — oxirgi ishlatilgan to'lov usuli smart default sifatida eslab qolinadi
  const [lastMethod, setLastMethod] = useLocalPref<string>("payments:lastMethod", "CASH");
  const [form, setForm] = useState({ amount: "", payment_month: String(now.getMonth() + 1), payment_year: String(now.getFullYear()), method: lastMethod, payment_date: today(), comment: "" });
  const [cancelFor, setCancelFor] = useState<Payment | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const searchTimer = useRef<ReturnType<typeof setTimeout>>();
  const [debouncedStudentSearch, setDebouncedStudentSearch] = useState("");

  useEffect(() => { clearTimeout(searchTimer.current); searchTimer.current = setTimeout(() => setDebouncedStudentSearch(studentSearch), 400); return () => clearTimeout(searchTimer.current); }, [studentSearch]);

  const params = new URLSearchParams({ page: String(page), page_size: "25", payment_month: String(month), payment_year: String(year), ...(search && { search }), ...(statusFilter && { status: statusFilter }), ...(methodFilter && { method: methodFilter }) });
  const { data, isLoading } = useQuery<PagedResult>({ queryKey: ["payments", page, month, year, search, statusFilter, methodFilter], queryFn: () => api.get(`/payments/?${params}`).then((r) => r.data), staleTime: 30_000 });
  const { data: studentResults = [] } = useQuery<StudentOption[]>({ queryKey: ["student-search", debouncedStudentSearch], queryFn: () => debouncedStudentSearch.length >= 2 ? api.get(`/students/?search=${debouncedStudentSearch}&status=ACTIVE&page_size=10`).then((r) => r.data.results ?? r.data) : Promise.resolve([]), enabled: debouncedStudentSearch.length >= 2 });
  const { data: studentDebt, isLoading: debtLoading } = useQuery<{ expected: number; total_paid: number; debt: number; overpayment: number; months_calculated: number }>({ queryKey: ["payment-student-debt", selectedStudent?.id], queryFn: () => api.get(`/students/${selectedStudent!.id}/debt/`).then((r) => r.data), enabled: !!selectedStudent, staleTime: 30_000 });

  const createMutation = useMutation({
    mutationFn: (payload: object) => api.post("/payments/", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payments"] });
      setShowForm(false); setSelectedStudent(null); setStudentSearch("");
      setForm((f) => ({ amount: "", payment_month: String(now.getMonth() + 1), payment_year: String(now.getFullYear()), method: f.method, payment_date: today(), comment: "" }));
      toast.success(
        (t) => (
          <span className="flex items-center gap-3">
            To'lov qo'shildi
            <button onClick={() => { toast.dismiss(t.id); setTimeout(() => setShowForm(true), 50); }} className="text-primary-600 font-semibold hover:underline">Yana to'lov</button>
          </span>
        ),
        { duration: 5000 },
      );
    },
    onError: (err: { response?: { data?: Record<string, string[]> } }) => toast.error(err?.response?.data ? Object.values(err.response.data).flat().join(", ") : "Xatolik yuz berdi"),
  });
  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => api.post(`/payments/${id}/cancel/`, { reason }),
    onSuccess: () => { toast.success("To'lov bekor qilindi"); qc.invalidateQueries({ queryKey: ["payments"] }); setCancelFor(null); setCancelReason(""); },
    onError: () => toast.error("Bekor qilishda xatolik"),
  });

  function handleCreateSubmit(e: React.FormEvent) { e.preventDefault(); if (!selectedStudent) { toast.error("Bolani tanlang"); return; } setLastMethod(form.method); createMutation.mutate({ student_id: selectedStudent.id, amount: Number(form.amount), payment_month: Number(form.payment_month), payment_year: Number(form.payment_year), method: form.method, payment_date: form.payment_date, comment: form.comment }); }

  // #05 — qarzga mos summa: bola tanlangach, summa bo'sh bo'lsa qarz bilan to'ldiriladi
  useEffect(() => {
    if (studentDebt && studentDebt.debt > 0) {
      setForm((f) => (f.amount === "" ? { ...f, amount: String(Math.round(studentDebt.debt)) } : f));
    }
  }, [studentDebt]);

  // To'lov turi: to'liq / faqat kelgan darslar / qisman / ixtiyoriy
  const [payKind, setPayKind] = useState<"full" | "attended" | "partial" | "custom">("full");
  const [attPrev, setAttPrev] = useState<{ new_debt: number; attended_lessons: number; held_lessons: number } | null>(null);
  useEffect(() => { setAttPrev(null); setPayKind("full"); }, [selectedStudent?.id]);
  const fetchAttended = useMutation({
    mutationFn: () => api.get(`/students/${selectedStudent!.id}/debt-attended-preview/`).then((r) => r.data),
    onSuccess: (d) => { setAttPrev(d); setPayKind("attended"); setForm((f) => ({ ...f, amount: String(Math.round(d.new_debt)) })); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const payments = data?.results ?? [];
  const totalConfirmed = payments.filter((p) => p.status === "CONFIRMED").reduce((s, p) => s + Number(p.amount), 0);

  const columns: Column<Payment>[] = [
    { key: "student", header: "Bola", alwaysVisible: true, sortValue: (p) => p.student_name.toLowerCase(), exportValue: (p) => p.student_name, footer: (rows) => `Jami · ${rows.length} ta`, cell: (p) => (<div><p className="font-medium text-gray-900">{p.student_name}</p>{p.receipt_number && <p className="text-xs text-gray-400"><CopyText value={p.receipt_number} /></p>}</div>) },
    { key: "group", header: "Guruh", defaultHidden: true, exportValue: (p) => p.group_name ?? "", cell: (p) => <span className="text-gray-500 text-xs">{p.group_name ?? "—"}</span> },
    { key: "amount", header: "Miqdor", align: "right", sortValue: (p) => Number(p.amount), exportValue: (p) => p.amount, footer: (rows) => <span className="text-green-700">{fmt(rows.reduce((s, r) => s + Number(r.amount), 0))} so'm</span>, cell: (p) => <span className="font-bold text-green-700">{fmt(Number(p.amount))} so'm</span> },
    { key: "period", header: "Oy/Yil", align: "center", sortValue: (p) => p.payment_year * 100 + p.payment_month, exportValue: (p) => `${MONTHS[p.payment_month]} ${p.payment_year}`, cell: (p) => <span className="text-gray-600">{MONTHS[p.payment_month]} {p.payment_year}</span> },
    { key: "method", header: "Usul", align: "center", sortValue: (p) => p.method, filterType: "select", filterValue: (p) => p.method, filterDisabled: !!methodFilter, filterOptions: METHODS.map((m) => ({ value: m.value, label: m.label, dot: METHOD_DOTS[m.value] })), exportValue: (p) => p.method_display, cell: (p) => <span className={`px-2 py-0.5 rounded text-xs font-medium ${methodColor(p.method)}`}>{p.method_display}</span> },
    { key: "status", header: "Holat", align: "center", sortValue: (p) => p.status, filterType: "select", filterValue: (p) => p.status, filterDisabled: !!statusFilter, filterOptions: Object.entries(STATUS_CONFIG).map(([value, v]) => ({ value, label: v.label, dot: STATUS_DOTS[value] })), exportValue: (p) => STATUS_CONFIG[p.status]?.label ?? p.status, cell: (p) => { const sc = STATUS_CONFIG[p.status]; return <span className={`px-2 py-0.5 rounded text-xs font-medium ${sc?.color}`}>{sc?.label ?? p.status}</span>; } },
    { key: "date", header: "Sana", defaultHidden: true, filterType: "date", sortValue: (p) => p.payment_date, exportValue: (p) => p.payment_date, cell: (p) => <span className="text-gray-500 text-xs">{new Date(p.payment_date).toLocaleDateString("uz-UZ")}</span> },
    { key: "by", header: "Kim oldi", defaultHidden: true, exportValue: (p) => p.created_by_name ?? "", cell: (p) => <span className="text-gray-600 text-xs">{p.created_by_name ?? "—"}</span> },
  ];
  const rowMenu = (p: Payment): MenuItem[] => p.status === "PENDING"
    ? [{ id: "cancel", label: "To'lovni bekor qilish", icon: <Ban className="w-4 h-4" />, danger: true, onSelect: () => { setCancelFor(p); setCancelReason(""); } }]
    : [{ id: "none", label: "Amal yo'q", disabled: true, disabledReason: "Faqat 'Kutilmoqda' to'lovni bekor qilish mumkin", onSelect: () => {} }];

  return (
    <div className="p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div><h1 className="text-2xl font-bold text-gray-900 tracking-tight">To'lovlar</h1><p className="text-gray-500 text-sm mt-0.5">{MONTHS[month]} {year} · {data?.count ?? 0} ta · <span className="text-green-700 font-medium">Tasdiqlangan {fmt(totalConfirmed)} so'm</span></p></div>
        <Button onClick={() => setShowForm(true)} icon={<Wallet className="w-4 h-4" />}>To'lov qo'shish</Button>
      </div>

      <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-4"><Info className="w-3.5 h-3.5 shrink-0" /> Tahrirlash/o'chirish Admin panelida (<span className="font-mono">/admin-bogcha-secure/</span>)</div>

      <DataTable<Payment>
        rows={payments} columns={columns} getId={(p) => p.id} storageKey="payments" loading={isLoading} rowMenu={rowMenu} exportName="tolovlar" pageSize={0}
        emptyState={<div className="text-center py-12 text-gray-400"><Wallet className="w-8 h-8 mx-auto mb-2 opacity-50" /><p className="text-sm">To'lovlar topilmadi</p></div>}
        toolbarLeft={
          <div className="flex items-center gap-2 flex-1 min-w-0 flex-wrap">
            <div className="relative w-full max-w-[200px]"><input data-search value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Bola, kvitansiya…" className="w-full h-9 pl-3 pr-9 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500" /><Kbd className="absolute right-2 top-1/2 -translate-y-1/2">/</Kbd></div>
            <SearchableSelect className="w-32 shrink-0" allowEmpty={false} value={String(month)} onChange={(v) => { setMonth(Number(v)); setPage(1); }} options={MONTHS.slice(1).map((m, i) => ({ value: String(i + 1), label: m }))} />
            <SearchableSelect className="w-24 shrink-0" allowEmpty={false} value={String(year)} onChange={(v) => { setYear(Number(v)); setPage(1); }} options={[2023, 2024, 2025, 2026].map((y) => ({ value: String(y), label: String(y) }))} />
            <SearchableSelect className="w-40 shrink-0" value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1); }} emptyLabel="Barcha holatlar" placeholder="Barcha holatlar" options={Object.entries(STATUS_CONFIG).map(([k, v]) => ({ value: k, label: v.label }))} />
            <SearchableSelect className="w-40 shrink-0" value={methodFilter} onChange={(v) => { setMethodFilter(v); setPage(1); }} emptyLabel="Barcha usullar" placeholder="Barcha usullar" options={METHODS.map((m) => ({ value: m.value, label: m.label }))} />
          </div>
        }
      />

      {data && data.total_pages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-sm text-gray-500 tabular-nums">Jami {data.count} ta · {page}/{data.total_pages}</p>
          <div className="flex gap-2"><Button size="sm" variant="secondary" disabled={page === 1} onClick={() => setPage((p) => p - 1)} icon={<ChevronLeft className="w-4 h-4" />}>Oldingi</Button><Button size="sm" variant="secondary" disabled={page === data.total_pages} onClick={() => setPage((p) => p + 1)}>Keyingi <ChevronRight className="w-4 h-4" /></Button></div>
        </div>
      )}

      {/* Bekor qilish modali */}
      {cancelFor && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={() => setCancelFor(null)}>
          <div className="bg-white rounded-xl w-full max-w-sm shadow-xl p-5" onClick={(e) => e.stopPropagation()}>
            <p className="font-semibold text-gray-900">To'lovni bekor qilish</p>
            <p className="text-sm text-gray-500 mt-1">{cancelFor.student_name} · {fmt(Number(cancelFor.amount))} so'm</p>
            <textarea rows={3} placeholder="Bekor qilish sababi…" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} className="w-full mt-3 border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400/40 resize-none" />
            <div className="flex gap-2 mt-3"><Button variant="danger" className="flex-1" loading={cancelMutation.isPending} disabled={!cancelReason.trim()} onClick={() => cancelMutation.mutate({ id: cancelFor.id, reason: cancelReason })}>Bekor qilish</Button><Button variant="secondary" className="flex-1" onClick={() => setCancelFor(null)}>Yopish</Button></div>
          </div>
        </div>
      )}

      {/* Create Payment Modal (o'zgarmagan logika) */}
      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b sticky top-0 bg-white"><h2 className="font-semibold text-gray-900">Yangi to'lov</h2><button onClick={() => { setShowForm(false); setSelectedStudent(null); setStudentSearch(""); }} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={handleCreateSubmit} className="p-6 space-y-4">
              <div className="relative">
                <label className="block text-sm font-medium text-gray-700 mb-1">Bola <span className="text-red-500">*</span></label>
                {selectedStudent ? (
                  <div className="flex items-center gap-2 border border-primary-300 bg-primary-50 rounded-lg px-3 py-2"><span className="text-sm font-medium text-primary-800 flex-1">{selectedStudent.full_name}<span className="text-primary-500 text-xs ml-2">({selectedStudent.group_name ?? "guruhsiz"})</span></span><button type="button" onClick={() => { setSelectedStudent(null); setStudentSearch(""); }} className="text-primary-400 hover:text-primary-600"><X className="w-4 h-4" /></button></div>
                ) : (
                  <>
                    <input type="text" placeholder="Ism yoki telefon kiriting…" value={studentSearch} onChange={(e) => { setStudentSearch(e.target.value); setShowDropdown(true); }} onFocus={() => setShowDropdown(true)} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" />
                    {showDropdown && studentResults.length > 0 && (
                      <div className="absolute z-10 left-0 right-0 top-full mt-1 bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto">
                        {studentResults.map((s) => (<button key={s.id} type="button" onClick={() => { setSelectedStudent(s); setShowDropdown(false); setStudentSearch(""); }} className="w-full text-left px-3 py-2.5 hover:bg-primary-50 text-sm border-b last:border-0"><p className="font-medium text-gray-900">{s.full_name}</p><p className="text-xs text-gray-400">{s.phone} · {s.group_name ?? "guruhsiz"} · {s.branch_name}</p></button>))}
                      </div>
                    )}
                    {debouncedStudentSearch.length >= 2 && studentResults.length === 0 && <p className="text-xs text-gray-400 mt-1">Bola topilmadi</p>}
                  </>
                )}
              </div>
              {selectedStudent && (
                <div className={`rounded-xl p-3 border text-sm ${debtLoading ? "bg-gray-50 border-gray-200" : studentDebt && studentDebt.debt > 0 ? "bg-red-50 border-red-200" : studentDebt && studentDebt.overpayment > 0 ? "bg-blue-50 border-blue-200" : "bg-green-50 border-green-200"}`}>
                  {debtLoading ? <p className="text-gray-400 text-center">Moliyaviy holat yuklanmoqda…</p> : studentDebt ? (
                    <div className="space-y-1">
                      <div className="flex justify-between"><span className="text-gray-500">Kutilgan to'lov:</span><span className="font-medium">{fmt(studentDebt.expected)} so'm</span></div>
                      <div className="flex justify-between"><span className="text-gray-500">To'langan:</span><span className="font-medium text-green-700">{fmt(studentDebt.total_paid)} so'm</span></div>
                      {studentDebt.debt > 0 && <div className="flex justify-between border-t border-red-200 pt-1 mt-1"><span className="font-semibold text-red-700">Qarzdorlik:</span><span className="font-bold text-red-700 text-base">{fmt(studentDebt.debt)} so'm</span></div>}
                      {studentDebt.overpayment > 0 && <div className="flex justify-between border-t border-blue-200 pt-1 mt-1"><span className="font-semibold text-blue-700">Haqdorlik:</span><span className="font-bold text-blue-700 text-base">{fmt(studentDebt.overpayment)} so'm</span></div>}
                      <p className="text-xs text-gray-400 mt-1">{studentDebt.months_calculated} oy hisoblangan</p>
                    </div>
                  ) : null}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Miqdor (so'm) <span className="text-red-500">*</span></label>
                <input required type="number" min="1" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="500000" className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" />
                {selectedStudent && studentDebt && (
                  <div className="mt-2">
                    <p className="text-[11px] text-gray-400 mb-1">To'lov turi</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button type="button" onClick={() => { setPayKind("full"); setForm((f) => ({ ...f, amount: String(Math.round(studentDebt.debt)) })); }}
                        className={`text-xs px-2.5 py-1.5 rounded-lg border text-left ${payKind === "full" ? "border-primary-400 bg-primary-50 text-primary-700" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
                        To'liq oylik<span className="block text-[10px] opacity-70">{fmt(studentDebt.debt)} so'm</span>
                      </button>
                      <button type="button" onClick={() => fetchAttended.mutate()} disabled={fetchAttended.isPending}
                        className={`text-xs px-2.5 py-1.5 rounded-lg border text-left disabled:opacity-50 ${payKind === "attended" ? "border-primary-400 bg-primary-50 text-primary-700" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
                        Faqat kelgan darslar<span className="block text-[10px] opacity-70">{attPrev ? `${fmt(attPrev.new_debt)} so'm · ${attPrev.attended_lessons}/${attPrev.held_lessons}` : (fetchAttended.isPending ? "hisoblanmoqda…" : "hisoblash")}</span>
                      </button>
                      <button type="button" onClick={() => { setPayKind("partial"); setForm((f) => ({ ...f, amount: String(Math.round(studentDebt.debt / 2)) })); }}
                        className={`text-xs px-2.5 py-1.5 rounded-lg border text-left ${payKind === "partial" ? "border-primary-400 bg-primary-50 text-primary-700" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
                        Qisman<span className="block text-[10px] opacity-70">{fmt(studentDebt.debt / 2)} so'm</span>
                      </button>
                      <button type="button" onClick={() => { setPayKind("custom"); setForm((f) => ({ ...f, amount: "" })); }}
                        className={`text-xs px-2.5 py-1.5 rounded-lg border text-left ${payKind === "custom" ? "border-primary-400 bg-primary-50 text-primary-700" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}>
                        Ixtiyoriy<span className="block text-[10px] opacity-70">summani o'zingiz yozing</span>
                      </button>
                    </div>
                    {(payKind === "partial" || payKind === "custom") && Number(form.amount) > 0 && Number(form.amount) < studentDebt.debt && (
                      <p className="text-[11px] text-amber-600 mt-1.5">Qolgan {fmt(studentDebt.debt - Number(form.amount))} so'm shu davr qarzdorligi sifatida saqlanadi.</p>
                    )}
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Oy</label><SearchableSelect variant="filled" allowEmpty={false} value={String(form.payment_month)} onChange={(v) => setForm({ ...form, payment_month: v })} options={MONTHS.slice(1).map((m, i) => ({ value: String(i + 1), label: m }))} /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Yil</label><SearchableSelect variant="filled" allowEmpty={false} value={String(form.payment_year)} onChange={(v) => setForm({ ...form, payment_year: v })} options={[2023, 2024, 2025, 2026].map((y) => ({ value: String(y), label: String(y) }))} /></div>
              </div>
              {(Number(form.payment_month) !== now.getMonth() + 1 || Number(form.payment_year) !== now.getFullYear()) && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  ⚠ Bu qarzdorlik davri avval yopilgan bo'lishi mumkin. Kiritilgan o'zgarish oldingi hisobotlarga ta'sir qilishi mumkin.
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1">To'lov usuli</label><SearchableSelect variant="filled" allowEmpty={false} value={form.method} onChange={(v) => setForm({ ...form, method: v })} options={METHODS.map((m) => ({ value: m.value, label: m.label }))} /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">To'lov sanasi</label><input type="date" value={form.payment_date} onChange={(e) => setForm({ ...form, payment_date: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
              </div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Izoh</label><textarea rows={2} value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} placeholder="Ixtiyoriy…" className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30 resize-none" /></div>
              <div className="flex gap-3 pt-2"><Button type="submit" loading={createMutation.isPending} disabled={!selectedStudent} className="flex-1">To'lovni saqlash</Button><Button type="button" variant="secondary" className="flex-1" onClick={() => { setShowForm(false); setSelectedStudent(null); setStudentSearch(""); }}>Bekor qilish</Button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
