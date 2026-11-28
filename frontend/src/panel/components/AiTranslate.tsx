import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Card, Input } from "../../shared/ui";
import { api } from "../session";

interface Suggestion {
  product_id: string;
  name_ru: string;
  name_uz: string;
  description_uz: string;
}

/** AI taklif qiladi, xodim ko'rib tuzatadi va faqat tasdiqlaganda saqlanadi. */
export function AiTranslate() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [rows, setRows] = useState<Suggestion[]>([]);
  const status = useQuery({
    queryKey: ["ai-status"],
    queryFn: () => api.get<{ enabled: boolean; pending: number }>("/api/ai/status"),
  });
  const suggest = useMutation({
    mutationFn: () => api.post<Suggestion[]>("/api/ai/products/suggest", {}),
    onSuccess: setRows,
  });
  const save = useMutation({
    mutationFn: async () => {
      for (const { product_id, name_uz, description_uz } of rows) {
        await api.patch(`/api/products/${product_id}`, { name_uz, description_uz });
        setRows((prev) => prev.filter((r) => r.product_id !== product_id));
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["ai-status"] });
    },
  });
  const edit = (id: string, key: "name_uz" | "description_uz", value: string) =>
    setRows((prev) => prev.map((r) => (r.product_id === id ? { ...r, [key]: value } : r)));

  if (!status.data?.enabled || (!status.data.pending && !rows.length)) return null;

  return (
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">{t("ai.title")}</h2>
          <p className="text-sm text-zinc-500">{t("ai.pending", { n: status.data.pending })}</p>
        </div>
        <Button variant="secondary" loading={suggest.isPending} disabled={save.isPending} onClick={() => suggest.mutate()}>
          <Sparkles className="size-4" /> {t("ai.suggest")}
        </Button>
      </div>
      {(suggest.isError || save.isError) && <p role="alert" className="text-sm text-red-600">{t("ai.failed")}</p>}
      {rows.length > 0 && (
        <>
          <p className="rounded-2xl border-2 border-ink-950 bg-sun px-4 py-2 text-sm font-bold text-ink-950">{t("ai.check")}</p>
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.product_id} className="space-y-2">
                <p className="text-sm font-semibold">{r.name_ru}</p>
                <Input aria-label={t("products.nameUz")} value={r.name_uz} onChange={(e) => edit(r.product_id, "name_uz", e.target.value)} />
                <Input aria-label={t("ai.description")} value={r.description_uz} onChange={(e) => edit(r.product_id, "description_uz", e.target.value)} />
              </li>
            ))}
          </ul>
          <Button loading={save.isPending} disabled={rows.some((r) => !r.name_uz.trim())} onClick={() => save.mutate()}>
            {t("ai.save", { n: rows.length })}
          </Button>
        </>
      )}
    </Card>
  );
}
