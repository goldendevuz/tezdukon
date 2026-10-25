import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Receipt, X } from "lucide-react";
import { api } from "@/api/axios";
import toast from "react-hot-toast";
import { DataTable, Button, Kbd, type Column } from "@/components/ui";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { useLocalPref } from "@/lib/cmd";

interface Expense { id: number; branch_name: string; category: string; category_display: string; amount: number; date: string; description: string; status: string; status_display: string; vendor: string; created_by_name: string | null; }
interface Branch { id: number; name: string; }
const STATUS_COLORS: Record<string, string> = { DRAFT: "bg-gray-100 text-gray-600", APPROVED: "bg-blue-100 text-blue-700", PAID: "bg-green-100 text-green-700", CANCELED: "bg-red-100 text-red-700" };
const CATEGORIES = [
  { value: "SALARY", label: "Oylik maosh" }, { value: "RENT", label: "Ijara" }, { value: "UTILITIES", label: "Kommunal" }, { value: "MARKETING", label: "Marketing" }, { value: "EQUIPMENT", label: "Jihozlar" }, { value: "TAX", label: "Soliq" }, { value: "REPAIR", label: "Ta'mirlash" }, { value: "INTERNET", label: "Internet" }, { value: "FOOD", label: "Oziq-ovqat" }, { value: "TRANSPORT", label: "Transport" }, { value: "SOFTWARE", label: "Dasturiy ta'minot" }, { value: "OTHER", label: "Boshqa" },
];
const money = (n: number) => new Intl.NumberFormat("uz-UZ").format(n);

