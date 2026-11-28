import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { Boxes, ListPlus, Search } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { money, qty } from "../../shared/format";
import { pick } from "../../shared/i18n";
import type { StockRow } from "../../shared/types";
import { Button, Card, Empty, Field, Input, Spinner } from "../../shared/ui";
import { submit } from "../offline/outbox";
import { api } from "../session";

type Kind = "receipt" | "writeoff" | "adjustment";

export function Stock() {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<StockRow | null>(null);
  const rows = useQuery({ queryKey: ["stock"], queryFn: () => api.get<StockRow[]>("/api/stock") });

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows.data ?? []).filter(
      (r) => !needle || r.name_ru.toLowerCase().includes(needle) || r.name_uz.toLowerCase().includes(needle),
    );
  }, [rows.data, q]);

  const value = (rows.data ?? []).reduce((sum, r) => sum + Math.max(0, Number(r.qty)) * r.cost_price, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("stock.title")}</h1>
          <p className="text-sm text-zinc-500">
            {t("stock.value")}: <span className="tabular font-semibold text-zinc-700 dark:text-zinc-300">{money(value)}</span>
          </p>
        </div>
        <Link to="/stock/entry" className="sm:ml-auto">
          <Button variant="secondary">
            <ListPlus className="size-4" /> {t("stockEntry.title")}
          </Button>
        </Link>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("common.search")} className="pl-9" />
        </div>
      </div>

      {selected && <MovementForm row={selected} onClose={() => setSelected(null)} />}

      <Card className="overflow-hidden">
        {rows.isLoading ? (
          <Spinner />
        ) : !filtered.length ? (
          <Empty icon={<Boxes className="size-10" />} title={t("common.empty")} />
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-ink-800">
            {filtered.map((r) => {
              const n = Number(r.qty);
              return (
                <li key={r.product_id}>
                  <button
                    type="button"
                    onClick={() => setSelected(r)}
                    className={clsx(
                      "flex w-full items-center gap-4 px-5 py-3 text-left transition hover:bg-zinc-50 dark:hover:bg-ink-800/60",
                      selected?.product_id === r.product_id && "bg-brand-50/60 dark:bg-brand-900/20",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate font-medium">{pick(r)}</span>
                    <span
                      className={clsx(
                        "tabular font-semibold",
                        n < 0 && "text-red-600",
                        n === 0 && "text-zinc-400",
                      )}
                    >
                      {qty(r.qty, r.unit)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

function MovementForm({ row, onClose }: { row: StockRow; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [kind, setKind] = useState<Kind>("receipt");
  const [amount, setAmount] = useState("");
  const [unitCost, setUnitCost] = useState(row.cost_price ? String(row.cost_price) : "");
  const [expires, setExpires] = useState("");
  const [note, setNote] = useState("");

  const save = useMutation({
    mutationFn: () =>
      submit({
        kind: "stock.movement",
        body: {
          product_id: row.product_id,
          kind,
          qty: amount.replace(",", "."),
          unit_cost: kind === "receipt" && unitCost ? Number(unitCost) : null,
          expires_on: kind === "receipt" && expires ? expires : null,
          note: note || null,
        },
      }),
    onSuccess: (sent) => {
      if (!sent) return onClose();
      qc.invalidateQueries({ queryKey: ["stock"] });
      qc.invalidateQueries({ queryKey: ["products"] });
      onClose();
    },
  });

  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-bold">{pick(row)}</p>
          <p className="tabular text-sm text-zinc-500">{qty(row.qty, row.unit)}</p>
        </div>
        <div className="flex rounded-xl bg-zinc-100 p-1 text-sm font-semibold dark:bg-ink-800">
          {(["receipt", "writeoff", "adjustment"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={clsx(
                "rounded-lg px-3 py-1.5 transition",
                kind === k ? "bg-white shadow-sm dark:bg-ink-700" : "text-zinc-500",
              )}
            >
              {t(`stock.${k}`)}
            </button>
          ))}
        </div>
      </div>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate();
        }}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Field label={kind === "adjustment" ? t("stock.counted") : t("stock.qty")}>
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus />
        </Field>
        {kind === "receipt" && (
          <>
            <Field label={t("stock.unitCost")}>
              <Input inputMode="numeric" value={unitCost} onChange={(e) => setUnitCost(e.target.value.replace(/\D/g, ""))} />
            </Field>
            <Field label={t("stock.expires")}>
              <Input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
            </Field>
          </>
        )}
        <Field label={t("stock.note")}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
          <Button type="submit" loading={save.isPending}>
            {t("common.save")}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
        </div>
      </form>
    </Card>
  );
}
