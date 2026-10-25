import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { Pencil, Plus, Send, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../shared/api";
import type { Payroll, Role, User } from "../../shared/types";
import { Badge, Button, Card, Empty, Field, Input, Spinner } from "../../shared/ui";
import { useMe } from "../App";
import { monthOf, todayIn } from "../hr";
import { api } from "../session";

const ROLES: Role[] = ["admin", "operator", "warehouse", "cashier", "courier", "owner"];

export function Staff() {
  const { t } = useTranslation();
  const { user: me } = useMe();
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const users = useQuery({ queryKey: ["users"], queryFn: () => api.get<User[]>("/api/users") });
  const canManage = me.roles.includes("owner") || me.roles.includes("admin");

  const update = useMutation({
    mutationFn: ({ id, ...body }: Partial<User> & { id: number }) => api.patch<User>(`/api/users/${id}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }),
  });

  const toggleRole = (u: User, role: Role) =>
    update.mutate({
      id: u.id,
      roles: u.roles.includes(role) ? u.roles.filter((r) => r !== role) : [...u.roles, role],
    });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t("staff.title")}</h1>
        {canManage && (
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" /> {t("staff.new")}
          </Button>
        )}
      </div>

      {creating && <NewUser onClose={() => setCreating(false)} />}

      {users.isLoading ? (
        <Spinner />
      ) : !users.data?.length ? (
        <Empty icon={<UserRound className="size-10" />} title={t("common.empty")} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {users.data.map((u) => (
            <Card key={u.id} className={clsx("p-5", !u.is_active && "opacity-60")}>
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-sm font-bold text-white">
                  {u.full_name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{u.full_name}</p>
                  <a href={`tel:${u.phone}`} className="tabular text-sm text-zinc-500">
                    {u.phone}
                  </a>
                </div>
                <Badge tone={u.telegram_id ? "green" : "gray"}>
                  <Send className="size-3" /> {u.telegram_id ? t("staff.linked") : t("staff.notLinked")}
                </Badge>
                {canManage && (!u.roles.includes("owner") || me.roles.includes("owner")) && (
                  <button
                    type="button"
                    title={t("staff.edit")}
                    onClick={() => setEditingId(editingId === u.id ? null : u.id)}
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-ink-800"
                  >
                    <Pencil className="size-4" />
                  </button>
                )}
              </div>
              {editingId === u.id && <EditUserLoader user={u} onClose={() => setEditingId(null)} />}
              <div className="mt-4 flex flex-wrap gap-1.5">
                {ROLES.map((r) => {
                  const on = u.roles.includes(r);
                  const locked = !canManage || (r === "owner" && !me.roles.includes("owner"));
                  return (
                    <button
                      key={r}
                      type="button"
                      disabled={locked || update.isPending}
                      onClick={() => toggleRole(u, r)}
                      className={clsx(
                        "rounded-full px-2.5 py-1 text-xs font-semibold transition disabled:cursor-default",
                        on
                          ? "bg-brand-500 text-white"
                          : "bg-zinc-100 text-zinc-500 hover:bg-zinc-200 dark:bg-ink-800 dark:hover:bg-ink-700",
                        locked && !on && "hidden",
                      )}
                    >
                      {t(`staff.role.${r}`)}
                    </button>
                  );
                })}
              </div>
              {canManage && u.id !== me.id && (
                <label className="mt-4 flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
                  <input
                    type="checkbox"
                    className="accent-brand-500"
                    checked={u.is_active}
                    onChange={(e) => update.mutate({ id: u.id, is_active: e.target.checked })}
                  />
                  {t("staff.active")}
                </label>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function NewUser({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [form, setForm] = useState({ full_name: "", phone: "+998 ", password: "" });
  const [roles, setRoles] = useState<Role[]>(["courier"]);
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () => api.post<User>("/api/users", { ...form, roles }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["users"] });
      onClose();
    },
    onError: (e) => setError(e instanceof ApiError && e.code === "phone_taken" ? form.phone : t("common.error")),
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <Card className="p-5">
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          create.mutate();
        }}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t("staff.fullName")}>
            <Input value={form.full_name} onChange={set("full_name")} required />
          </Field>
          <Field label={t("login.phone")}>
            <Input type="tel" value={form.phone} onChange={set("phone")} required />
          </Field>
          <Field label={t("login.password")}>
            <Input type="text" value={form.password} onChange={set("password")} minLength={6} required autoComplete="new-password" />
          </Field>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ROLES.filter((r) => r !== "owner").map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoles(roles.includes(r) ? roles.filter((x) => x !== r) : [...roles, r])}
              className={clsx(
                "rounded-full px-3 py-1.5 text-xs font-semibold transition",
                roles.includes(r) ? "bg-brand-500 text-white" : "bg-zinc-100 text-zinc-600 dark:bg-ink-800 dark:text-zinc-400",
              )}
            >
              {t(`staff.role.${r}`)}
            </button>
          ))}
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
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

/** Ish haqi shartlari xodim ro'yxatida yo'q (maxfiy) — administrator uchun ish haqi hisobotidan olinadi. */
function EditUserLoader({ user, onClose }: { user: User; onClose: () => void }) {
  const { tenant } = useMe();
  const month = monthOf(todayIn(tenant.timezone));
  const payroll = useQuery({ queryKey: ["payroll", "all", month], queryFn: () => api.get<Payroll>(`/api/payroll?month=${month}`) });
  if (payroll.isLoading) return <div className="mt-4 h-24 animate-pulse rounded-xl bg-mist dark:bg-ink-800" />;
  const terms = payroll.data?.rows.find((r) => r.user_id === user.id)?.terms;
  return <EditUser user={user} terms={terms ?? null} onClose={onClose} />;
}

function EditUser({ user, terms, onClose }: { user: User; terms: Payroll["rows"][number]["terms"] | null; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const initial = {
    full_name: user.full_name,
    phone: user.phone,
    password: "",
    base_salary: terms ? String(terms.base_salary) : "",
    per_delivery_bonus: terms ? String(terms.per_delivery_bonus) : "",
    revenue_percent: terms ? String(Number(terms.revenue_percent)) : "",
  };
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () => {
      // Ish haqi maydonlari faqat o'zgargan bo'lsa yuboriladi (noma'lum qiymatni nolga almashtirib yubormaslik uchun)
      const salary: Record<string, number | string> = {};
      if (form.base_salary !== initial.base_salary) salary.base_salary = Number(form.base_salary) || 0;
      if (form.per_delivery_bonus !== initial.per_delivery_bonus) salary.per_delivery_bonus = Number(form.per_delivery_bonus) || 0;
      if (form.revenue_percent !== initial.revenue_percent) salary.revenue_percent = String(Number(form.revenue_percent.replace(",", ".")) || 0);
      return api.patch<User>(`/api/users/${user.id}`, {
        full_name: form.full_name,
        phone: form.phone,
        ...(form.password ? { password: form.password } : {}),
        ...salary,
      });
    },
    onSuccess: () => {
      ["users", "me", "payroll"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      onClose();
    },
    onError: (e) => setError(e instanceof ApiError && e.code === "phone_taken" ? t("staff.phoneTaken") : t("common.error")),
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const digits = (k: "base_salary" | "per_delivery_bonus") => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value.replace(/\D/g, "") });

  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        setError(null);
        save.mutate();
      }}
      className="mt-4 space-y-3 rounded-xl bg-mist p-4 dark:bg-ink-800"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("staff.fullName")}>
          <Input value={form.full_name} onChange={set("full_name")} required />
        </Field>
        <Field label={t("login.phone")}>
          <Input type="tel" value={form.phone} onChange={set("phone")} required />
        </Field>
      </div>
      <Field label={t("staff.newPassword")} hint={t("staff.newPasswordHint")}>
        <Input type="text" value={form.password} onChange={set("password")} minLength={6} autoComplete="new-password" />
      </Field>

      <div className="space-y-3 border-t border-zinc-200 pt-3 dark:border-ink-700">
        <p className="text-sm font-bold">{t("staff.salary")}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t("staff.baseSalary")}>
            <Input inputMode="numeric" value={form.base_salary} onChange={digits("base_salary")} placeholder="0" />
          </Field>
          <Field label={t("staff.perDelivery")}>
            <Input inputMode="numeric" value={form.per_delivery_bonus} onChange={digits("per_delivery_bonus")} placeholder="0" />
          </Field>
          <Field label={t("staff.revenuePercent")}>
            <Input inputMode="decimal" value={form.revenue_percent} onChange={(e) => setForm({ ...form, revenue_percent: e.target.value.replace(/[^\d.,]/g, "") })} placeholder="0" />
          </Field>
        </div>
        <p className="text-xs text-zinc-500">{t("staff.salaryHint")}</p>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={save.isPending}>
          {t("common.save")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