export default function ExpensesPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  // #04 — oxirgi ishlatilgan filial + kategoriya smart default
  const [lastBranch, setLastBranch] = useLocalPref<string>("expenses:lastBranch", "");
  const [lastCategory, setLastCategory] = useLocalPref<string>("expenses:lastCategory", "OTHER");
  const [form, setForm] = useState({ branch: lastBranch, category: lastCategory, amount: "", date: "", description: "", vendor: "", status: "DRAFT" });

  const { data = [], isLoading } = useQuery<Expense[]>({ queryKey: ["expenses", search, categoryFilter], queryFn: () => api.get(`/expenses/?search=${search}&category=${categoryFilter}`).then((r) => r.data.results ?? r.data) });
  const { data: branches = [] } = useQuery<Branch[]>({ queryKey: ["branches-list"], queryFn: () => api.get("/branches/").then((r) => r.data.results ?? r.data) });
  const saveMutation = useMutation({
    mutationFn: (payload: object) => api.post("/expenses/", payload),
    onSuccess: () => { toast.success("Xarajat qo'shildi"); qc.invalidateQueries({ queryKey: ["expenses"] }); setShowForm(false); setLastBranch(form.branch); setLastCategory(form.category); setForm({ branch: form.branch, category: form.category, amount: "", date: "", description: "", vendor: "", status: "DRAFT" }); },
    onError: () => toast.error("Xatolik yuz berdi"),
  });

  const totalAmount = data.reduce((s, e) => s + Number(e.amount), 0);

  const columns: Column<Expense>[] = [
    { key: "date", header: "Sana", filterType: "date", sortValue: (e) => e.date, exportValue: (e) => e.date, cell: (e) => <span className="text-gray-600">{new Date(e.date).toLocaleDateString("uz-UZ")}</span> },
    { key: "category", header: "Kategoriya", alwaysVisible: true, sortValue: (e) => e.category_display, exportValue: (e) => e.category_display, footer: (r) => `Jami · ${r.length} ta`, cell: (e) => <span className="font-medium text-gray-900">{e.category_display}</span> },
    { key: "desc", header: "Tavsif", exportValue: (e) => e.description, cell: (e) => <span className="text-gray-600 line-clamp-1 max-w-xs">{e.description}</span> },
    { key: "vendor", header: "Yetkazuvchi", defaultHidden: true, exportValue: (e) => e.vendor, cell: (e) => <span className="text-gray-500 text-xs">{e.vendor || "—"}</span> },
    { key: "branch", header: "Filial", defaultHidden: true, sortValue: (e) => e.branch_name, exportValue: (e) => e.branch_name, cell: (e) => <span className="text-gray-500 text-xs">{e.branch_name}</span> },
    { key: "amount", header: "Miqdor", align: "right", sortValue: (e) => Number(e.amount), exportValue: (e) => e.amount, footer: (r) => `${money(r.reduce((s, x) => s + Number(x.amount), 0))} so'm`, cell: (e) => <span className="font-medium text-gray-900">{money(Number(e.amount))} so'm</span> },
    { key: "status", header: "Holat", align: "center", sortValue: (e) => e.status, exportValue: (e) => e.status_display, cell: (e) => <span className={`px-2 py-1 rounded-full text-xs font-medium ${STATUS_COLORS[e.status] ?? "bg-gray-100 text-gray-500"}`}>{e.status_display}</span> },
  ];

  return (
    <div className="p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div><h1 className="text-2xl font-bold text-gray-900 tracking-tight">Xarajatlar</h1><p className="text-gray-500 text-sm mt-0.5">{data.length} ta · Jami {money(totalAmount)} so'm</p></div>
        <Button onClick={() => setShowForm(true)} icon={<Receipt className="w-4 h-4" />}>Xarajat qo'shish</Button>
      </div>

      <DataTable<Expense>
        rows={data} columns={columns} getId={(e) => e.id} storageKey="expenses" loading={isLoading} exportName="xarajatlar"
        emptyState={<div className="text-center py-12 text-gray-400"><Receipt className="w-8 h-8 mx-auto mb-2 opacity-50" /><p className="text-sm">Xarajat topilmadi</p></div>}
        toolbarLeft={
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="relative w-full max-w-xs"><input data-search value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Qidirish…" className="w-full h-9 pl-3 pr-9 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500" /><Kbd className="absolute right-2 top-1/2 -translate-y-1/2">/</Kbd></div>
            <SearchableSelect className="w-48 shrink-0" value={categoryFilter} onChange={setCategoryFilter} emptyLabel="Barcha kategoriyalar" placeholder="Barcha kategoriyalar" options={CATEGORIES.map((c) => ({ value: c.value, label: c.label }))} />
          </div>
        }
      />

      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h2 className="font-semibold text-gray-900">Yangi xarajat</h2><button onClick={() => setShowForm(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={(e) => { e.preventDefault(); saveMutation.mutate({ ...form, amount: Number(form.amount) }); }} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Filial *</label><SearchableSelect variant="filled" value={form.branch} onChange={(v) => setForm({ ...form, branch: v })} placeholder="Tanlang" emptyLabel="— Tanlang —" options={branches.map((b) => ({ value: String(b.id), label: b.name }))} /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Kategoriya *</label><SearchableSelect variant="filled" allowEmpty={false} value={form.category} onChange={(v) => setForm({ ...form, category: v })} options={CATEGORIES.map((c) => ({ value: c.value, label: c.label }))} /></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Miqdor (so'm) *</label><input required type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Sana *</label><input required type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
              </div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Tavsif *</label><input required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Yetkazuvchi</label><input value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Holat</label><SearchableSelect variant="filled" allowEmpty={false} value={form.status} onChange={(v) => setForm({ ...form, status: v })} options={[{ value: "DRAFT", label: "Qoralama" }, { value: "APPROVED", label: "Tasdiqlangan" }, { value: "PAID", label: "To'langan" }]} /></div>
              </div>
              <div className="flex gap-3 pt-2"><Button type="submit" loading={saveMutation.isPending} className="flex-1">Saqlash</Button><Button type="button" variant="secondary" className="flex-1" onClick={() => setShowForm(false)}>Bekor qilish</Button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
