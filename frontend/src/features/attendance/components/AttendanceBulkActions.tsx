import { LessonDay, MONTHS_UZ } from "../statusConfig";

interface Props {
  day: LessonDay;
  isAdmin: boolean;
  saving: boolean;
  onMarkAllPresent: () => void;
  onMarkUnmarkedAbsent: () => void;
  onClear: () => void;
}

function shortDate(iso: string) {
  const d = new Date(iso);
  return `${d.getDate()}-${MONTHS_UZ[d.getMonth() + 1]}`;
}

export default function AttendanceBulkActions({
  day, isAdmin, saving, onMarkAllPresent, onMarkUnmarkedAbsent, onClear,
}: Props) {
  const disabled = saving || (!day.is_editable_for_current_user && !isAdmin) || day.is_canceled;

  return (
    <div className="flex flex-wrap items-center gap-2 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2">
      <span className="text-xs font-semibold text-blue-800 mr-1">
        {shortDate(day.date)} · {day.weekday}
      </span>
      {day.is_canceled ? (
        <span className="text-xs text-rose-600 font-medium">Dars bekor qilingan</span>
      ) : (
        <>
          <button
            onClick={onMarkAllPresent}
            disabled={disabled}
            className="text-xs bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-white font-medium px-3 py-1.5 rounded-lg transition-colors"
          >
            ✅ Hammasi keldi
          </button>
          <button
            onClick={onMarkUnmarkedAbsent}
            disabled={disabled}
            className="text-xs bg-white border border-rose-300 hover:bg-rose-50 disabled:opacity-40 text-rose-600 font-medium px-3 py-1.5 rounded-lg transition-colors"
          >
            ❌ Belgilanmaganlar yo'q
          </button>
        </>
      )}
      <button
        onClick={onClear}
        className="text-xs text-gray-500 hover:text-gray-700 ml-auto"
      >
        ✕ Yopish
      </button>
    </div>
  );
}
