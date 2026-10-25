import { useState } from "react";
import {
  SELECTABLE_STATUSES, STATUS_CONFIG, AttendanceStatus, isReasonRequired, MONTHS_UZ,
} from "../statusConfig";

interface Props {
  studentName: string;
  groupName: string;
  date: string; // ISO
  initialStatus: AttendanceStatus;
  initialReason: string;
  saving: boolean;
  onSave: (status: AttendanceStatus, reason: string) => void;
  onClose: () => void;
}

function humanDate(iso: string) {
  const d = new Date(iso);
  return `${d.getDate()}-${MONTHS_UZ[d.getMonth() + 1]} ${d.getFullYear()}`;
}

export default function AttendanceStatusPicker({
  studentName, groupName, date, initialStatus, initialReason, saving, onSave, onClose,
}: Props) {
  const [status, setStatus] = useState<AttendanceStatus>(
    initialStatus === "NOT_MARKED" ? "PRESENT" : initialStatus
  );
  const [reason, setReason] = useState(initialReason);

  const reasonRequired = isReasonRequired(status);
  const canSave = !reasonRequired || reason.trim().length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div
        className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-xl p-5 animate-[slideUp_0.15s_ease-out]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-4">
          <p className="font-bold text-gray-900">{studentName}</p>
          <p className="text-sm text-gray-500">{humanDate(date)} · {groupName}</p>
        </div>

        {/* Status tugmalari */}
        <div className="grid grid-cols-1 gap-2 mb-4">
          {SELECTABLE_STATUSES.map((s) => {
            const meta = STATUS_CONFIG[s];
            const active = status === s;
            return (
              <button
                key={s}
                onClick={() => setStatus(s)}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-sm font-medium transition-all ${
                  active
                    ? `${meta.solid} border-transparent shadow-sm`
                    : "bg-white border-gray-200 text-gray-700 hover:border-gray-400"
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
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            Sabab {reasonRequired && <span className="text-red-500">*</span>}
            {!reasonRequired && <span className="text-gray-400 font-normal"> (ixtiyoriy)</span>}
          </label>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            placeholder={reasonRequired ? "Sabab majburiy..." : "Izoh..."}
            className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          />
        </div>

        {/* Amallar */}
        <div className="flex gap-3">
          <button
            onClick={() => onSave(status, reason)}
            disabled={!canSave || saving}
            className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-semibold py-3 rounded-xl text-sm transition-colors"
          >
            {saving ? "Saqlanmoqda..." : "Saqlash"}
          </button>
          <button
            onClick={onClose}
            className="px-5 border border-gray-300 text-gray-700 font-medium py-3 rounded-xl text-sm hover:bg-gray-50"
          >
            Bekor
          </button>
        </div>
      </div>
    </div>
  );
}
