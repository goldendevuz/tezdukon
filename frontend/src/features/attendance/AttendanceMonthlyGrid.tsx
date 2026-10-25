/**
 * Oylik davomat jadvali — bola × dars-kuni grid.
 * Teacher: faqat o'z guruhi, bugungi darsni 23:59 gacha tahrirlaydi.
 * Admin: barcha kunlarni correction_reason bilan tuzatadi + lock/unlock.
 */

import { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { useAuthStore } from "@/store/authStore";
import {
  MonthlyResponse, LessonDay, StudentRow, CellData, AttendanceStatus, extractApiError,
} from "./statusConfig";
import AttendanceLegend from "./components/AttendanceLegend";
import AttendanceMonthPicker from "./components/AttendanceMonthPicker";
import AttendanceStatusCell from "./components/AttendanceStatusCell";
import AttendanceStatusPicker from "./components/AttendanceStatusPicker";
import AttendanceCorrectionModal from "./components/AttendanceCorrectionModal";
import AttendanceStatsSummary from "./components/AttendanceStatsSummary";
import AttendanceBulkActions from "./components/AttendanceBulkActions";
import AttendanceMobileCardList from "./components/AttendanceMobileCardList";

const ADMIN_ROLES = ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "ADMIN"];
const TEACHER_ROLES = ["TEACHER", "ASSISTANT_TEACHER"];
const LOCKED_MSG = "Bu kun davomatini tahrirlash muddati tugagan. O'zgartirish uchun adminga murojaat qiling.";

interface Group { id: number; name: string; branch_name?: string }

interface PickerState { student: StudentRow; day: LessonDay; cell: CellData }

function dayNum(iso: string) {
  return new Date(iso).getDate();
}

