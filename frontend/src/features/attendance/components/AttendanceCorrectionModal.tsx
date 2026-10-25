import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/axios";
import {
  SELECTABLE_STATUSES, STATUS_CONFIG, AttendanceStatus, isReasonRequired, MONTHS_UZ,
} from "../statusConfig";

interface HistoryEntry {
  action: string;
  user: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  created_at: string;
}

interface Props {
  attendanceId: number;
  studentName: string;
  groupName: string;
  date: string;
  initialStatus: AttendanceStatus;
  initialReason: string;
  isLocked: boolean;
  saving: boolean;
  onSave: (status: AttendanceStatus, reason: string, correctionReason: string) => void;
  onToggleLock: (locked: boolean) => void;
  onClose: () => void;
}

function humanDate(iso: string) {
  const d = new Date(iso);
  return `${d.getDate()}-${MONTHS_UZ[d.getMonth() + 1]} ${d.getFullYear()}`;
}

export default function AttendanceCorrectionModal({
  attendanceId, studentName, groupName, date, initialStatus, initialReason,
  isLocked, saving, onSave, onToggleLock, onClose,
}: Props) {
  const [status, setStatus] = useState<AttendanceStatus>(
    initialStatus === "NOT_MARKED" ? "PRESENT" : initialStatus
  );
  const [reason, setReason] = useState(initialReason);
  const [correctionReason, setCorrectionReason] = useState("");
  const [showHistory, setShowHistory] = useState(false);

  const { data: history = [] } = useQuery<HistoryEntry[]>({
    queryKey: ["attendance-history", attendanceId],
    queryFn: () => api.get(`/attendance/${attendanceId}/history/`).then((r) => r.data),
    enabled: showHistory,
  });

  const reasonRequired = isReasonRequired(status);
  const canSave =
    correctionReason.trim().length > 0 && (!reasonRequired || reason.trim().length > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div
        className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-xl p-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-4">
          <div>
            <p className="font-bold text-gray-900">{studentName}</p>
            <p className="text-sm text-gray-500">{humanDate(date)} · {groupName}</p>
          </div>
          <span className="text-[11px] bg-purple-100 text-purple-700 px-2 py-1 rounded-full font-medium">
            Admin tuzatish
          </span>
        </div>

        {/* Status */}
        <div className="grid grid-cols-1 gap-2 mb-4">
          {SELECTABLE_STATUSES.map((s) => {
            const meta = STATUS_CONFIG[s];
            const active = status === s;
            return (
              <button
                key={s}
                onClick={() => setStatus(s)}
                className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                  active ? `${meta.solid} border-transparent` : "bg-white border-gray-200 text-gray-700 hover:border-gray-400"
                }`}
              >
                <span className="text-lg">{meta.icon}</span>
                <span>{meta.label}</span>
                {active && <span className="ml-auto">✓</span>}
              </button>
            );
          })}
        </div>

        {/* Sabab */}
        <div className="mb-3">
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            Sabab {reasonRequired && <span className="text-red-500">*</span>}
          </label>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={reasonRequired ? "Status sababi (majburiy)" : "Izoh (ixtiyoriy)"}
            className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Correction reason — MAJBURIY */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            Tuzatish sababi <span className="text-red-500">*</span>
          </label>
          <textarea
            value={correctionReason}
            onChange={(e) => setCorrectionReason(e.target.value)}
            rows={2}
            placeholder="Nega tuzatilmoqda? (audit uchun majburiy)"
            className="w-full border border-amber-300 bg-amber-50/40 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
          />
        </div>

        {/* History toggle */}
        <button
          onClick={() => setShowHistory((v) => !v)}
          className="text-xs text-blue-600 hover:underline mb-2"
        >
          {showHistory ? "Tarixni yashirish" : "O'zgarishlar tarixini ko'rish"}
        </button>
        {showHistory && (
          <div className="mb-4 space-y-2 max-h-40 overflow-y-auto bg-gray-50 rounded-xl p-3">
            {history.length === 0 ? (
              <p className="text-xs text-gray-400">Tarix yo'q</p>
            ) : history.map((h, i) => (
              <div key={i} className="text-xs text-gray-600 border-b border-gray-100 pb-1.5 last:border-0">
                <p className="font-medium">{h.user} · {new Date(h.created_at).toLocaleString("uz-UZ")}</p>
                <p className="text-gray-400">
                  {String(h.before?.status ?? "—")} → {String(h.after?.status ?? "—")}
                  {h.after?.correction_reason ? ` · ${String(h.after.correction_reason)}` : ""}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Amallar */}
        <div className="flex gap-2">
          <button
            onClick={() => onSave(status, reason, correctionReason)}
            disabled={!canSave || saving}
            className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-semibold py-3 rounded-xl text-sm transition-colors"
          >
            {saving ? "Saqlanmoqda..." : "Tuzatishni saqlash"}
          </button>
          <button
            onClick={() => onToggleLock(!isLocked)}
            className={`px-3 rounded-xl text-sm font-medium border ${
              isLocked
                ? "border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                : "border-gray-300 text-gray-600 hover:bg-gray-50"
            }`}
            title={isLocked ? "Qulfni ochish" : "Qulflash"}
          >
            {isLocked ? "🔓" : "🔒"}
          </button>
        </div>
      </div>
    </div>
  );
}
