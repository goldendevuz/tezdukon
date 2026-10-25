import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { monthLabel, shiftMonth } from "../hr";

/** Oy tanlagich: oldingi / keyingi. `max` — undan keyingi oyga o'tkazmaydi. */
export function MonthNav({ value, onChange, max }: { value: string; onChange: (m: string) => void; max?: string }) {
  const { t } = useTranslation();
  const atMax = max !== undefined && value >= max;
  const btn = "rounded-xl p-2 text-zinc-600 ring-1 ring-zinc-200 transition hover:bg-zinc-50 disabled:opacity-40 dark:text-zinc-300 dark:ring-ink-700 dark:hover:bg-ink-800";
  return (
    <div className="inline-flex items-center gap-2">
      <button type="button" className={btn} aria-label={t("common.prev")} onClick={() => onChange(shiftMonth(value, -1))}>
        <ChevronLeft className="size-4" />
      </button>
      <span className="min-w-36 text-center text-sm font-bold">{monthLabel(value)}</span>
      <button type="button" className={btn} aria-label={t("common.next")} disabled={atMax} onClick={() => onChange(shiftMonth(value, 1))}>
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
}
