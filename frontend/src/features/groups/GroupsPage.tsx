import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Eye, Pencil, Trash2, FolderPlus, X, Building2, Users2 } from "lucide-react";
import { api } from "@/api/axios";
import toast from "react-hot-toast";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { useBranchStore } from "@/store/branchStore";
import { DataTable, Button, Kbd, SegmentedTabs, FilterPopover, ClearIcon, type Column, type MenuItem } from "@/components/ui";

interface Group { id: number; name: string; branch_name: string; course_name: string | null; teacher_name: string | null; monthly_fee: number; capacity: number; student_count: number; status: string; start_date: string | null; room: string; }
interface Branch { id: number; name: string; }
interface Course { id: number; name: string; }
interface Teacher { id: number; user: number; full_name: string; }

const STATUS_COLORS: Record<string, string> = { PLANNED: "bg-blue-100 text-blue-700", ACTIVE: "bg-green-100 text-green-700", PAUSED: "bg-yellow-100 text-yellow-700", COMPLETED: "bg-gray-100 text-gray-600", ARCHIVED: "bg-gray-100 text-gray-500" };
const STATUS_LABELS: Record<string, string> = { PLANNED: "Rejalashtirilgan", ACTIVE: "Faol", PAUSED: "To'xtatilgan", COMPLETED: "Tugatilgan", ARCHIVED: "Arxiv" };
const STATUS_DOTS: Record<string, string> = { PLANNED: "#2563eb", ACTIVE: "#16a34a", PAUSED: "#ca8a04", COMPLETED: "#6b7280", ARCHIVED: "#9ca3af" };
const money = (n: number) => new Intl.NumberFormat("uz-UZ").format(n);

