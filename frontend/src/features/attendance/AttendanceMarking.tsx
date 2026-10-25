/**
 * Davomat kiritish — professional UI/UX.
 *
 * Oqim:
 *  1) Guruh + sana tanlash
 *  2) Bolalar ro'yxati: har biri uchun holat (default — "Keldi")
 *     - Mavjud davomat avtomatik yuklanadi (tahrirlash rejimi)
 *     - Qidiruv, ommaviy belgilash, sabab chiplari
 *     - Jonli progress va statistika
 *  3) Saqlash → tasdiq ekrani
 */

import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { useAuthStore } from "@/store/authStore";
import { PhoneLink } from "@/components/ui";
import { extractApiError } from "./statusConfig";

// §12.2 — 9 ta davomat statusi
type AttendanceStatus =
  | "PRESENT" | "LATE" | "EARLY_LEAVE" | "NOT_PICKED_UP"
  | "ABSENT" | "UNEXCUSED" | "EXCUSED" | "SICK" | "ON_VACATION"
  | "CANCELED" | "MOVED";

interface Student {
  id: number;
  full_name: string;
  phone?: string;
  gender?: string;
  status?: string;
}

interface Group {
  id: number;
  name: string;
  branch_name: string;
  course_name: string | null;
  student_count: number;
  schedules?: { weekday: number; weekday_display?: string; start_time: string; end_time: string; room?: string }[];
}

interface ExistingRecord {
  id: number;
  student: number;
  status: AttendanceStatus;
  reason: string;
}

interface MarkRecord {
  status: AttendanceStatus;
  reason: string;
}

const STATUS_CONFIG: Record<
  AttendanceStatus,
  { label: string; short: string; icon: string; solid: string; soft: string; ring: string; dot: string; text: string }
> = {
  PRESENT:       { label: "Keldi",               short: "Keldi",   icon: "✓", solid: "bg-emerald-500", soft: "bg-emerald-50 text-emerald-700", ring: "ring-emerald-500", dot: "bg-emerald-500", text: "text-emerald-600" },
  LATE:          { label: "Kechikdi",            short: "Kech",    icon: "◷", solid: "bg-amber-500",   soft: "bg-amber-50 text-amber-700",     ring: "ring-amber-500",   dot: "bg-amber-500",   text: "text-amber-600" },
  EARLY_LEAVE:   { label: "Erta ketdi",          short: "Erta",    icon: "🚪", solid: "bg-sky-500",    soft: "bg-sky-50 text-sky-700",         ring: "ring-sky-500",     dot: "bg-sky-500",     text: "text-sky-600" },
  NOT_PICKED_UP: { label: "Olib ketilmagan",     short: "Kutmoqda",icon: "⏳", solid: "bg-orange-500", soft: "bg-orange-50 text-orange-700",   ring: "ring-orange-500",  dot: "bg-orange-500",  text: "text-orange-600" },
  ABSENT:        { label: "Kelmadi",             short: "Yo'q",    icon: "✕", solid: "bg-rose-500",    soft: "bg-rose-50 text-rose-700",       ring: "ring-rose-500",    dot: "bg-rose-500",    text: "text-rose-600" },
  UNEXCUSED:     { label: "Uzrsiz",              short: "Uzrsiz",  icon: "⚠", solid: "bg-red-600",     soft: "bg-red-100 text-red-800",        ring: "ring-red-600",     dot: "bg-red-600",     text: "text-red-700" },
  EXCUSED:       { label: "Sababli",             short: "Sabab",   icon: "≈", solid: "bg-blue-500",    soft: "bg-blue-50 text-blue-700",       ring: "ring-blue-500",    dot: "bg-blue-500",    text: "text-blue-600" },
  SICK:          { label: "Kasal",               short: "Kasal",   icon: "🤒", solid: "bg-purple-500", soft: "bg-purple-50 text-purple-700",   ring: "ring-purple-500",  dot: "bg-purple-500",  text: "text-purple-600" },
  ON_VACATION:   { label: "Ta'tilda",            short: "Ta'til",  icon: "🌴", solid: "bg-teal-500",   soft: "bg-teal-50 text-teal-700",       ring: "ring-teal-500",    dot: "bg-teal-500",    text: "text-teal-600" },
  CANCELED:      { label: "Bekor qilindi",       short: "Bekor",   icon: "⊘", solid: "bg-slate-500",  soft: "bg-slate-100 text-slate-700",    ring: "ring-slate-500",   dot: "bg-slate-500",   text: "text-slate-600" },
  MOVED:         { label: "Ko'chirildi",         short: "Ko'ch.",  icon: "⇄", solid: "bg-indigo-500", soft: "bg-indigo-50 text-indigo-700",   ring: "ring-indigo-500",  dot: "bg-indigo-500",  text: "text-indigo-600" },
};

