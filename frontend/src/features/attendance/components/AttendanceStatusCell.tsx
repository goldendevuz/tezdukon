import { STATUS_CONFIG, LOCK_ICON, CellData, LessonDay } from "../statusConfig";

interface Props {
  cell: CellData;
  day: LessonDay;
  /** Foydalanuvchi shu katakni ocha oladimi (klik bo'ladimi). */
  clickable: boolean;
  onClick: () => void;
}

export default function AttendanceStatusCell({ cell, day, clickable, onClick }: Props) {
  const meta = STATUS_CONFIG[cell.status];
  const locked = cell.is_locked;
  const tooltip = [
    meta.label,
    cell.reason ? `Sabab: ${cell.reason}` : "",
    locked ? "Qulflangan" : "",
    day.is_canceled ? "Dars bekor qilingan" : "",
  ].filter(Boolean).join(" · ");

  return (
    <button
      type="button"
      disabled={!clickable}
      onClick={onClick}
      title={tooltip}
      className={[
        "w-full h-11 flex items-center justify-center text-lg rounded-md transition-all relative",
        meta.cell,
        day.is_canceled ? "opacity-40 line-through" : "",
        clickable ? "hover:ring-2 hover:ring-blue-400 cursor-pointer" : "cursor-default",
      ].join(" ")}
    >
      <span>{meta.icon}</span>
      {locked && (
        <span className="absolute -top-1 -right-1 text-[9px]">{LOCK_ICON}</span>
      )}
    </button>
  );
}