export default function GroupsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { activeBranch } = useBranchStore();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState(activeBranch);
  const [teacherFilter, setTeacherFilter] = useState("");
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
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Group | null>(null);
  const [form, setForm] = useState({ name: "", branch: "", course: "", teacher: "", monthly_fee: "", capacity: "20", status: "ACTIVE", room: "", start_date: "" });

  const { data = [], isLoading } = useQuery<Group[]>({
    queryKey: ["groups", search, statusFilter, branchFilter, teacherFilter],
    queryFn: () => { const params = new URLSearchParams({ search, status: statusFilter, page_size: "100" }); if (branchFilter) params.set("branch", branchFilter); if (teacherFilter) params.set("teacher", teacherFilter); return api.get(`/groups/?${params}`).then((r) => r.data.results ?? r.data); },
  });
  const { data: branches = [] } = useQuery<Branch[]>({ queryKey: ["branches-list"], queryFn: () => api.get("/branches/").then((r) => r.data.results ?? r.data) });
  const { data: courses = [] } = useQuery<Course[]>({ queryKey: ["courses-list"], queryFn: () => api.get("/courses/").then((r) => r.data.results ?? r.data) });
  const { data: teachers = [] } = useQuery<Teacher[]>({ queryKey: ["teachers-list"], queryFn: () => api.get("/employees/?role=TEACHER&status=ACTIVE&page_size=100").then((r) => r.data.results ?? r.data) });

  const saveMutation = useMutation({
    mutationFn: (payload: object) => (editing ? api.patch(`/groups/${editing.id}/`, payload) : api.post("/groups/", payload)),
    onSuccess: () => { toast.success(editing ? "Guruh yangilandi" : "Guruh qo'shildi"); qc.invalidateQueries({ queryKey: ["groups"] }); closeForm(); },
    onError: () => toast.error("Xatolik yuz berdi"),
  });
  const deleteMutation = useMutation({ mutationFn: (id: number) => api.delete(`/groups/${id}/`), onSuccess: () => { toast.success("Guruh o'chirildi"); qc.invalidateQueries({ queryKey: ["groups"] }); } });

  function openEdit(g: Group) { setEditing(g); setForm({ name: g.name, branch: "", course: "", teacher: "", monthly_fee: String(g.monthly_fee), capacity: String(g.capacity), status: g.status, room: g.room, start_date: g.start_date || "" }); setShowForm(true); }
  function closeForm() { setEditing(null); setShowForm(false); setForm({ name: "", branch: "", course: "", teacher: "", monthly_fee: "", capacity: "20", status: "ACTIVE", room: "", start_date: "" }); }
  function handleSubmit(e: React.FormEvent) { e.preventDefault(); const payload: Record<string, unknown> = { ...form, monthly_fee: Number(form.monthly_fee), capacity: Number(form.capacity) }; if (!form.course) delete payload.course; if (!form.branch) delete payload.branch; if (!form.teacher) delete payload.teacher; saveMutation.mutate(payload); }

  const columns: Column<Group>[] = [
    { key: "name", header: "Guruh", alwaysVisible: true, sortValue: (g) => g.name.toLowerCase(), exportValue: (g) => g.name, cell: (g) => (<div><p className="font-medium text-gray-900">{g.name}</p><p className="text-xs text-gray-400">{g.course_name || "Kurs ko'rsatilmagan"}</p></div>) },
    { key: "teacher", header: "Tarbiyachi", sortValue: (g) => g.teacher_name ?? "", exportValue: (g) => g.teacher_name ?? "", cell: (g) => <span className="text-gray-600">{g.teacher_name || "—"}</span> },
    { key: "branch", header: "Filial", defaultHidden: true, sortValue: (g) => g.branch_name, exportValue: (g) => g.branch_name, cell: (g) => <span className="text-gray-500 text-xs">{g.branch_name}</span> },
    { key: "students", header: "Bolalar", align: "center", sortValue: (g) => g.student_count, exportValue: (g) => `${g.student_count}/${g.capacity}`, cell: (g) => <span><span className="font-medium text-gray-900">{g.student_count}</span><span className="text-gray-400">/{g.capacity}</span></span> },
    { key: "fee", header: "Oylik to'lov", align: "right", sortValue: (g) => g.monthly_fee, exportValue: (g) => g.monthly_fee, cell: (g) => <span className="text-gray-700">{money(g.monthly_fee)} so'm</span> },
    { key: "status", header: "Holat", align: "center", sortValue: (g) => g.status, filterType: "select", filterValue: (g) => g.status, filterDisabled: !!statusFilter, filterOptions: Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label, dot: STATUS_DOTS[value] })), exportValue: (g) => STATUS_LABELS[g.status] ?? g.status, cell: (g) => <span className={`px-2 py-1 rounded-full text-xs font-medium ${STATUS_COLORS[g.status] ?? "bg-gray-100 text-gray-500"}`}>{STATUS_LABELS[g.status] ?? g.status}</span> },
  ];
  const rowMenu = (g: Group): MenuItem[] => [
    { id: "open", label: "Guruhni ochish", icon: <Eye className="w-4 h-4" />, shortcut: "↵", onSelect: () => navigate(`/groups/${g.id}`) },
    { id: "edit", label: "Tahrirlash", icon: <Pencil className="w-4 h-4" />, shortcut: "E", onSelect: () => openEdit(g) },
    { separator: true },
    { id: "del", label: "O'chirish", icon: <Trash2 className="w-4 h-4" />, danger: true, onSelect: () => { if (confirm(`"${g.name}" guruhi o'chirilsinmi?`)) deleteMutation.mutate(g.id); } },
  ];

  return (
    <div className="p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div><h1 className="text-2xl font-bold text-gray-900 tracking-tight">Guruhlar</h1><p className="text-gray-500 text-sm mt-0.5">{data.length} ta guruh</p></div>
        <Button onClick={() => setShowForm(true)} icon={<FolderPlus className="w-4 h-4" />}>Guruh qo'shish</Button>
      </div>

      {/* Aktiv filtr chiplari */}
      {(branchFilter || teacherFilter) && (
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          <span className="text-xs text-gray-400">Filtrlar:</span>
          {branchFilter && <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-primary-50 border border-primary-100 text-primary-700 text-xs">Filial: {branches.find((b) => String(b.id) === branchFilter)?.name ?? branchFilter}<button onClick={() => setBranchFilter("")} className="hover:text-primary-900"><X className="w-3 h-3" /></button></span>}
          {teacherFilter && <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-primary-50 border border-primary-100 text-primary-700 text-xs">Tarbiyachi: {teachers.find((t) => String(t.user) === teacherFilter)?.full_name ?? teacherFilter}<button onClick={() => setTeacherFilter("")} className="hover:text-primary-900"><X className="w-3 h-3" /></button></span>}
          <button onClick={() => { setBranchFilter(""); setTeacherFilter(""); }} className="text-xs text-gray-400 hover:text-rose-600 ml-1 inline-flex items-center gap-1"><ClearIcon className="w-3.5 h-3.5" /> Tozalash</button>
        </div>
      )}

      <DataTable<Group>
        rows={data} columns={columns} getId={(g) => g.id} storageKey="groups" loading={isLoading}
        onRowClick={(g) => navigate(`/groups/${g.id}`)} onEditRow={openEdit} rowMenu={rowMenu} exportName="guruhlar"
        emptyState={<div className="text-center py-12 text-gray-400"><FolderPlus className="w-8 h-8 mx-auto mb-2 opacity-50" /><p className="text-sm">Guruh topilmadi</p></div>}
        toolbarLeft={
          <div className="flex items-center gap-2 flex-1 min-w-0 flex-wrap">
            {/* Kengaytirilgan filtr — qidiruvning chap tomonida */}
            <FilterPopover activeCount={(branchFilter ? 1 : 0) + (teacherFilter ? 1 : 0)} onReset={() => { setBranchFilter(""); setTeacherFilter(""); }}>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 flex items-center gap-1.5"><Building2 className="w-3.5 h-3.5 text-gray-400" /> Filial</label>
                <SearchableSelect value={branchFilter} onChange={setBranchFilter} emptyLabel="Barcha filiallar" placeholder="Barcha filiallar" options={branches.map((b) => ({ value: String(b.id), label: b.name }))} />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-500 mb-1 flex items-center gap-1.5"><Users2 className="w-3.5 h-3.5 text-gray-400" /> Tarbiyachi</label>
                <SearchableSelect value={teacherFilter} onChange={setTeacherFilter} emptyLabel="Barcha tarbiyachilar" placeholder="Barcha tarbiyachilar" options={teachers.map((t) => ({ value: String(t.user), label: t.full_name }))} />
              </div>
            </FilterPopover>
            {/* Qidiruv */}
            <div className="relative w-full sm:w-64 shrink-0"><input data-search ref={searchInputRef} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Guruh nomi…" className="w-full h-9 pl-3 pr-9 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500" /><Kbd className="absolute right-2 top-1/2 -translate-y-1/2">/</Kbd></div>
            {/* Ajratuvchi */}
            <div className="w-px h-6 bg-gray-200 shrink-0 hidden md:block" />
            {/* Holat — segmented */}
            <SegmentedTabs value={statusFilter} onChange={setStatusFilter} options={[{ key: "", label: "Barchasi" }, ...Object.entries(STATUS_LABELS).map(([key, label]) => ({ key, label }))]} />
          </div>
        }
      />

      {showForm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b"><h2 className="font-semibold text-gray-900">{editing ? "Guruhni tahrirlash" : "Yangi guruh"}</h2><button onClick={closeForm} className="text-gray-400 hover:text-gray-600 text-xl">✕</button></div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Nomi *</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Filial *</label><SearchableSelect variant="filled" value={form.branch} onChange={(v) => setForm({ ...form, branch: v })} placeholder="Tanlang" emptyLabel="— Tanlang —" options={branches.map((b) => ({ value: String(b.id), label: b.name }))} /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Kurs</label><SearchableSelect variant="filled" value={form.course} onChange={(v) => setForm({ ...form, course: v })} placeholder="Tanlang" emptyLabel="— Tanlang —" options={courses.map((c) => ({ value: String(c.id), label: c.name }))} /></div>
              </div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1">Tarbiyachi</label><SearchableSelect variant="filled" value={form.teacher} onChange={(v) => setForm({ ...form, teacher: v })} placeholder="— Tanlang —" emptyLabel="— Tanlang —" options={teachers.map((t) => ({ value: String(t.user), label: t.full_name }))} /></div>
              <div className="grid grid-cols-3 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Oylik to'lov</label><input type="number" value={form.monthly_fee} onChange={(e) => setForm({ ...form, monthly_fee: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Sig'im</label><input type="number" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Holat</label><SearchableSelect variant="filled" allowEmpty={false} value={form.status} onChange={(v) => setForm({ ...form, status: v })} options={Object.entries(STATUS_LABELS).map(([k, v]) => ({ value: k, label: v }))} /></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Xona</label><input value={form.room} onChange={(e) => setForm({ ...form, room: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Boshlanish sanasi</label><input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/30" /></div>
              </div>
              <div className="flex gap-3 pt-2"><Button type="submit" loading={saveMutation.isPending} className="flex-1">Saqlash</Button><Button type="button" variant="secondary" className="flex-1" onClick={closeForm}>Bekor qilish</Button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