// Kelgan / kelmagan bloklari bo'yicha tartib (§12.2)
const STATUS_ORDER: AttendanceStatus[] = [
  "PRESENT", "LATE", "EARLY_LEAVE", "NOT_PICKED_UP",
  "ABSENT", "UNEXCUSED", "EXCUSED", "SICK", "ON_VACATION",
  "CANCELED", "MOVED",
];

// "Kelgan" deb hisoblanadiganlar — backend PRESENT_STATUSES bilan bir xil
const PRESENT_STATUSES: AttendanceStatus[] = ["PRESENT", "LATE", "EARLY_LEAVE", "NOT_PICKED_UP"];

const REASON_CHIPS: Partial<Record<AttendanceStatus, string[]>> = {
  ABSENT:      ["Sababsiz", "Kasal", "Oilaviy"],
  UNEXCUSED:   ["Sababsiz", "Bog'lanmadi"],
  EXCUSED:     ["Kasallik", "Safar", "Ruxsat olingan"],
  LATE:        ["Transport", "Uyqu", "Boshqa ish"],
  SICK:        ["Isitma", "Shamollash", "Shifokor tavsiyasi"],
  ON_VACATION: ["Oilaviy ta'til", "Safar"],
  EARLY_LEAVE: ["Ota-ona olib ketdi", "Shifokorga"],
};

// Sabab majburiy bo'lgan statuslar (backend REASON_REQUIRED_STATUSES bilan bir xil)
const REASON_REQUIRED: AttendanceStatus[] = ["EXCUSED", "LATE", "SICK", "ON_VACATION"];

