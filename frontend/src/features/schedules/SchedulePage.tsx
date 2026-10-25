import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/axios";
import toast from "react-hot-toast";
import { extractApiError } from "@/api/errors";

interface RoomSlot {
  room: string;
  lesson_date: string;
  start_time: string;
  end_time: string;
  group_name: string;
  teacher_name: string;
  status: string;
  topic: string;
}

interface Group {
  id: number;
  name: string;
  branch_name: string;
  schedules?: {
    weekday: number;
    weekday_display: string;
    start_time: string;
    end_time: string;
    room: string;
  }[];
}

interface Branch { id: number; name: string }

const DAY_LABELS = ["", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba", "Yakshanba"];
const DAY_SHORT  = ["", "Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"];
const MONTHS     = ["", "Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun",
  "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];

const STATUS_COLOR: Record<string, string> = {
  SCHEDULED:  "bg-blue-100 border-blue-300 text-blue-800",
  COMPLETED:  "bg-green-100 border-green-300 text-green-800",
  CANCELLED:  "bg-red-100 border-red-300 text-red-700 line-through opacity-60",
};

function toISO(d: Date) { return d.toISOString().split("T")[0]; }
function addDays(iso: string, n: number) {
  const d = new Date(iso); d.setDate(d.getDate() + n); return toISO(d);
}

function getWeekStart(d: Date) {
  const copy = new Date(d);
  const dow = copy.getDay() === 0 ? 6 : copy.getDay() - 1;
  copy.setDate(copy.getDate() - dow);
  return toISO(copy);
}

function fmt(iso: string) {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth() + 1]}`;
}

function SlotCard({ s }: { s: RoomSlot }) {
  const colorClass = STATUS_COLOR[s.status] ?? "bg-gray-100 border-gray-300 text-gray-700";
  return (
    <div className={`border rounded-md px-2 py-1.5 mb-1 text-xs ${colorClass}`}>
      <p className="font-semibold leading-tight truncate">{s.group_name}</p>
      <p className="mt-0.5 opacity-80">{s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}</p>
      {s.teacher_name && (
        <p className="opacity-60 truncate">{s.teacher_name.split(" ").slice(-1)[0]}</p>
      )}
    </div>
  );
}

export default function SchedulePage() {
  const qc = useQueryClient();
  const now = new Date();

  const [weekStart, setWeekStart] = useState(getWeekStart(now));
  const weekEnd = addDays(weekStart, 6);

  const [branchFilter, setBranchFilter] = useState("");
  const [tab, setTab] = useState<"rooms" | "generate">("rooms");

  const [genGroupId, setGenGroupId] = useState("");
  const [genMonth, setGenMonth] = useState(now.getMonth() + 1);
  const [genYear, setGenYear] = useState(now.getFullYear());

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ["branches-list"],
    queryFn: () => api.get("/branches/?page_size=100").then((r) => r.data.results ?? r.data),
  });

  const params = new URLSearchParams({
    date_from: weekStart,
    date_to: weekEnd,
    ...(branchFilter && { branch: branchFilter }),
  });

  const { data: slots = [], isLoading } = useQuery<RoomSlot[]>({
    queryKey: ["room-availability", weekStart, branchFilter],
    queryFn: () => api.get(`/schedules/room-availability/?${params}`).then((r) => r.data),
    staleTime: 60_000,
  });

  const { data: groups = [] } = useQuery<Group[]>({
    queryKey: ["groups-with-schedules"],
    queryFn: () => api.get("/groups/?status=ACTIVE&page_size=100").then((r) => r.data.results ?? r.data),
  });

  const generateMutation = useMutation({
    mutationFn: () => api.post("/schedules/generate-month/", {
      group_id: Number(genGroupId),
      month: genMonth,
      year: genYear,
    }),
    onSuccess: (res) => {
      toast.success(`${res.data.created} ta dars muvaffaqiyatli yaratildi`);
      qc.invalidateQueries({ queryKey: ["room-availability"] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  // Group by room
  const rooms = [...new Set(slots.map((s) => s.room))].sort();
  const slotMap: Record<string, Record<string, RoomSlot[]>> = {};
  slots.forEach((s) => {
    if (!slotMap[s.room]) slotMap[s.room] = {};
    if (!slotMap[s.room][s.lesson_date]) slotMap[s.room][s.lesson_date] = [];
    slotMap[s.room][s.lesson_date].push(s);
  });

  const selectedGroup = groups.find((g) => g.id === Number(genGroupId));

  const weekLabel = `${fmt(weekStart)} – ${fmt(weekEnd)}, ${new Date(weekEnd).getFullYear()}`;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Page header */}
      <div className="bg-white border-b px-6 py-4">
        <h1 className="text-xl font-bold text-gray-900">Dars Jadvali</h1>
        <p className="text-sm text-gray-500 mt-0.5">Xonalar band/bo'sh holati va oylik dars rejasi</p>
      </div>

      <div className="p-4 md:p-6">
        {/* Tabs */}
        <div className="flex gap-1 bg-gray-100 p-1 rounded-lg w-fit mb-5">
          {([
            { key: "rooms", label: "📅 Xonalar jadvali" },
            { key: "generate", label: "⚡ Oylik jadval yaratish" },
          ] as const).map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                tab === key
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* ===== XONALAR JADVALI ===== */}
        {tab === "rooms" && (
          <>
            {/* Controls bar */}
            <div className="flex flex-wrap items-center gap-3 mb-4">
              {/* Week navigation */}
              <div className="flex items-center gap-1 border border-gray-200 rounded-lg bg-white shadow-sm">
                <button
                  onClick={() => setWeekStart(addDays(weekStart, -7))}
                  className="px-3 py-2 text-gray-500 hover:text-gray-800 hover:bg-gray-50 rounded-l-lg transition-colors"
                >
                  ‹
                </button>
                <span className="px-4 py-2 text-sm font-medium text-gray-800 border-x border-gray-200 min-w-48 text-center">
                  {weekLabel}
                </span>
                <button
                  onClick={() => setWeekStart(addDays(weekStart, 7))}
                  className="px-3 py-2 text-gray-500 hover:text-gray-800 hover:bg-gray-50 rounded-r-lg transition-colors"
                >
                  ›
                </button>
              </div>
              <button
                onClick={() => setWeekStart(getWeekStart(new Date()))}
                className="px-4 py-2 text-sm border border-gray-200 rounded-lg bg-white shadow-sm hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition-colors font-medium"
              >
                Bugungi hafta
              </button>
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Barcha filiallar</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>

              {/* Legend */}
              <div className="ml-auto flex items-center gap-3 text-xs text-gray-500">
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-blue-200 border border-blue-300 inline-block" />
                  Rejalashtirilgan
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-green-200 border border-green-300 inline-block" />
                  O'tildi
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-red-100 border border-red-200 inline-block" />
                  Bekor qilindi
                </span>
              </div>
            </div>

            {/* Stats strip */}
            {slots.length > 0 && (
              <div className="flex gap-4 mb-4 text-sm text-gray-600">
                <span className="font-medium">{rooms.length} ta xona</span>
                <span>·</span>
                <span>{slots.length} ta dars</span>
                <span>·</span>
                <span className="text-blue-600">{slots.filter(s => s.status === "SCHEDULED").length} rejalashtirilgan</span>
                <span>·</span>
                <span className="text-green-600">{slots.filter(s => s.status === "COMPLETED").length} o'tildi</span>
              </div>
            )}

            {/* Grid */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px]">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider w-32">
                        Xona
                      </th>
                      {days.map((day) => {
                        const d = new Date(day);
                        const dow = d.getDay() === 0 ? 7 : d.getDay();
                        const isToday = day === toISO(new Date());
                        const isWeekend = dow >= 6;
                        return (
                          <th
                            key={day}
                            className={`text-center px-2 py-3 text-xs font-medium w-[13%] ${
                              isToday
                                ? "text-blue-700 bg-blue-50"
                                : isWeekend
                                ? "text-gray-400 bg-gray-50/50"
                                : "text-gray-600"
                            }`}
                          >
                            <p className="font-semibold">{DAY_SHORT[dow]}</p>
                            <p className={`text-base mt-0.5 ${isToday ? "font-bold" : ""}`}>{d.getDate()}</p>
                            {isToday && <p className="text-[10px] text-blue-500 font-medium">Bugun</p>}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {isLoading && (
                      <tr>
                        <td colSpan={8} className="text-center py-16 text-gray-400">
                          <div className="inline-block animate-spin w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full mb-2" />
                          <p className="text-sm">Yuklanmoqda...</p>
                        </td>
                      </tr>
                    )}
                    {!isLoading && rooms.length === 0 && (
                      <tr>
                        <td colSpan={8} className="text-center py-16">
                          <p className="text-3xl mb-3">📭</p>
                          <p className="text-gray-700 font-medium">Bu hafta darslar topilmadi</p>
                          <p className="text-xs text-gray-400 mt-1">
                            "Oylik jadval yaratish" orqali darslarni qo'shing
                          </p>
                          <button
                            onClick={() => setTab("generate")}
                            className="mt-3 text-xs text-blue-600 underline hover:no-underline"
                          >
                            Jadval yaratishga o'tish →
                          </button>
                        </td>
                      </tr>
                    )}
                    {rooms.map((room, ri) => (
                      <tr
                        key={room}
                        className={`border-b border-gray-100 ${ri % 2 === 0 ? "" : "bg-gray-50/40"}`}
                      >
                        <td className="px-4 py-2 border-r border-gray-100">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" />
                            <span className="text-sm font-medium text-gray-700 whitespace-nowrap">{room}</span>
                          </div>
                        </td>
                        {days.map((day) => {
                          const d = new Date(day);
                          const dow = d.getDay() === 0 ? 7 : d.getDay();
                          const isToday = day === toISO(new Date());
                          const isWeekend = dow >= 6;
                          const daySlots = slotMap[room]?.[day] ?? [];
                          return (
                            <td
                              key={day}
                              className={`px-1 py-1.5 align-top ${
                                isToday
                                  ? "bg-blue-50/40"
                                  : isWeekend
                                  ? "bg-gray-50/60"
                                  : ""
                              }`}
                            >
                              {daySlots.length === 0 ? (
                                <div className="h-10 flex items-center justify-center">
                                  <span className="text-gray-200 text-lg">·</span>
                                </div>
                              ) : (
                                <div>
                                  {daySlots.map((s, i) => <SlotCard key={i} s={s} />)}
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Table footer */}
              {rooms.length > 0 && (
                <div className="px-4 py-2 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
                  <p className="text-xs text-gray-400">
                    {weekLabel} · {rooms.length} xona, {slots.length} dars
                  </p>
                  <div className="flex gap-3 text-xs text-gray-400">
                    {DAY_LABELS.slice(1).map((label, i) => {
                      const day = days[i];
                      const count = slots.filter(s => s.lesson_date === day).length;
                      return count > 0 ? (
                        <span key={i}>{label.slice(0, 2)}: {count}</span>
                      ) : null;
                    })}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* ===== OYLIK JADVAL YARATISH ===== */}
        {tab === "generate" && (
          <div className="max-w-2xl">
            {/* How it works */}
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
              <p className="font-semibold text-blue-800 text-sm mb-2">Qanday ishlaydi?</p>
              <ol className="text-sm text-blue-700 space-y-1 list-decimal list-inside">
                <li>Guruh va oy tanlang</li>
                <li>Guruhning haftalik jadvaliga asoslanib, barcha kunlar uchun dars yaratiladi</li>
                <li>Masalan: Du–Ch–Ju 09:00–11:00 bo'lsa, o'sha oy ichidagi barcha shu kunlarga dars tushadi</li>
              </ol>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-5">
              {/* Group selector */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Guruh <span className="text-red-500">*</span>
                </label>
                <select
                  value={genGroupId}
                  onChange={(e) => setGenGroupId(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  <option value="">— Guruh tanlang —</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} · {g.branch_name}
                    </option>
                  ))}
                </select>

                {/* Selected group's schedule preview */}
                {selectedGroup?.schedules && selectedGroup.schedules.length > 0 && (
                  <div className="mt-3 bg-green-50 border border-green-200 rounded-lg p-3">
                    <p className="text-xs font-semibold text-green-700 mb-2">
                      {selectedGroup.name} — haftalik jadval:
                    </p>
                    <div className="space-y-1.5">
                      {selectedGroup.schedules.map((s, i) => (
                        <div key={i} className="flex items-center gap-3 text-xs text-green-700">
                          <span className="w-20 font-medium">{s.weekday_display}</span>
                          <span>{s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)}</span>
                          {s.room && (
                            <span className="bg-green-100 px-2 py-0.5 rounded text-green-600">
                              {s.room}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Month + Year */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Oy</label>
                  <select
                    value={genMonth}
                    onChange={(e) => setGenMonth(Number(e.target.value))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  >
                    {MONTHS.slice(1).map((m, i) => (
                      <option key={i + 1} value={i + 1}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">Yil</label>
                  <select
                    value={genYear}
                    onChange={(e) => setGenYear(Number(e.target.value))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  >
                    {[2025, 2026, 2027].map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                </div>
              </div>

              {/* Summary before submit */}
              {genGroupId && (
                <div className="bg-gray-50 rounded-lg px-4 py-3 text-sm text-gray-600 border border-gray-200">
                  <span className="font-medium text-gray-800">{selectedGroup?.name}</span>
                  {" "}guruhining{" "}
                  <span className="font-medium text-blue-700">
                    {MONTHS[genMonth]} {genYear}
                  </span>{" "}
                  oyidagi barcha darslar yaratiladi.
                </div>
              )}

              <button
                onClick={() => generateMutation.mutate()}
                disabled={!genGroupId || generateMutation.isPending}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-lg text-sm transition-colors"
              >
                {generateMutation.isPending
                  ? "Yaratilmoqda..."
                  : `${MONTHS[genMonth]} ${genYear} uchun darslar yaratish`}
              </button>

              {generateMutation.isSuccess && (
                <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg px-4 py-3 text-sm text-green-700">
                  <span className="text-lg">✅</span>
                  <div>
                    <p className="font-semibold">Muvaffaqiyatli yaratildi</p>
                    <p className="text-xs text-green-600 mt-0.5">
                      Natijani "Xonalar jadvali" bo'limida ko'rishingiz mumkin
                    </p>
                  </div>
                  <button
                    onClick={() => setTab("rooms")}
                    className="ml-auto text-xs underline hover:no-underline"
                  >
                    Ko'rish →
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}