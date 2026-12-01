import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { Eye, EyeOff, ImagePlus, Loader2, Package, Pencil, Plus, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { money, qty } from "../../shared/format";
import { pick } from "../../shared/i18n";
import type { Category, Page, Product } from "../../shared/types";
import { Button, Card, Empty, Field, Input, Select, Spinner } from "../../shared/ui";
import { AiTranslate } from "../components/AiTranslate";
import { CheckPill, PageHeader, SearchInput } from "../components/kit";
import { api } from "../session";

export function Products() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const noPrice = params.get("no_price") === "1";
  const categoryId = params.get("category") ?? "";
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const categories = useQuery({ queryKey: ["categories"], queryFn: () => api.get<Category[]>("/api/categories") });
  const search = new URLSearchParams({ limit: "500" });
  if (q.trim()) search.set("q", q.trim());
  if (noPrice) search.set("no_price", "true");
  if (categoryId) search.set("category_id", categoryId);

  const products = useQuery({
    queryKey: ["products", q, noPrice, categoryId],
    queryFn: () => api.get<Page<Product>>(`/api/products?${search}`),
    placeholderData: keepPreviousData,
  });

  const update = useMutation({
    mutationFn: ({ id, ...body }: Partial<Product> & { id: string }) =>
      api.patch<Product>(`/api/products/${id}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const catName = (id: string | null) => {
    const c = categories.data?.find((x) => x.id === id);
    return c ? pick(c) : "—";
  };

  return (
    <div className="space-y-5">
      <PageHeader title={t("products.title")} subtitle={products.data && t("products.count", { n: products.data.total })}>
        <Button onClick={() => setCreating(true)}>
          <Plus className="size-4" /> {t("products.new")}
        </Button>
      </PageHeader>

      <div className="flex flex-wrap gap-3">
        <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("common.search")} className="min-w-0 flex-1 basis-56 sm:max-w-xs" />
        <div className="w-full sm:w-56">
          <Select value={categoryId} onChange={(e) => setParam("category", e.target.value || null)}>
            <option value="">{t("common.all")}</option>
            {categories.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {pick(c)}
              </option>
            ))}
          </Select>
        </div>
        <CheckPill checked={noPrice} onChange={(v) => setParam("no_price", v ? "1" : null)}>
          {t("products.onlyNoPrice")}
        </CheckPill>
      </div>

      <AiTranslate />

      {creating && categories.data && (
        <NewProduct categories={categories.data} onClose={() => setCreating(false)} />
      )}
      {editing && categories.data && (
        <EditProduct key={editing.id} product={editing} categories={categories.data} onClose={() => setEditing(null)} />
      )}

      <Card className="overflow-hidden">
        {products.isLoading ? (
          <Spinner />
        ) : !products.data?.items.length ? (
          <Empty icon={<Package className="size-10" />} title={t("common.empty")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-sm md:table-auto">
              <thead className="rule-b bg-mist text-left text-xs font-extrabold text-ink-950 dark:bg-ink-800 dark:text-zinc-300">
                <tr>
                  <th className="px-3 py-3 sm:px-4">{t("products.name")}</th>
                  <th className="hidden px-4 py-3 md:table-cell">{t("products.category")}</th>
                  <th className="hidden w-28 px-4 py-3 text-right sm:table-cell">{t("products.stock")}</th>
                  <th className="w-24 px-2 py-3 text-right sm:w-40 sm:px-4">{t("products.price")}</th>
                  <th className="w-12 px-2 py-3 text-center sm:w-14 sm:px-4">
                    <span className="sr-only sm:not-sr-only">{t("products.inShop")}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="rows">
                {products.data.items.map((p) => (
                  <tr key={p.id} className={clsx("transition hover:bg-mist/70 dark:hover:bg-ink-800/50", !p.show_in_shop && "opacity-55")}>
                    <td className="px-3 py-2.5 sm:px-4">
                      <div className="flex items-center gap-2 sm:gap-3">
                        <ProductImage product={p} />
                        <div className="min-w-0">
                          <p className="font-bold break-words">{pick(p)}</p>
                          {p.barcode && <p className="tabular text-xs text-zinc-400">{p.barcode}</p>}
                          {p.stock !== null && (
                            <p className={clsx("tabular text-xs sm:hidden", Number(p.stock) < 0 ? "font-bold text-red-600" : "text-zinc-500")}>
                              {qty(p.stock, p.unit)}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-4 py-2.5 text-zinc-500 md:table-cell">{catName(p.category_id)}</td>
                    <td
                      className={clsx(
                        "tabular hidden px-4 py-2.5 text-right whitespace-nowrap sm:table-cell",
                        p.stock !== null && Number(p.stock) < 0 && "font-semibold text-red-600",
                      )}
                    >
                      {p.stock === null ? "—" : qty(p.stock, p.unit)}
                    </td>
                    <td className="px-1 py-1.5 text-right sm:px-4">
                      <PriceInput key={p.price} value={p.price} onSave={(price) => update.mutate({ id: p.id, price })} />
                    </td>
                    <td className="px-1 py-2.5 text-center sm:px-4">
                      <button type="button" title={t("common.edit")} onClick={() => setEditing(p)} className="rounded-full border-2 border-transparent p-1.5 text-zinc-500 transition hover:border-[var(--line)] hover:bg-white dark:hover:bg-ink-800">
                        <Pencil className="size-4" />
                      </button>
                      <button
                        type="button"
                        title={p.show_in_shop ? t("products.inShop") : t("products.hidden")}
                        onClick={() => update.mutate({ id: p.id, show_in_shop: !p.show_in_shop })}
                        className="rounded-full border-2 border-transparent p-1.5 text-zinc-500 transition hover:border-[var(--line)] hover:bg-white dark:hover:bg-ink-800"
                      >
                        {p.show_in_shop ? <Eye className="size-4 text-brand-500" /> : <EyeOff className="size-4" />}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/** Rasm: bosilsa fayl tanlanadi va yuklanadi (backend WebP'ga o'giradi); x — o'chirish. */
function ProductImage({ product }: { product: Product }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(false);
  const done = () => qc.invalidateQueries({ queryKey: ["products"] });

  const upload = useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api.upload<Product>(`/api/products/${product.id}/image`, form);
    },
    onSuccess: () => {
      setError(false);
      done();
    },
    onError: () => setError(true),
  });
  const remove = useMutation({
    mutationFn: () => api.delete<Product>(`/api/products/${product.id}/image`),
    onSuccess: done,
  });

  return (
    <div className="group relative size-11 shrink-0">
      <button
        type="button"
        title={t("products.uploadImage")}
        onClick={() => input.current?.click()}
        className={clsx(
          "flex size-11 items-center justify-center overflow-hidden rounded-xl border-2 transition",
          error ? "border-coral" : "border-ink-950/15 hover:border-[var(--line)] dark:border-ink-700",
          !product.image_url && "bg-mist text-zinc-400 dark:bg-ink-800",
        )}
      >
        {upload.isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : product.image_url ? (
          <img src={product.image_url} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          <ImagePlus className="size-4" />
        )}
      </button>
      {product.image_url && !upload.isPending && (
        <button
          type="button"
          title={t("products.removeImage")}
          onClick={() => remove.mutate()}
          className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-ink-950 text-white sm:hidden sm:group-hover:flex"
        >
          <X className="size-3" />
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload.mutate(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/** Jadvalda narxni joyida tahrirlash: Enter yoki fokusdan chiqqanda saqlanadi. */
function PriceInput({ value, onSave }: { value: number; onSave: (v: number) => void }) {
  const [draft, setDraft] = useState(value ? String(value) : "");
  const commit = () => {
    const n = Number(draft.replace(/\s/g, "")) || 0;
    if (n !== value) onSave(n);
  };
  return (
    <input
      inputMode="numeric"
      value={draft}
      placeholder="0"
      onChange={(e) => setDraft(e.target.value.replace(/[^\d\s]/g, ""))}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      title={value ? money(value) : undefined}
      className={clsx(
        "tabular h-10 w-20 rounded-xl sm:w-full border-2 border-transparent bg-transparent px-2 text-right font-extrabold transition hover:border-ink-950/20 focus:border-ink-950 focus:bg-white focus:shadow-[2px_3px_0_var(--color-brand-500)] focus:outline-none dark:hover:border-ink-700 dark:focus:border-brand-300 dark:focus:bg-ink-900",
        !value && "border-sun! bg-sun/15 placeholder:text-amber-600",
      )}
    />
  );
}

function NewProduct({ categories, onClose }: { categories: Category[]; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [form, setForm] = useState({ name_uz: "", name_ru: "", category_id: "", unit: "pcs", price: "" });
  const create = useMutation({
    mutationFn: () =>
      api.post<Product>("/api/products", {
        ...form,
        category_id: form.category_id || null,
        price: Number(form.price) || 0,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      onClose();
    },
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <Card className="p-5">
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          create.mutate();
        }}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <Field label={t("products.nameUz")}>
          <Input value={form.name_uz} onChange={set("name_uz")} required />
        </Field>
        <Field label={t("products.nameRu")}>
          <Input value={form.name_ru} onChange={set("name_ru")} required />
        </Field>
        <Field label={t("products.category")}>
          <Select value={form.category_id} onChange={set("category_id")}>
            <option value="">—</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {pick(c)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("products.unit")}>
          <Select value={form.unit} onChange={set("unit")}>
            <option value="pcs">{t("common.pcs")}</option>
            <option value="kg">{t("common.kg")}</option>
          </Select>
        </Field>
        <Field label={t("products.price")}>
          <Input inputMode="numeric" value={form.price} onChange={set("price")} />
        </Field>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-5">
          <Button type="submit" loading={create.isPending}>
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

function EditProduct({ product, categories, onClose }: { product: Product; categories: Category[]; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [form, setForm] = useState({
    name_uz: product.name_uz,
    name_ru: product.name_ru,
    category_id: product.category_id ?? "",
    unit: product.unit,
    price: String(product.price ?? ""),
  });
  const save = useMutation({
    mutationFn: () =>
      api.patch<Product>(`/api/products/${product.id}`, {
        name_uz: form.name_uz.trim(),
        name_ru: form.name_ru.trim(),
        category_id: form.category_id || null,
        unit: form.unit,
        price: Number(form.price) || 0,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      onClose();
    },
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <Card className="p-5">
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate();
        }}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <Field label={t("products.nameUz")}>
          <Input value={form.name_uz} onChange={set("name_uz")} required />
        </Field>
        <Field label={t("products.nameRu")}>
          <Input value={form.name_ru} onChange={set("name_ru")} required />
        </Field>
        <Field label={t("products.category")}>
          <Select value={form.category_id} onChange={set("category_id")}>
            <option value="">—</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {pick(c)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("products.unit")}>
          <Select value={form.unit} onChange={set("unit")}>
            <option value="pcs">{t("common.pcs")}</option>
            <option value="kg">{t("common.kg")}</option>
          </Select>
        </Field>
        <Field label={t("products.price")}>
          <Input inputMode="numeric" value={form.price} onChange={set("price")} />
        </Field>
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-5">
          <Button type="submit" disabled={save.isPending}>
            {t("common.save")}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          {save.isError && <p className="text-sm font-semibold text-red-600">{t("common.error")}</p>}
        </div>
      </form>
    </Card>
  );
}
