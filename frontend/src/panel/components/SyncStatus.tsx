import { CloudOff, RefreshCw, Trash2, TriangleAlert, UploadCloud, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { dateTime, money } from "../../shared/format";
import { Button, Card } from "../../shared/ui";
import { discard, flush, retry, setNeedsInternet, useSync, type Entry } from "../offline/outbox";

const KNOWN_ERRORS = [
  "price_changed",
  "operation_too_old",
  "insufficient_stock",
  "bad_transition",
  "product_unavailable",
  "below_min_total",
] as const;

/** Aloqa holati va yuborilmagan amallar. Hammasi joyida bo'lsa ko'rinmaydi. */
export function SyncStatus() {
  const { t } = useTranslation();
  const { online, syncing, entries, others, needsInternet } = useSync();
  const failed = entries.filter((e) => e.error);
  const waiting = entries.filter((e) => !e.error);
  if (online && !entries.length && !others && !needsInternet) return null;

  return (
    <Card className="mb-4 overflow-hidden text-sm">
      <div role="status" aria-live="polite">
        {!online && (
          <p className="flex items-start gap-2.5 bg-amber-100 px-4 py-3 font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-100">
            <CloudOff className="mt-0.5 size-4 shrink-0" /> {t("offline.banner")}
          </p>
        )}
        {needsInternet && (
          <p className="flex items-start gap-2.5 bg-red-50 px-4 py-3 font-semibold text-red-700 dark:bg-red-900/30 dark:text-red-200">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <span className="flex-1">{t("offline.needsInternet")}</span>
            <button type="button" onClick={() => setNeedsInternet(false)} aria-label={t("common.cancel")}>
              <X className="size-4" />
            </button>
          </p>
        )}
        {others > 0 && <p className="px-4 py-3 text-zinc-500">{t("offline.others", { n: others })}</p>}
      </div>

      {failed.length > 0 && (
        <ul className="divide-y divide-zinc-100 dark:divide-ink-800">
          {failed.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
              <div className="min-w-0 flex-1 basis-56">
                <Label entry={e} />
                <p className="text-xs font-semibold text-red-600">{errorText(t, e)}</p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => void retry(e.id)}>
                <RefreshCw className="size-4" />
                {e.error?.code === "price_changed" ? t("offline.acceptPrice") : t("common.retry")}
              </Button>
              <Button size="sm" variant="danger" onClick={() => window.confirm(t("offline.discardConfirm")) && void discard(e.id)}>
                <Trash2 className="size-4" /> {t("common.delete")}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {waiting.length > 0 && (
        <details className="border-t border-zinc-100 dark:border-ink-800">
          <summary className="flex cursor-pointer items-center gap-2.5 px-4 py-3 font-semibold">
            <UploadCloud className="size-4 shrink-0" />
            <span className="flex-1">{t("offline.waiting", { n: waiting.length })}</span>
            {online && (
              <Button size="sm" variant="secondary" loading={syncing} onClick={(e) => (e.preventDefault(), void flush())}>
                {t("offline.sendNow")}
              </Button>
            )}
          </summary>
          <ul className="max-h-64 divide-y divide-zinc-100 overflow-y-auto dark:divide-ink-800">
            {waiting.map((e) => (
              <li key={e.id} className="px-4 py-2">
                <Label entry={e} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}

function Label({ entry: { op, number, occurredAt } }: { entry: Entry }) {
  const { t } = useTranslation();
  const n = number ?? "—";
  const text =
    op.kind === "order.create"
      ? t("offline.op.orderCreate", { name: op.body.contact_name, total: money(op.body.expected_total) })
      : op.kind === "order.status"
        ? t("offline.op.orderStatus", { n, status: t(`status.${op.status}`) })
        : op.kind === "order.paid"
          ? t("offline.op.orderPaid", { n })
          : op.kind === "stock.bulk"
            ? t("offline.op.stockBulk", { n: op.body.items.length })
            : op.kind === "stock.movement"
              ? t("offline.op.stockMovement", { kind: t(`stock.${op.body.kind}`), qty: op.body.qty })
              : t(op.action === "check-in" ? "attendance.checkIn" : "attendance.checkOut");
  return (
    <p>
      <span className="font-medium">{text}</span> <span className="text-xs text-zinc-500">{dateTime(occurredAt)}</span>
    </p>
  );
}

function errorText(t: ReturnType<typeof useTranslation>["t"], { error }: Entry): string {
  const code = KNOWN_ERRORS.find((c) => c === error?.code);
  if (!code) return t("offline.error.other", { code: error?.code });
  return t(`offline.error.${code}`, { detail: code === "price_changed" ? money(Number(error?.detail)) : error?.detail });
}
