import { LessonDay, StudentRow, STATUS_CONFIG, MONTHS_UZ } from "../statusConfig";

interface Props {
  day: LessonDay;
  students: StudentRow[];
  isAdmin: boolean;
  onCellClick: (student: StudentRow, day: LessonDay) => void;
}

function humanDate(iso: string) {
  const d = new Date(iso);
  return `${d.getDate()}-${MONTHS_UZ[d.getMonth() + 1]}, ${d.getFullYear()}`;
}

/** Mobil ko'rinish: tanlangan kun bo'yicha bolalar card ro'yxati. */
export default function AttendanceMobileCardList({ day, students, isAdmin, onCellClick }: Props) {
  const readOnly = !day.is_editable_for_current_user && !isAdmin;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-semibold text-gray-800">{humanDate(day.date)} · {day.weekday}</p>
        {day.is_canceled && (
          <span className="text-xs bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full">Bekor qilingan</span>
        )}
        {readOnly && !day.is_canceled && (
          <span className="text-xs text-gray-400">🔒 Faqat ko'rish</span>
        )}
      </div>

      <div className="space-y-2">
        {students.map((st, idx) => {
          const cell = st.attendance[day.date];
          if (!cell) return null;
          const meta = STATUS_CONFIG[cell.status];
          return (
            <button
              key={st.id}
              onClick={() => onCellClick(st, day)}
              disabled={day.is_canceled}
              className="w-full flex items-center gap-3 bg-white border border-gray-200 rounded-xl p-3 text-left hover:border-blue-300 transition-colors disabled:opacity-50"
            >
              <span className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center text-xs text-gray-500 shrink-0">
                {idx + 1}
              </span>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-900 text-sm truncate">{st.full_name}</p>
                {cell.reason && <p className="text-xs text-gray-400 truncate">{cell.reason}</p>}
              </div>
              <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${meta.soft}`}>
                {meta.icon} {meta.short}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
