import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Power, BookOpen, X } from "lucide-react";
import { api } from "@/api/axios";
import toast from "react-hot-toast";
import { DataTable, Button, Kbd, type Column, type MenuItem } from "@/components/ui";
import { cn } from "@/lib/cmd";

interface Course {
  id: number; name: string; description: string; default_monthly_fee: number;
  duration_months: number; format: string; format_display: string; is_active: boolean; created_at: string;
}
const fmt = (n: number) => new Intl.NumberFormat("uz-UZ").format(n) + " so'm";
const FORMAT_META: Record<string, { label: string; cls: string }> = {
  OFFLINE: { label: "Oflayn", cls: "bg-indigo-100 text-indigo-700" },
  ONLINE: { label: "Onlayn", cls: "bg-cyan-100 text-cyan-700" },
};
const emptyForm = { name: "", description: "", default_monthly_fee: "", duration_months: "", format: "OFFLINE", is_active: true };

export default function CoursesPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [formatFilter, setFormatFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [form, setForm] = useState(emptyForm);

  const { data = [], isLoading } = useQuery<Course[]>({ queryKey: ["courses"], queryFn: () => api.get("/courses/").then((r) => r.data.results ?? r.data) });

  const saveMutation = useMutation({
    mutationFn: (payload: object) => (editing ? api.patch(`/courses/${editing.id}/`, payload) : api.post("/courses/", payload)),
    onSuccess: () => { toast.success(editing ? "Kurs yangilandi" : "Kurs qo'shildi"); qc.invalidateQueries({ queryKey: ["courses"] }); closeForm(); },
    onError: () => toast.error("Xatolik yuz berdi"),
  });
  const toggleMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: number; is_active: boolean }) => api.patch(`/courses/${id}/`, { is_active }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courses"] }),
    onError: () => toast.error("Xatolik"),
  });
  const patchField = useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: object }) => api.patch(`/courses/${id}/`, patch),
    onSuccess: () => { toast.success("Yangilandi"); qc.invalidateQueries({ queryKey: ["courses"] }); },
    onError: () => toast.error("Xatolik"),
  });

  function openEdit(c: Course) { setEditing(c); setForm({ name: c.name, description: c.description, default_monthly_fee: String(c.default_monthly_fee), duration_months: String(c.duration_months), format: c.format ?? "OFFLINE", is_active: c.is_active }); setShowForm(true); }
  function closeForm() { setEditing(null); setShowForm(false); setForm(emptyForm); }
  function handleSubmit(e: React.FormEvent) { e.preventDefault(); saveMutation.mutate({ name: form.name, description: form.description, default_monthly_fee: Number(form.default_monthly_fee) || 0, duration_months: Number(form.duration_months) || 0, format: form.format, is_active: form.is_active }); }

  const active = data.filter((c) => c.is_active);
  const filtered = data.filter((c) => (!search || `${c.name} ${c.description}`.toLowerCase().includes(search.toLowerCase())) && (!formatFilter || c.format === formatFilter));

  const columns: Column<Course>[] = [
    { key: "name", header: "Kurs", alwaysVisible: true, sortValue: (c) => c.name.toLowerCase(), exportValue: (c) => c.name, editable: { initial: (c) => c.name, save: (c, v) => v.trim() && v !== c.name && patchField.mutate({ id: c.id, patch: { name: v.trim() } }) }, cell: (c) => (<div><p className="font-medium text-gray-900">{c.name}</p>{c.description && <p className="text-xs text-gray-400 line-clamp-1 max-w-xs">{c.description}</p>}</div>) },
    { key: "format", header: "Format", sortValue: (c) => c.format, exportValue: (c) => FORMAT_META[c.format]?.label ?? c.format, cell: (c) => { const m = FORMAT_META[c.format] ?? FORMAT_META.OFFLINE; return <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${m.cls}`}>{m.label}</span>; } },
    { key: "fee", header: "Oylik to'lov", align: "right", sortValue: (c) => Number(c.default_monthly_fee), exportValue: (c) => c.default_monthly_fee, editable: { type: "number", initial: (c) => String(c.default_monthly_fee), save: (c, v) => Number(v) !== Number(c.default_monthly_fee) && patchField.mutate({ id: c.id, patch: { default_monthly_fee: Number(v) || 0 } }) }, cell: (c) => <span className="text-gray-700">{c.default_monthly_fee > 0 ? fmt(c.default_monthly_fee) : "—"}</span> },
    { key: "duration", header: "Davomiyligi", align: "center", sortValue: (c) => c.duration_months, exportValue: (c) => c.duration_months, editable: { type: "number", initial: (c) => String(c.duration_months), save: (c, v) => Number(v) !== Number(c.duration_months) && patchField.mutate({ id: c.id, patch: { duration_months: Number(v) || 0 } }) }, cell: (c) => <span className="text-gray-600">{c.duration_months > 0 ? `${c.duration_months} oy` : "—"}</span> },
    { key: "status", header: "Holat", align: "center", sortValue: (c) => (c.is_active ? 0 : 1), exportValue: (c) => (c.is_active ? "Faol" : "Nofaol"), cell: (c) => <span className={`px-2 py-1 rounded-full text-xs font-medium ${c.is_active ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>{c.is_active ? "Faol" : "Nofaol"}</span> },
  ];
  const rowMenu = (c: Course): MenuItem[] => [
    { id: "edit", label: "Tahrirlash", icon: <Pencil className="w-4 h-4" />, shortcut: "E", onSelect: () => openEdit(c) },
    { id: "toggle", label: c.is_active ? "Nofaol qilish" : "Faollashtirish", icon: <Power className="w-4 h-4" />, onSelect: () => toggleMutation.mutate({ id: c.id, is_active: !c.is_active }) },
  ];

  return (
    <div className="p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div><h1 className="text-2xl font-bold text-gray-900 tracking-tight">Kurslar</h1><p className="text-gray-500 text-sm mt-0.5">{active.length} faol · {data.length} jami</p></div>
        <Button onClick={() => setShowForm(true)} icon={<BookOpen className="w-4 h-4" />}>Kurs qo'shish</Button>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-4">
        {[["", "Barchasi"], ["OFFLINE", "Oflayn"], ["ONLINE", "Onlayn"]].map(([key, label]) => (
          <button key={key} onClick={() => setFormatFilter(key)} className={cn("px-3 h-8 rounded-lg text-sm font-medium transition-colors", formatFilter === key ? "bg-primary-600 text-white" : "bg-white border border-gray-200 text-gray-600 hover:border-primary-300")}>{label}</button>
        ))}
      </div>

      <DataTable<Course>
        rows={filtered} columns={columns} getId={(c) => c.id} storageKey="courses" loading={isLoading}
        onRowClick={openEdit} onEditRow={openEdit} rowMenu={rowMenu} exportName="kurslar"
        emptyState={<div className="text-center py-12 text-gray-400"><BookOpen className="w-8 h-8 mx-auto mb-2 opacity-50" /><p className="text-sm">{data.length === 0 ? "Hali kurslar yo'q" : "Topilmadi"}</p></div>}
        toolbarLeft={<div className="relative w-full max-w-xs"><input data-search value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Kurs qidirish…" className="w-full h-9 pl-3 pr-9 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500" /><Kbd className="absolute right-2 top-1/2 -translate-y-1/2">/</Kbd></div>}
      />

      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h2 className="font-semibold text-gray-900">{editing ? "Kursni tahrirlash" : "Yangi kurs"}</h2><button onClick={closeForm} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button></div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Kurs nomi <span className="text-red-500">*</span></label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Masalan: Ingliz tili" className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Tavsif</label><textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30 resize-none" /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Oylik to'lov (so'm)</label><input type="number" min="0" value={form.default_monthly_fee} onChange={(e) => setForm({ ...form, default_monthly_fee: e.target.value })} placeholder="500000" className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Davomiyligi (oy)</label><input type="number" min="0" value={form.duration_months} onChange={(e) => setForm({ ...form, duration_months: e.target.value })} placeholder="12" className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
              </div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Format</label>
                <div className="grid grid-cols-2 gap-2">{[["OFFLINE", "Oflayn"], ["ONLINE", "Onlayn"]].map(([key, label]) => (
                  <button key={key} type="button" onClick={() => setForm({ ...form, format: key })} className={cn("py-2 rounded-lg text-sm font-medium border transition-colors", form.format === key ? "bg-primary-600 text-white border-primary-600" : "bg-white border-gray-300 text-gray-600 hover:border-primary-300")}>{label}</button>
                ))}</div>
              </div>
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => setForm({ ...form, is_active: !form.is_active })} className={cn("relative inline-flex h-6 w-11 items-center rounded-full transition-colors", form.is_active ? "bg-primary-600" : "bg-gray-300")}><span className={cn("inline-block h-4 w-4 transform rounded-full bg-white transition-transform", form.is_active ? "translate-x-6" : "translate-x-1")} /></button>
                <span className="text-sm text-gray-700">{form.is_active ? "Faol" : "Nofaol"}</span>
              </div>
              <div className="flex gap-3 pt-2"><Button type="submit" loading={saveMutation.isPending} className="flex-1">Saqlash</Button><Button type="button" variant="secondary" className="flex-1" onClick={closeForm}>Bekor qilish</Button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
