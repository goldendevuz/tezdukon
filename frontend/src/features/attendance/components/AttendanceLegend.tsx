import { STATUS_CONFIG, LOCK_ICON, AttendanceStatus } from "../statusConfig";

const ORDER: AttendanceStatus[] = [
  "PRESENT", "LATE", "EARLY_LEAVE", "NOT_PICKED_UP",
  "ABSENT", "UNEXCUSED", "EXCUSED", "SICK", "ON_VACATION",
  "NOT_MARKED",
];

export default function AttendanceLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-gray-500">
      {ORDER.map((s) => (
        <span key={s} className="flex items-center gap-1.5">
          <span>{STATUS_CONFIG[s].icon}</span>
          <span>{STATUS_CONFIG[s].label}</span>
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <span>{LOCK_ICON}</span>
        <span>Tahrirlab bo'lmaydi</span>
      </span>
    </div>
  );
}