const WEEKDAYS = ["", "Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];

function toISO(d: Date) {
  return d.toISOString().split("T")[0];
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function avatarColor(id: number) {
  const colors = [
    "bg-blue-100 text-blue-700",
    "bg-purple-100 text-purple-700",
    "bg-teal-100 text-teal-700",
    "bg-orange-100 text-orange-700",
    "bg-pink-100 text-pink-700",
    "bg-indigo-100 text-indigo-700",
  ];
  return colors[id % colors.length];
}

function humanDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("uz-UZ", { weekday: "long", day: "numeric", month: "long" });
}

export default function AttendanceMarking() {
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const qc = useQueryClient();

  const isTeacher = user?.role === "TEACHER" || user?.role === "ASSISTANT_TEACHER";
  const today = toISO(new Date());

  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [lessonDate, setLessonDate] = useState(() => searchParams.get("date") ?? today);
  const [records, setRecords] = useState<Map<number, MarkRecord>>(new Map());
  const [search, setSearch] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [touched, setTouched] = useState(false);

  // URL'dan ?group= / ?date= o'qish
  useEffect(() => {
    const g = searchParams.get("group");
    if (g) setSelectedGroupId(Number(g));
    const d = searchParams.get("date");
    if (d) setLessonDate(d);
  }, [searchParams]);

  // Tarbiyachining / adminning guruhlari
  const { data: groups = [], isLoading: groupsLoading } = useQuery<Group[]>({
    queryKey: ["teacher-my-groups"],
    queryFn: () =>
      isTeacher
        ? api.get("/teacher/groups/").then((r) => r.data)
        : api.get("/groups/?status=ACTIVE&page_size=100").then((r) => r.data.results ?? r.data),
  });

  const selectedGroup = groups.find((g) => g.id === selectedGroupId);

  // Tanlangan guruh bolalari
  const { data: students = [], isLoading: studentsLoading } = useQuery<Student[]>({
    queryKey: ["group-students", selectedGroupId],
    queryFn: () =>
      isTeacher
        ? api.get(`/teacher/groups/${selectedGroupId}/students/`).then((r) => r.data)
        : api.get(`/students/?group=${selectedGroupId}&status=ACTIVE&page_size=100`).then((r) => r.data.results ?? r.data),
    enabled: !!selectedGroupId,
  });

  // Shu sana uchun mavjud davomat (tahrirlash rejimi)
  const { data: existing = [], isFetching: existingLoading } = useQuery<ExistingRecord[]>({
    queryKey: ["attendance-existing", selectedGroupId, lessonDate],
    queryFn: () =>
      api
        .get(`/attendance/?group=${selectedGroupId}&lesson_date=${lessonDate}&page_size=200`)
        .then((r) => r.data.results ?? r.data),
    enabled: !!selectedGroupId,
  });

  const existingMap = useMemo(() => {
    const m = new Map<number, ExistingRecord>();
    existing.forEach((r) => m.set(r.student, r));
    return m;
  }, [existing]);

  const isEditMode = existing.length > 0;

  // Default holat: hammasi "Keldi", mavjud yozuvlar ustidan yoziladi
  useEffect(() => {
    if (!students.length) return;
    const next = new Map<number, MarkRecord>();
    students.forEach((s) => {
      const ex = existingMap.get(s.id);
      next.set(s.id, ex ? { status: ex.status, reason: ex.reason ?? "" } : { status: "PRESENT", reason: "" });
    });
    setRecords(next);
    setTouched(false);
  }, [students, existingMap]);

  const submitMutation = useMutation({
    mutationFn: (payload: { group_id: number; lesson_date: string; records: { student_id: number; status: AttendanceStatus; reason: string }[] }) =>
      api.post("/attendance/bulk-create/", payload),
    onSuccess: (res) => {
      toast.success(`Davomat saqlandi — ${res.data.created} ta yozuv`);
      qc.invalidateQueries({ queryKey: ["attendance"] });
      qc.invalidateQueries({ queryKey: ["attendance-existing"] });
      qc.invalidateQueries({ queryKey: ["teacher-dashboard"] });
      setSubmitted(true);
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  function setStatus(studentId: number, status: AttendanceStatus) {
    setTouched(true);
    setRecords((prev) => {
      const next = new Map(prev);
      const cur = next.get(studentId);
      // "Keldi"ga o'tsa sababni tozalaymiz; sabab oladigan statuslarda saqlaymiz
      const keepReason = status === "ABSENT" || status === "EXCUSED" || status === "LATE";
      next.set(studentId, { status, reason: keepReason ? cur?.reason ?? "" : "" });
      return next;
    });
  }

  function setReason(studentId: number, reason: string) {
    setTouched(true);
    setRecords((prev) => {
      const next = new Map(prev);
      const cur = next.get(studentId);
      if (cur) next.set(studentId, { ...cur, reason });
      return next;
    });
  }

  function markAll(status: AttendanceStatus) {
    setTouched(true);
    const next = new Map<number, MarkRecord>();
    students.forEach((s) => next.set(s.id, { status, reason: "" }));
    setRecords(next);
  }

  function handleSubmit() {
    if (!selectedGroupId) return;
    const recordsList = students.map((s) => {
      const r = records.get(s.id);
      return { student_id: s.id, status: r?.status ?? ("PRESENT" as AttendanceStatus), reason: r?.reason ?? "" };
    });

    // Sabab majburiyligi (EXCUSED/LATE) — backend bilan mos
    const missing = recordsList.find(
      (r) => REASON_REQUIRED.includes(r.status) && !r.reason.trim()
    );
    if (missing) {
      const st = students.find((s) => s.id === missing.student_id);
      const label = STATUS_CONFIG[missing.status].label;
      toast.error(`${st?.full_name ?? "Bola"} — "${label}" uchun sabab kiriting`);
      return;
    }

    submitMutation.mutate({ group_id: selectedGroupId, lesson_date: lessonDate, records: recordsList });
  }

  function resetToList() {
    setSelectedGroupId(null);
    setRecords(new Map());
    setSearch("");
    setSubmitted(false);
    setTouched(false);
  }

  // Statistika
  const counts = useMemo(() => {
    const c = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0])) as Record<AttendanceStatus, number>;
    students.forEach((s) => {
      const st = records.get(s.id)?.status ?? "PRESENT";
      c[st]++;
    });
    return c;
  }, [records, students]);

  const total = students.length;
  // "Kelgan" statuslar bo'yicha davomat foizi (backend bilan bir xil mantiq)
  const attendedCount = PRESENT_STATUSES.reduce((sum, s) => sum + counts[s], 0);
  const presentRate = total > 0 ? Math.round((attendedCount / total) * 100) : 0;

  const filteredStudents = useMemo(() => {
    if (!search.trim()) return students;
    const q = search.toLowerCase();
    return students.filter((s) => s.full_name.toLowerCase().includes(q) || (s.phone ?? "").includes(q));
  }, [students, search]);

  // ============ TASDIQ EKRANI ============
  if (submitted) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-emerald-50 to-gray-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-20 h-20 rounded-full bg-emerald-500 flex items-center justify-center mb-5 shadow-lg shadow-emerald-200">
          <span className="text-white text-4xl">✓</span>
        </div>
        <h2 className="text-2xl font-bold text-gray-900 mb-1">Davomat saqlandi</h2>
        <p className="text-gray-500 mb-5">{selectedGroup?.name} · {humanDate(lessonDate)}</p>

        <div className="flex gap-2 mb-7 flex-wrap justify-center">
          {STATUS_ORDER.map((s) => (
            counts[s] > 0 && (
              <span key={s} className={`px-3 py-1.5 rounded-full text-sm font-medium ${STATUS_CONFIG[s].soft}`}>
                {STATUS_CONFIG[s].icon} {counts[s]} {STATUS_CONFIG[s].label}
              </span>
            )
          ))}
        </div>

        <div className="flex gap-3">
          <button
            onClick={resetToList}
            className="bg-blue-600 text-white px-6 py-2.5 rounded-xl font-medium hover:bg-blue-700 transition-colors"
          >
            Boshqa guruh
          </button>
          <button
            onClick={() => navigate("/attendance")}
            className="border border-gray-300 bg-white text-gray-700 px-6 py-2.5 rounded-xl font-medium hover:bg-gray-50 transition-colors"
          >
            Davomat tarixi
          </button>
        </div>
      </div>
    );
  }

  // ============ 1-QADAM: GURUH + SANA ============
  if (!selectedGroupId) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="bg-white border-b px-4 md:px-6 py-4">
          <h1 className="text-xl font-bold text-gray-900">Davomat kiritish</h1>
          <p className="text-gray-500 text-sm mt-0.5">Guruh va sanani tanlang</p>
        </div>

        <div className="max-w-2xl mx-auto p-4 md:p-6">
          {/* Sana */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 mb-5 shadow-sm">
            <label className="block text-sm font-medium text-gray-700 mb-2">Dars sanasi</label>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={lessonDate}
                max={today}
                onChange={(e) => setLessonDate(e.target.value)}
                className="flex-1 border border-gray-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {lessonDate !== today && (
                <button
                  onClick={() => setLessonDate(today)}
                  className="px-3 py-3 text-xs font-medium text-blue-600 hover:bg-blue-50 rounded-xl whitespace-nowrap"
                >
                  Bugun
                </button>
              )}
            </div>
            <p className="text-xs text-gray-400 mt-2 capitalize">{humanDate(lessonDate)}</p>
          </div>

          {/* Guruhlar */}
          <label className="block text-sm font-medium text-gray-700 mb-2">Guruh</label>
          {groupsLoading ? (
            <div className="space-y-2">
              {[...Array(3)].map((_, i) => <div key={i} className="h-20 bg-white rounded-2xl border animate-pulse" />)}
            </div>
          ) : groups.length === 0 ? (
            <div className="bg-white rounded-2xl border p-10 text-center text-gray-400">
              <p className="text-3xl mb-2">👥</p>
              <p className="font-medium text-gray-600">Guruh topilmadi</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {groups.map((g) => (
                <button
                  key={g.id}
                  onClick={() => setSelectedGroupId(g.id)}
                  className="w-full text-left bg-white border border-gray-200 hover:border-blue-400 hover:shadow-md rounded-2xl p-4 transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                      {g.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900 truncate">{g.name}</p>
                      <p className="text-xs text-gray-400 mt-0.5 truncate">
                        {g.course_name ? `${g.course_name} · ` : ""}{g.branch_name} · {g.student_count} bola
                      </p>
                      {g.schedules && g.schedules.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {g.schedules.map((s, i) => (
                            <span key={i} className="text-[10px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded">
                              {s.weekday_display?.slice(0, 2) ?? WEEKDAYS[s.weekday]} {s.start_time.slice(0, 5)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="text-gray-300 group-hover:text-blue-500 text-xl shrink-0">›</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============ 2-QADAM: DAVOMAT BELGILASH ============
  return (
    <div className="min-h-screen bg-gray-50 pb-32">
      {/* Sticky header */}
      <div className="bg-white border-b sticky top-0 z-20 shadow-sm">
        <div className="px-4 py-3 max-w-3xl mx-auto">
          <div className="flex items-center gap-3">
            <button
              onClick={resetToList}
              className="text-gray-400 hover:text-gray-700 text-sm font-medium flex items-center gap-1"
            >
              <span className="text-lg">‹</span> Orqaga
            </button>
            <div className="flex-1 min-w-0 text-center">
              <p className="font-bold text-gray-900 text-sm truncate">{selectedGroup?.name}</p>
              <p className="text-xs text-gray-400">{total} bola</p>
            </div>
            <input
              type="date"
              value={lessonDate}
              max={today}
              onChange={(e) => setLessonDate(e.target.value)}
              className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-600"
            />
          </div>

          {/* Edit mode banner */}
          {isEditMode && !existingLoading && (
            <div className="mt-2 flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 text-xs text-amber-700">
              <span>✎</span>
              <span>Bu sana uchun davomat allaqachon kiritilgan — tahrirlamoqdasiz</span>
            </div>
          )}

          {/* Progress bar */}
          {total > 0 && (
            <div className="mt-3">
              <div className="flex h-2 rounded-full overflow-hidden bg-gray-100">
                {STATUS_ORDER.map((s) =>
                  counts[s] > 0 ? (
                    <div
                      key={s}
                      className={STATUS_CONFIG[s].solid}
                      style={{ width: `${(counts[s] / total) * 100}%` }}
                      title={`${STATUS_CONFIG[s].label}: ${counts[s]}`}
                    />
                  ) : null
                )}
              </div>
              <div className="flex items-center justify-between mt-1.5 text-xs">
                <div className="flex gap-2.5">
                  {STATUS_ORDER.map((s) =>
                    counts[s] > 0 ? (
                      <span key={s} className={`flex items-center gap-1 font-medium ${STATUS_CONFIG[s].text}`}>
                        <span className={`w-2 h-2 rounded-full ${STATUS_CONFIG[s].dot}`} />
                        {counts[s]}
                      </span>
                    ) : null
                  )}
                </div>
                <span className={`font-semibold ${presentRate >= 75 ? "text-emerald-600" : "text-rose-600"}`}>
                  {presentRate}% davomat
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4">
        {/* Bulk actions + search */}
        <div className="py-3 space-y-2.5">
          <div className="flex gap-2">
            <button
              onClick={() => markAll("PRESENT")}
              className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-medium py-2.5 rounded-xl transition-colors"
            >
              ✓ Hammasi keldi
            </button>
            <button
              onClick={() => markAll("ABSENT")}
              className="px-4 bg-white border border-gray-200 hover:border-rose-300 hover:text-rose-600 text-gray-600 text-sm font-medium py-2.5 rounded-xl transition-colors"
            >
              Hammasi yo'q
            </button>
          </div>

          {total > 6 && (
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">🔍</span>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Bolani qidirish..."
                className="w-full bg-white border border-gray-200 rounded-xl pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}
        </div>

        {/* Bolalar */}
        {(studentsLoading || existingLoading) && total === 0 ? (
          <div className="space-y-2">
            {[...Array(6)].map((_, i) => <div key={i} className="h-24 bg-white rounded-2xl border animate-pulse" />)}
          </div>
        ) : total === 0 ? (
          <div className="bg-white rounded-2xl border p-12 text-center text-gray-400">
            <p className="text-3xl mb-2">👥</p>
            <p className="font-medium text-gray-600">Bu guruhda faol bola yo'q</p>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="text-center py-10 text-gray-400 text-sm">"{search}" bo'yicha hech narsa topilmadi</div>
        ) : (
          <div className="space-y-2">
            {filteredStudents.map((student) => {
              const rec = records.get(student.id);
              const cur: AttendanceStatus = rec?.status ?? "PRESENT";
              const needsReason = cur !== "PRESENT"; // "Keldi"dan boshqasida izoh maydoni
              const reasonRequired = REASON_REQUIRED.includes(cur);
              return (
                <div key={student.id} className="bg-white rounded-2xl border border-gray-200 p-3">
                  <div className="flex items-center gap-3">
                    {/* Avatar */}
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${avatarColor(student.id)}`}>
                      {initials(student.full_name)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900 text-sm leading-tight truncate">{student.full_name}</p>
                      {student.phone && <div className="text-xs mt-0.5"><PhoneLink phone={student.phone} /></div>}
                    </div>
                    {/* Current status pill */}
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${STATUS_CONFIG[cur].soft}`}>
                      {STATUS_CONFIG[cur].icon} {STATUS_CONFIG[cur].short}
                    </span>
                  </div>

                  {/* Segment control — 9 status, 3 ustun (§12.2) */}
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 mt-3 bg-gray-50 p-1 rounded-xl">
                    {STATUS_ORDER.map((s) => {
                      const active = cur === s;
                      const cfg = STATUS_CONFIG[s];
                      return (
                        <button
                          key={s}
                          onClick={() => setStatus(student.id, s)}
                          className={`py-2 rounded-lg text-xs font-semibold transition-all ${
                            active ? `${cfg.solid} text-white shadow-sm` : "text-gray-500 hover:bg-white"
                          }`}
                        >
                          <span className="block leading-none">{cfg.icon}</span>
                          <span className="block leading-none mt-1 text-[10px]">{cfg.short}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Sabab */}
                  {needsReason && (
                    <div className="mt-2.5">
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {(REASON_CHIPS[cur] ?? []).map((chip) => (
                          <button
                            key={chip}
                            onClick={() => setReason(student.id, chip)}
                            className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                              rec?.reason === chip
                                ? "bg-gray-800 text-white border-gray-800"
                                : "bg-white text-gray-500 border-gray-200 hover:border-gray-400"
                            }`}
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        placeholder={reasonRequired ? "Sabab (majburiy)..." : "Izoh (ixtiyoriy)..."}
                        value={rec?.reason ?? ""}
                        onChange={(e) => setReason(student.id, e.target.value)}
                        className={`w-full border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-blue-400 ${
                          reasonRequired && !rec?.reason?.trim() ? "border-red-300 bg-red-50/40" : "border-gray-200"
                        }`}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sticky footer submit */}
      {total > 0 && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t shadow-[0_-4px_12px_rgba(0,0,0,0.04)] z-20">
          <div className="max-w-3xl mx-auto px-4 py-3">
            <button
              onClick={handleSubmit}
              disabled={submitMutation.isPending}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold py-3.5 rounded-xl transition-colors text-sm flex items-center justify-center gap-2"
            >
              {submitMutation.isPending ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Saqlanmoqda...
                </>
              ) : (
                <>
                  {isEditMode ? "O'zgarishlarni saqlash" : "Davomatni saqlash"}
                  <span className="bg-white/20 px-2 py-0.5 rounded-md text-xs">
                    {attendedCount}/{total} keldi
                  </span>
                </>
              )}
            </button>
            {counts.ABSENT + counts.UNEXCUSED > 0 && (
              <p className="text-center text-xs text-gray-400 mt-1.5">
                {counts.ABSENT + counts.UNEXCUSED} ta bola kelmadi — ota-onalar xabardor qilinadi
              </p>
            )}
            {touched && !isEditMode && (
              <p className="text-center text-[11px] text-gray-300 mt-1">Belgilanmaganlar avtomatik "Keldi" deb saqlanadi</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}