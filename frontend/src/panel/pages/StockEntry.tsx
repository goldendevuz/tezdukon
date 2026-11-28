import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { Check, Download, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { qty as fmtQty } from "../../shared/format";
import { pick } from "../../shared/i18n";
import type { Category, StockProgress, StockRow } from "../../shared/types";
import { Button, Card, Spinner } from "../../shared/ui";
import { useMe } from "../App";
import { submit } from "../offline/outbox";
import { api } from "../session";
import { downloadCsv, parseCsv, parseQty } from "../csv";
import { BackLink, CheckPill, Chip, ChipRow, Notice, PageHeader, SearchInput } from "../components/kit";
import { ProgressBar } from "./Tasks";

type Mode = "count" | "receipt";
type Drafts = Record<string, string>;
type Expiry = Record<string, string>;

const CHUNK = 200;

/**
 * Omborni tez to'ldirish: bitta jadval, Enter bilan keyingi qatorga, toifalar bo'yicha progress,
 * CSV orqali Excel'da to'ldirish. Qoralamalar brauzerda saqlanadi — sahifa yangilansa yo'qolmaydi.
 */
export function StockEntry() {
  const { t } = useTranslation();
  const { tenant } = useMe();
  const qc = useQueryClient();
  const storageKey = (m: Mode) => `tz.stockentry.${tenant.id}.${m}`;

  const [mode, setMode] = useState<Mode>("count");
  const [drafts, setDrafts] = useState<Record<Mode, Drafts>>({ count: {}, receipt: {} });
  const [expiry, setExpiry] = useState<Expiry>({});
  const [category, setCategory] = useState<string>("all");
  const [q, setQ] = useState("");
  const [onlyUncounted, setOnlyUncounted] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  // Qoralamalarni tiklash
  useEffect(() => {
    try {
      setDrafts({
        count: JSON.parse(localStorage.getItem(storageKey("count")) ?? "{}"),
        receipt: JSON.parse(localStorage.getItem(storageKey("receipt")) ?? "{}"),
      });
    } catch {
      /* buzilgan qoralama — e'tiborsiz */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant.id]);
  useEffect(() => {
    try {
      (["count", "receipt"] as const).forEach((m) => {
        const d = drafts[m];
        if (Object.keys(d).length) localStorage.setItem(storageKey(m), JSON.stringify(d));
        else localStorage.removeItem(storageKey(m));
      });
    } catch {
      /* xotira yopiq */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drafts]);

  const rows = useQuery({ queryKey: ["stock"], queryFn: () => api.get<StockRow[]>("/api/stock") });
  const categories = useQuery({ queryKey: ["categories"], queryFn: () => api.get<Category[]>("/api/categories") });
  const progress = useQuery({ queryKey: ["stock-progress"], queryFn: () => api.get<StockProgress>("/api/stock/progress") });

  const current = drafts[mode];
  const dirtyCount = Object.values(current).filter((v) => v.trim() !== "").length;
  const invalidIds = useMemo(
    () => new Set(Object.entries(current).filter(([, v]) => v.trim() !== "" && parseQty(v) === null).map(([id]) => id)),
    [current],
  );

  // Saqlanmagan o'zgarishlar bilan yopishdan oldin ogohlantirish
  useEffect(() => {
    if (!dirtyCount) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = t("stockEntry.unsavedWarn");
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirtyCount, t]);

  const inCategory = (r: StockRow) =>
    category === "all" || (category === "none" ? r.category_id === null : r.category_id === category);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows.data ?? []).filter(
      (r) =>
        inCategory(r) &&
        (!onlyUncounted || !r.counted) &&
        (!needle || r.name_ru.toLowerCase().includes(needle) || r.name_uz.toLowerCase().includes(needle) || r.barcode?.includes(needle)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.data, category, q, onlyUncounted]);

  const setDraft = (id: string, value: string) =>
    setDrafts((prev) => {
      const next = { ...prev[mode] };
      if (value === "") delete next[id];
      else next[id] = value;
      return { ...prev, [mode]: next };
    });

  const save = useMutation({
    mutationFn: async () => {
      const items = Object.entries(current)
        .filter(([, v]) => v.trim() !== "")
        .map(([id, v]) => ({
          product_id: id,
          qty: String(parseQty(v)),
          ...(mode === "receipt" && expiry[id] ? { expires_on: expiry[id] } : {}),
        }));
      let saved = 0;
      let unchanged = 0;
      let queued = 0;
      for (let i = 0; i < items.length; i += CHUNK) {
        const part = items.slice(i, i + CHUNK);
        const res = await submit<{ saved: number; unchanged: number }>({ kind: "stock.bulk", body: { mode, items: part } });
        saved += res?.saved ?? 0;
        unchanged += res?.unchanged ?? 0;
        queued += res ? 0 : part.length;
        // Saqlangan qismni qoralamadan darhol olib tashlaymiz: xato bo'lsa takror yozilmaydi
        const done = new Set(items.slice(i, i + CHUNK).map((x) => x.product_id));
        setDrafts((prev) => ({ ...prev, [mode]: Object.fromEntries(Object.entries(prev[mode]).filter(([id]) => !done.has(id))) }));
      }
      return { saved, unchanged, queued };
    },
    onSuccess: (res) => {
      setExpiry({});
      if (res.queued) return setMessage({ tone: "warn", text: t("offline.queued", { n: res.queued }) });
      setMessage({ tone: "ok", text: t("stockEntry.saved", res) });
      ["stock", "stock-progress", "tasks", "products"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    },
    onError: () => setMessage({ tone: "error", text: t("common.error") }),
  });

  const focusRow = (index: number) => {
    const el = inputs.current[index];
    el?.focus();
    el?.select();
  };

  const exportCsv = () => {
    const data = (rows.data ?? []).filter(inCategory).map((r) => [
      r.product_id,
      pick(r),
      r.barcode ?? "",
      r.unit,
      r.counted ? r.qty : "",
      "",
    ]);
    downloadCsv("tezdukon-ombor.csv", [["id", "name", "barcode", "unit", "current", "new"], ...data]);
  };

  const importCsv = async (file: File) => {
    const table = parseCsv(await file.text());
    if (table.length < 2) return;
    const header = table[0].map((h) => h.trim().toLowerCase());
    const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
    const idCol = col("id");
    const barcodeCol = col("barcode", "shtrix-kod");
    const qtyCol = col("new", "yangi", "qty", "новый", "количество");
    if (qtyCol < 0 || (idCol < 0 && barcodeCol < 0)) {
      setMessage({ tone: "error", text: t("stockEntry.csvHelp") });
      return;
    }
    const byId = new Map((rows.data ?? []).map((r) => [String(r.product_id), r]));
    const byBarcode = new Map((rows.data ?? []).filter((r) => r.barcode).map((r) => [r.barcode as string, r]));
    const next: Drafts = { ...current };
    let loaded = 0;
    let skipped = 0;
    for (const line of table.slice(1)) {
      const raw = (line[qtyCol] ?? "").trim();
      if (raw === "") continue;
      const row = (idCol >= 0 && byId.get((line[idCol] ?? "").trim())) || (barcodeCol >= 0 ? byBarcode.get((line[barcodeCol] ?? "").trim()) : undefined);
      if (!row) {
        skipped++;
        continue;
      }
      next[row.product_id] = raw;
      loaded++;
    }
    setDrafts((prev) => ({ ...prev, [mode]: next }));
    setMessage({
      tone: skipped ? "warn" : "ok",
      text: [t("stockEntry.csvLoaded", { n: loaded }), skipped ? t("stockEntry.csvSkipped", { n: skipped }) : ""].filter(Boolean).join(" · "),
    });
  };

  const total = progress.data?.total ?? 0;
  const counted = progress.data?.counted ?? 0;
  const activeProgress = progress.data?.categories.find((c) => c.category_id === (category === "none" ? null : category));
  const categoryComplete = category !== "all" && !!activeProgress && activeProgress.counted >= activeProgress.total;
  const unit = (r: StockRow) => (r.unit === "kg" ? t("common.kg") : t("common.pcs"));

  return (
    <div className="space-y-5 pb-24">
      <BackLink to="/stock">{t("stock.title")}</BackLink>
      <PageHeader title={t("stockEntry.title")} subtitle={t("stockEntry.subtitle")} />

      <Card className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-extrabold">{t("stockEntry.progress", { counted, total })}</span>
          <span className="tabular text-zinc-500">{total ? Math.round((counted / total) * 100) : 0}%</span>
        </div>
        <ProgressBar done={counted} total={total} />
        <div className="grid gap-3 sm:grid-cols-2">
          {(["count", "receipt"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={clsx(
                "rounded-2xl border-2 p-3 text-left transition",
                mode === m ? "border-ink-950 bg-sun text-ink-950 shadow-[3px_4px_0_var(--shade)] [&>span:last-child]:text-ink-950/75" : "border-ink-950/15 bg-mist hover:border-[var(--line)] dark:border-ink-700 dark:bg-ink-800",
              )}
            >
              <span className="block text-sm font-extrabold">{t(m === "count" ? "stockEntry.modeCount" : "stockEntry.modeReceipt")}</span>
              <span className="block text-xs text-zinc-500">{t(m === "count" ? "stockEntry.modeCountHint" : "stockEntry.modeReceiptHint")}</span>
            </button>
          ))}
        </div>
      </Card>

      <ChipRow>
        <CategoryChip active={category === "all"} onClick={() => setCategory("all")} label={t("common.all")} counted={counted} total={total} />
        {(progress.data?.categories ?? []).map((c) => {
          const cat = categories.data?.find((x) => x.id === c.category_id);
          return (
            <CategoryChip
              key={c.category_id ?? "none"}
              active={category === (c.category_id ?? "none")}
              onClick={() => setCategory(c.category_id ?? "none")}
              label={cat ? pick(cat) : pick(c)}
              counted={c.counted}
              total={c.total}
            />
          );
        })}
      </ChipRow>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("common.search")} className="min-w-0 flex-1 basis-56 sm:max-w-xs" />
        {mode === "count" && (
          <CheckPill checked={onlyUncounted} onChange={setOnlyUncounted}>
            {t("stockEntry.onlyUncounted")}
          </CheckPill>
        )}
        <div className="ml-auto flex flex-wrap gap-3">
          <Button size="sm" variant="secondary" className="whitespace-nowrap" onClick={exportCsv} title={t("stockEntry.csvHelp")}>
            <Download className="size-4" /> {t("stockEntry.csvDownload")}
          </Button>
          <Button size="sm" variant="secondary" className="whitespace-nowrap" onClick={() => fileInput.current?.click()} title={t("stockEntry.csvHelp")}>
            <Upload className="size-4" /> {t("stockEntry.csvUpload")}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importCsv(f);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      <Card className="overflow-hidden">
        {rows.isLoading ? (
          <Spinner />
        ) : !visible.length ? (
          <p className="flex items-center justify-center gap-2 px-4 py-12 text-sm text-zinc-500">
            {categoryComplete && <Check className="size-4 text-emerald-600" />}
            {categoryComplete ? t("stockEntry.done") : t("common.empty")}
          </p>
        ) : (
          <ul className="rows">
            {visible.map((r, index) => {
              const draft = current[r.product_id] ?? "";
              const invalid = invalidIds.has(r.product_id);
              return (
                <li key={r.product_id} className={clsx("flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5", draft && !invalid && "bg-sun/20")}>
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="text-sm font-bold">{pick(r)}</p>
                    <p className="tabular text-xs text-zinc-500">
                      {r.counted ? `${t("stockEntry.current")}: ${fmtQty(r.qty, r.unit)}` : <span className="text-amber-600">{t("stockEntry.zeroHint")}</span>}
                    </p>
                  </div>
                  {mode === "receipt" && (
                    <input
                      type="date"
                      aria-label={t("stockEntry.expires")}
                      title={t("stockEntry.expires")}
                      value={expiry[r.product_id] ?? ""}
                      onChange={(e) => setExpiry((prev) => ({ ...prev, [r.product_id]: e.target.value }))}
                      className="h-10 rounded-xl border-2 border-ink-950/20 bg-white px-2 text-sm focus:border-ink-950 focus:outline-none dark:border-ink-700 dark:bg-ink-900 dark:focus:border-brand-300"
                    />
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      ref={(el) => {
                        inputs.current[index] = el;
                      }}
                      inputMode="decimal"
                      enterKeyHint="next"
                      autoComplete="off"
                      placeholder="—"
                      aria-label={pick(r)}
                      value={draft}
                      onChange={(e) => setDraft(r.product_id, e.target.value.replace(/[^\d.,]/g, ""))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === "ArrowDown") {
                          e.preventDefault();
                          focusRow(index + 1);
                        } else if (e.key === "ArrowUp") {
                          e.preventDefault();
                          focusRow(index - 1);
                        }
                      }}
                      className={clsx(
                        "tabular h-11 w-28 rounded-xl border-2 bg-white px-3 text-right text-base font-extrabold transition focus:shadow-[2px_3px_0_var(--color-brand-500)] focus:outline-none dark:bg-ink-900",
                        invalid ? "border-coral" : "border-ink-950/20 focus:border-ink-950 dark:border-ink-700 dark:focus:border-brand-300",
                      )}
                    />
                    <span className="w-8 text-xs text-zinc-500">{unit(r)}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {dirtyCount > 0 && (
        <div className="fixed inset-x-0 bottom-24 z-10 px-3 lg:bottom-4 lg:left-[17.5rem] lg:px-6 xl:px-8">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 rounded-[28px] border-2 border-ink-950 bg-ink-950 p-3 text-white shadow-[4px_5px_0_var(--color-brand-500)] dark:bg-white dark:text-ink-950">
            <span className="tabular px-2 text-sm font-semibold">{t("stockEntry.changes", { n: dirtyCount })}</span>
            {invalidIds.size > 0 && <span className="text-xs font-semibold text-red-400">{invalidIds.size} ✕</span>}
            <Button size="sm" variant="ghost" className="ml-auto text-white! hover:bg-white/10! dark:text-ink-950! dark:hover:bg-ink-950/10!" onClick={() => setDrafts((p) => ({ ...p, [mode]: {} }))}>
              {t("stockEntry.discard")}
            </Button>
            <Button size="md" loading={save.isPending} disabled={invalidIds.size > 0} onClick={() => save.mutate()}>
              {save.isPending ? t("stockEntry.saving") : t("stockEntry.save")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function CategoryChip({ active, onClick, label, counted, total }: { active: boolean; onClick: () => void; label: string; counted: number; total: number }) {
  const complete = total > 0 && counted >= total;
  return (
    <Chip active={active} onClick={onClick}>
      {label}
      <span className={clsx("tabular text-xs", complete ? "text-emerald-600" : "opacity-60")}>
        {complete ? <Check className="inline size-3.5" /> : `${counted}/${total}`}
      </span>
    </Chip>
  );
}
