/**
 * §17 Rejalashtirish sehrgari — qayta ishlatiladigan komponent.
 *
 * Guruh jadvalini YARATISH yoki TAHRIRLASH: kun, boshlanish/tugash vaqti va xona
 * tanlanadi. Sehrgar bo'sh vaqt oynalarini va bo'sh xonalarni taklif qiladi,
 * xona/o'qituvchi konfliktini real vaqtda tekshiradi (ustma-ust tushishni oldini oladi).
 *
 * onSaved(schedule) — muvaffaqiyatli saqlangach chaqiriladi.
 * edit — berilsa tahrirlash rejimi (PATCH), aks holda yaratish (POST).
 */

import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";

const WEEKDAYS = [
  { value: 1, label: "Dushanba" }, { value: 2, label: "Seshanba" }, { value: 3, label: "Chorshanba" },
  { value: 4, label: "Payshanba" }, { value: 5, label: "Juma" }, { value: 6, label: "Shanba" }, { value: 7, label: "Yakshanba" },
];

interface Room { id: number; name: string; capacity: number; floor: string }
interface ConflictInfo {
  has_conflict: boolean;
  room_conflicts: { group: string; time: string; room: string }[];
  teacher_conflicts: { group: string; time: string; teacher: string }[];
}
export interface ScheduleEdit {
  id: number; weekday: number; start_time: string; end_time: string; room_ref: number | null; effective_from?: string | null;
}

