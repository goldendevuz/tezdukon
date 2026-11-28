import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { monthLabel, shiftMonth } from "../hr";
import { IconButton } from "./kit";

/** Oy tanlagich: oldingi / keyingi. `max` — undan keyingi oyga o'tkazmaydi. */
export function MonthNav({ value, onChange, max }: { value: string; onChange: (m: string) => void; max?: string }) {
  const { t } = useTranslation();
  const atMax = max !== undefined && value >= max;
  return (
    <div className="inline-flex items-center gap-2">
      <IconButton aria-label={t("common.prev")} onClick={() => onChange(shiftMonth(value, -1))}>
        <ChevronLeft className="size-4" />
      </IconButton>
      <span className="min-w-36 text-center text-sm font-extrabold">{monthLabel(value)}</span>
      <IconButton aria-label={t("common.next")} disabled={atMax} onClick={() => onChange(shiftMonth(value, 1))}>
        <ChevronRight className="size-4" />
      </IconButton>
    </div>
  );
}