export default function AttendanceMonthlyGrid() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const isAdmin = !!user && ADMIN_ROLES.includes(user.role);
  const isTeacher = !!user && TEACHER_ROLES.includes(user.role);

  const now = new Date();
  const groupParam = searchParams.get("group");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [groupId, setGroupId] = useState<number | null>(groupParam ? Number(groupParam) : null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const [picker, setPicker] = useState<PickerState | null>(null);
  const [correction, setCorrection] = useState<PickerState | null>(null);

  // Guruhlar
  const { data: groups = [] } = useQuery<Group[]>({
    queryKey: ["attendance-groups", isTeacher],
    queryFn: () =>
      isTeacher
        ? api.get("/teacher/groups/").then((r) => r.data)
        : api.get("/groups/?status=ACTIVE&page_size=100").then((r) => r.data.results ?? r.data),
  });

  // Bitta guruh bo'lsa auto-tanlash
  useEffect(() => {
    if (groupId === null && groups.length > 0) setGroupId(groups[0].id);
  }, [groups, groupId]);

  const monthStr = `${year}-${String(month).padStart(2, "0")}`;

  const { data, isLoading } = useQuery<MonthlyResponse>({
    queryKey: ["attendance-monthly", groupId, monthStr],
    queryFn: () => api.get(`/attendance/monthly/?group=${groupId}&month=${monthStr}`).then((r) => r.data),
    enabled: !!groupId,
  });

  const lessonDays = data?.lesson_days ?? [];
  const students = data?.students ?? [];
  const selectedDay = lessonDays.find((d) => d.date === selectedDate) ?? null;

  function invalidate() {
    qc.invalidateQueries({ queryKey: ["attendance-monthly", groupId, monthStr] });
  }

  // ── Mutatsiyalar ──
  const markMutation = useMutation({
    mutationFn: (payload: { lesson_date: string; records: { student_id: number; status: AttendanceStatus; reason: string }[] }) =>
      api.post("/attendance/bulk-create/", { group_id: groupId, ...payload }),
    onSuccess: () => { toast.success("Saqlandi"); invalidate(); setPicker(null); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const correctionMutation = useMutation({
    mutationFn: (p: { id: number; status: AttendanceStatus; reason: string; correction_reason: string }) =>
      api.post(`/attendance/${p.id}/admin-correction/`, {
        status: p.status, reason: p.reason, correction_reason: p.correction_reason,
      }),
    onSuccess: () => { toast.success("Tuzatildi"); invalidate(); setCorrection(null); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const lockMutation = useMutation({
    mutationFn: (p: { id: number; locked: boolean }) =>
      api.post("/attendance/bulk-lock/", { attendance_ids: [p.id], locked: p.locked }),
    onSuccess: () => { toast.success("Bajarildi"); invalidate(); setCorrection(null); },
    onError: () => toast.error("Xatolik yuz berdi"),
  });

  // ── Katak bosilganda ──
  function handleCellClick(student: StudentRow, day: LessonDay) {
    const cell = student.attendance[day.date];
    if (!cell) return;
    if (day.is_canceled) { toast("Bu kun darsi bekor qilingan"); return; }

    if (isAdmin) {
      if (cell.id) setCorrection({ student, day, cell });
      else setPicker({ student, day, cell });
      return;
    }
    // Teacher
    if (cell.is_locked || !day.is_editable_for_current_user) {
      toast.error(LOCKED_MSG);
      return;
    }
    setPicker({ student, day, cell });
  }

  function cellClickable(day: LessonDay, cell: CellData): boolean {
    if (day.is_canceled) return false;
    if (isAdmin) return true;
    return day.is_editable_for_current_user && !cell.is_locked;
  }

  // ── Bulk (kun ustuni) ──
  function bulkMark(day: LessonDay, onlyUnmarked: boolean, status: AttendanceStatus) {
    const records = students
      .filter((st) => !onlyUnmarked || st.attendance[day.date]?.status === "NOT_MARKED")
      .map((st) => ({ student_id: st.id, status, reason: "" }));
    if (records.length === 0) { toast("O'zgartiriladigan bola yo'q"); return; }
    markMutation.mutate({ lesson_date: day.date, records });
  }

  const todayIso = useMemo(() => new Date().toISOString().split("T")[0], []);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b px-4 md:px-6 py-4">
        <h1 className="text-xl font-bold text-gray-900">Davomat jadvali</h1>
        <p className="text-sm text-gray-500 mt-0.5">Oylik ko'rinish — bolalar va dars kunlari</p>
      </div>

      <div className="p-4 md:p-6 space-y-4">
        {/* Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={groupId ?? ""}
            onChange={(e) => { setGroupId(Number(e.target.value)); setSelectedDate(null); }}
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[180px]"
          >
            <option value="">— Guruh tanlang —</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>{g.name}{g.branch_name ? ` · ${g.branch_name}` : ""}</option>
            ))}
          </select>

          <AttendanceMonthPicker
            year={year} month={month}
            onChange={(y, m) => { setYear(y); setMonth(m); setSelectedDate(null); }}
          />

          {data?.teacher && (
            <span className="text-sm text-gray-500">Tarbiyachi: <span className="font-medium text-gray-700">{data.teacher}</span></span>
          )}

          <div className="ml-auto">
            <AttendanceLegend />
          </div>
        </div>

        {/* Bo'sh holatlar */}
        {!groupId && (
          <div className="bg-white rounded-xl border p-12 text-center text-gray-400">
            <p className="text-3xl mb-2">📅</p>
            <p>Boshlash uchun guruh tanlang</p>
          </div>
        )}

        {groupId && isLoading && (
          <div className="bg-white rounded-xl border p-12 text-center text-gray-400">
            <div className="inline-block animate-spin w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full mb-2" />
            <p className="text-sm">Yuklanmoqda...</p>
          </div>
        )}

        {groupId && !isLoading && data && (
          <>
            {/* Statistika */}
            <AttendanceStatsSummary data={data} />

            {/* Bulk panel — kun tanlanganda */}
            {selectedDay && (
              <AttendanceBulkActions
                day={selectedDay}
                isAdmin={isAdmin}
                saving={markMutation.isPending}
                onMarkAllPresent={() => bulkMark(selectedDay, false, "PRESENT")}
                onMarkUnmarkedAbsent={() => bulkMark(selectedDay, true, "ABSENT")}
                onClear={() => setSelectedDate(null)}
              />
            )}

            {students.length === 0 ? (
              <div className="bg-white rounded-xl border p-12 text-center text-gray-400">
                <p className="text-3xl mb-2">👥</p>
                <p className="font-medium text-gray-600">Guruhda faol bola yo'q</p>
                <p className="text-xs mt-1">Bolalar bo'limidan ushbu guruhga bola biriktiring</p>
              </div>
            ) : lessonDays.length === 0 ? (
              <div className="space-y-3">
                <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-700">
                  Bu oyda dars kuni topilmadi. Guruhning haftalik jadvalini sozlang yoki "Davomat kiritish" orqali bugungi davomatni belgilang.
                </div>
                {/* Bolalar ro'yxati (roster) */}
                <div className="bg-white rounded-xl border border-gray-200 divide-y">
                  {students.map((st, i) => (
                    <div key={st.id} className="flex items-center gap-3 px-4 py-2.5">
                      <span className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center text-xs text-gray-500 shrink-0">
                        {i + 1}
                      </span>
                      <span className="text-sm font-medium text-gray-800">{st.full_name}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {/* ── DESKTOP GRID ── */}
                <div className="hidden md:block bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="border-collapse">
                      <thead>
                        <tr>
                          <th className="sticky left-0 z-20 bg-gray-50 border-b border-r border-gray-200 px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase min-w-[200px]">
                            Bola
                          </th>
                          {lessonDays.map((d) => {
                            const isToday = d.date === todayIso;
                            const selected = d.date === selectedDate;
                            return (
                              <th
                                key={d.date}
                                onClick={() => setSelectedDate(selected ? null : d.date)}
                                className={`border-b border-gray-200 px-1 py-2 text-center cursor-pointer min-w-[52px] transition-colors ${
                                  selected ? "bg-blue-100" : isToday ? "bg-blue-50" : "bg-gray-50 hover:bg-gray-100"
                                }`}
                                title={`${d.weekday} ${d.start_time}–${d.end_time}${d.is_canceled ? " · Bekor qilingan" : ""}`}
                              >
                                <p className={`text-sm font-bold ${isToday ? "text-blue-700" : "text-gray-700"}`}>{dayNum(d.date)}</p>
                                <p className="text-[10px] text-gray-400">{d.weekday.slice(0, 2)}</p>
                                {d.is_canceled && <p className="text-[9px] text-rose-500">bekor</p>}
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {students.length === 0 && (
                          <tr>
                            <td colSpan={lessonDays.length + 1} className="text-center py-10 text-gray-400">
                              Guruhda faol bola yo'q
                            </td>
                          </tr>
                        )}
                        {students.map((st, ri) => (
                          <tr key={st.id} className={ri % 2 ? "bg-gray-50" : "bg-white"}>
                            <td className="sticky left-0 z-10 bg-inherit border-r border-gray-100 px-4 py-1.5 text-sm font-medium text-gray-800 whitespace-nowrap">
                              {st.full_name}
                            </td>
                            {lessonDays.map((d) => {
                              const cell = st.attendance[d.date];
                              const selected = d.date === selectedDate;
                              return (
                                <td key={d.date} className={`px-1 py-1 ${selected ? "bg-blue-50/60" : ""}`}>
                                  <AttendanceStatusCell
                                    cell={cell}
                                    day={d}
                                    clickable={cellClickable(d, cell)}
                                    onClick={() => handleCellClick(st, d)}
                                  />
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* ── MOBILE ── */}
                <div className="md:hidden space-y-3">
                  {/* Kun chiplari */}
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {lessonDays.map((d) => {
                      const selected = d.date === selectedDate;
                      const isToday = d.date === todayIso;
                      return (
                        <button
                          key={d.date}
                          onClick={() => setSelectedDate(d.date)}
                          className={`shrink-0 px-3 py-2 rounded-xl text-center border transition-colors ${
                            selected ? "bg-blue-600 text-white border-blue-600"
                              : isToday ? "bg-blue-50 border-blue-200 text-blue-700"
                              : "bg-white border-gray-200 text-gray-600"
                          }`}
                        >
                          <p className="text-sm font-bold">{dayNum(d.date)}</p>
                          <p className="text-[10px] opacity-80">{d.weekday.slice(0, 2)}</p>
                        </button>
                      );
                    })}
                  </div>

                  {selectedDay ? (
                    <AttendanceMobileCardList
                      day={selectedDay}
                      students={students}
                      isAdmin={isAdmin}
                      onCellClick={handleCellClick}
                    />
                  ) : (
                    <p className="text-center text-sm text-gray-400 py-6">Kun tanlang</p>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* Status picker (teacher / fresh mark) */}
      {picker && data && (
        <AttendanceStatusPicker
          studentName={picker.student.full_name}
          groupName={data.group.name}
          date={picker.day.date}
          initialStatus={picker.cell.status}
          initialReason={picker.cell.reason}
          saving={markMutation.isPending}
          onSave={(status, reason) =>
            markMutation.mutate({ lesson_date: picker.day.date, records: [{ student_id: picker.student.id, status, reason }] })
          }
          onClose={() => setPicker(null)}
        />
      )}

      {/* Admin correction modal */}
      {correction && data && correction.cell.id && (
        <AttendanceCorrectionModal
          attendanceId={correction.cell.id}
          studentName={correction.student.full_name}
          groupName={data.group.name}
          date={correction.day.date}
          initialStatus={correction.cell.status}
          initialReason={correction.cell.reason}
          isLocked={correction.cell.is_locked}
          saving={correctionMutation.isPending || lockMutation.isPending}
          onSave={(status, reason, correction_reason) =>
            correctionMutation.mutate({ id: correction.cell.id!, status, reason, correction_reason })
          }
          onToggleLock={(locked) => lockMutation.mutate({ id: correction.cell.id!, locked })}
          onClose={() => setCorrection(null)}
        />
      )}
    </div>
  );
}