function toMin(hhmm: string): number { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; }
function addMinutes(hhmm: string, mins: number): string {
  const total = toMin(hhmm) + mins;
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(((total % 60) + 60) % 60).padStart(2, "0")}`;
}

export default function ScheduleWizard({
  groupId, branchId, effectiveFrom, edit, onSaved, onClose,
}: {
  groupId: number;
  branchId: number;
  effectiveFrom?: string;
  edit?: ScheduleEdit;
  onSaved?: (s: any) => void;
  onClose?: () => void;
}) {
  const qc = useQueryClient();
  const [weekday, setWeekday] = useState(edit?.weekday ?? 1);
  const [start, setStart] = useState(edit?.start_time ?? "09:00");
  const [end, setEnd] = useState(edit?.end_time ?? "10:00");
  const [roomId, setRoomId] = useState<number | null>(edit?.room_ref ?? null);

  const duration = useMemo(() => Math.max(15, toMin(end) - toMin(start)), [start, end]);
  const from = edit?.effective_from || effectiveFrom || new Date().toISOString().slice(0, 10);
  const invalidRange = toMin(end) <= toMin(start);

  // Bo'sh vaqt taklifi
  const { data: suggested } = useQuery({
    queryKey: ["wizard-suggest", branchId, weekday, duration, roomId, groupId],
    queryFn: () => api.post("/scheduling/rooms/suggest/", { branch: branchId, weekday, duration_minutes: duration, room: roomId, exclude_group: groupId }).then((r) => r.data),
    enabled: !!branchId && !invalidRange && duration <= 480, // to'liq-kun uchun taklif kerak emas
  });

  // Bo'sh xonalar
  const { data: avail } = useQuery({
    queryKey: ["wizard-avail", branchId, weekday, start, end, groupId],
    queryFn: () => api.post("/scheduling/rooms/available/", { branch: branchId, weekday, start_time: start, end_time: end, exclude_group: groupId }).then((r) => r.data),
    enabled: !!branchId && !invalidRange,
  });
  const availableRooms: Room[] = avail?.rooms ?? [];

  // Konflikt tekshiruvi
  const { data: conflict } = useQuery<ConflictInfo>({
    queryKey: ["wizard-check", branchId, weekday, start, end, roomId, groupId],
    queryFn: () => api.post("/scheduling/rooms/check/", { branch: branchId, weekday, start_time: start, end_time: end, room: roomId, exclude_group: groupId }).then((r) => r.data),
    enabled: !!branchId && !invalidRange,
  });

  useEffect(() => {
    if (roomId == null && availableRooms.length > 0) setRoomId(availableRooms[0].id);
  }, [availableRooms, roomId]);

  const roomBlocked = roomId != null && !availableRooms.some((r) => r.id === roomId);

  const save = useMutation({
    mutationFn: (force: boolean) => {
      const payload = { group: groupId, weekday, start_time: start, end_time: end, room_ref: roomId, effective_from: from, force };
      return edit
        ? api.patch(`/scheduling/group-schedules/${edit.id}/`, payload)
        : api.post("/scheduling/group-schedules/", payload);
    },
    onSuccess: (r) => {
      toast.success(edit ? "Jadval yangilandi" : "Jadval qo'shildi");
      qc.invalidateQueries({ queryKey: ["group"] });
      qc.invalidateQueries({ queryKey: ["group-detail"] });
      qc.invalidateQueries({ queryKey: ["group-schedules"] });
      onSaved?.(r.data);
    },
    onError: (e: any) => {
      const data = e?.response?.data;
      if (data?.detail?.conflict || data?.conflict) toast.error("Vaqt band — pastdagi ogohlantirishni ko'ring");
      else toast.error(extractApiError(e));
    },
  });

  const setQuick = (mins: number) => setEnd(addMinutes(start, mins));
  const hasConflict = conflict?.has_conflict || roomBlocked;

  return (
    <div className="bg-white rounded-2xl border p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-gray-900">{edit ? "✏️ Jadvalni tahrirlash" : "✨ Jadval sehrgari"}</h3>
        {onClose && <button onClick={onClose} className="text-gray-400 hover:text-gray-700">✕</button>}
      </div>

      {/* Kun */}
      <div>
        <label className="text-xs text-gray-500 block mb-1">Kun</label>
        <select value={weekday} onChange={(e) => setWeekday(Number(e.target.value))} className="ds-input w-full">
          {WEEKDAYS.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
        </select>
      </div>

      {/* Boshlanish + tugash vaqti */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-gray-500 block mb-1">Boshlanish</label>
          <input type="time" value={start} onChange={(e) => setStart(e.target.value)} className="ds-input w-full" />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Tugash</label>
          <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={`ds-input w-full ${invalidRange ? "border-red-400" : ""}`} />
        </div>
      </div>
      {invalidRange && <p className="text-xs text-red-500 -mt-2">Tugash vaqti boshlanishdan keyin bo'lishi kerak</p>}

      {/* Tez davomiylik */}
      <div className="flex flex-wrap gap-1.5">
        <span className="text-xs text-gray-400 self-center mr-1">Tez:</span>
        {[{ m: 60, l: "1 soat" }, { m: 90, l: "1.5 soat" }, { m: 120, l: "2 soat" }, { m: 240, l: "4 soat" }, { m: 600, l: "Kun bo'yi" }].map((d) => (
          <button key={d.m} onClick={() => setQuick(d.m)} className={`text-xs px-2.5 py-1 rounded-lg font-medium ${duration === d.m ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>{d.l}</button>
        ))}
      </div>

      {/* Bo'sh vaqt takliflari */}
      {!invalidRange && (suggested?.slots?.length ?? 0) > 0 && (
        <div>
          <label className="text-xs text-gray-500 block mb-1.5">Bo'sh boshlanish vaqtlari ({suggested?.count ?? 0})</label>
          <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
            {(suggested?.slots ?? []).map((s: any) => (
              <button key={s.start} onClick={() => { const dur = duration; setStart(s.start); setEnd(addMinutes(s.start, dur)); }}
                className={`text-xs px-2.5 py-1 rounded-lg font-medium ${start === s.start ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>{s.start}</button>
            ))}
          </div>
        </div>
      )}

      {/* Xona */}
      <div>
        <label className="text-xs text-gray-500 block mb-1">Xona (bo'sh: {availableRooms.length})</label>
        <select value={roomId ?? ""} onChange={(e) => setRoomId(e.target.value ? Number(e.target.value) : null)} className={`ds-input w-full ${roomBlocked ? "border-red-400" : ""}`}>
          <option value="">Xonasiz</option>
          {availableRooms.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.capacity} o'rin)</option>)}
          {roomBlocked && <option value={roomId!}>⚠ Band xona</option>}
        </select>
      </div>

      {/* Konflikt ogohlantiruvi */}
      {hasConflict && !invalidRange && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm">
          <p className="font-semibold text-red-800 mb-1">⚠ Vaqt ustma-ust tushdi</p>
          {conflict?.room_conflicts.map((c, i) => <p key={`r${i}`} className="text-red-700 text-xs">🚪 {c.room}: {c.group} ({c.time})</p>)}
          {conflict?.teacher_conflicts.map((c, i) => <p key={`t${i}`} className="text-red-700 text-xs">👤 {c.teacher}: {c.group} ({c.time})</p>)}
          {roomBlocked && <p className="text-red-700 text-xs">🚪 Tanlangan xona bu vaqtda band</p>}
        </div>
      )}

      {/* Saqlash */}
      <div className="flex gap-2">
        {!hasConflict ? (
          <button onClick={() => save.mutate(false)} disabled={save.isPending || invalidRange} className="btn-primary flex-1 disabled:opacity-50">
            {save.isPending ? "Saqlanmoqda..." : edit ? "Saqlash" : "Jadvalga qo'shish"}
          </button>
        ) : (
          <button onClick={() => save.mutate(true)} disabled={save.isPending || invalidRange} className="flex-1 bg-red-600 hover:bg-red-700 text-white font-semibold py-2.5 rounded-xl disabled:opacity-50">
            Baribir saqlash (majburlash)
          </button>
        )}
      </div>
    </div>
  );
}
