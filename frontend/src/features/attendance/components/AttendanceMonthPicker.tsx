import { MONTHS_UZ } from "../statusConfig";

interface Props {
  year: number;
  month: number; // 1-12
  onChange: (year: number, month: number) => void;
  /** Kelajak oyga o'tishga ruxsat (default true). */
  allowFuture?: boolean;
}

export default function AttendanceMonthPicker({ year, month, onChange, allowFuture = true }: Props) {
  const now = new Date();
  const isCurrentOrFuture = year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);

  function shift(delta: number) {
    let m = month + delta;
    let y = year;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    onChange(y, m);
  }

  const nextDisabled = !allowFuture && isCurrentOrFuture;

  return (
    <div className="flex items-center gap-1 border border-gray-200 rounded-lg bg-white shadow-sm">
      <button
        onClick={() => shift(-1)}
        className="px-3 py-2 text-gray-500 hover:text-gray-800 hover:bg-gray-50 rounded-l-lg transition-colors"
        aria-label="Oldingi oy"
      >
        ‹
      </button>
      <span className="px-4 py-2 text-sm font-semibold text-gray-800 border-x border-gray-200 min-w-[140px] text-center">
        {MONTHS_UZ[month]} {year}
      </span>
      <button
        onClick={() => shift(1)}
        disabled={nextDisabled}
        className="px-3 py-2 text-gray-500 hover:text-gray-800 hover:bg-gray-50 rounded-r-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
        aria-label="Keyingi oy"
      >
        ›
      </button>
    </div>
  );
}
