import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router";
import { ApiError } from "../../shared/api";
import { Badge, Button, Card, Empty, Input, Spinner } from "../../shared/ui";
import { PageHeader } from "../components/kit";
import { api } from "../session";

type Moderation = "pending" | "approved" | "rejected";
type ShopFilter = "all" | Moderation | "blocked";

interface Stats {
  tenants: { pending: number; approved: number; rejected: number; blocked: number };
  users: number;
  orders: number;
}

interface Shop {
  id: string;
  slug: string;
  name: string;
  web_url: string;
  moderation: Moderation;
  is_active: boolean;
  moderation_note: string | null;
  self_registered: boolean;
  paid_until: string | null;
  created_at: string;
  owner: { full_name: string; phone: string } | null;
}

interface AdminUser {
  id: string;
  phone: string;
  full_name: string;
  roles: string[];
  is_active: boolean;
  tenant_name: string;
}

type Tab = "stats" | "shops" | "users" | "broadcast";
const TABS: Tab[] = ["stats", "shops", "users", "broadcast"];
const FILTERS: ShopFilter[] = ["pending", "approved", "rejected", "blocked", "all"];

const TONE: Record<Moderation, "amber" | "green" | "red"> = { pending: "amber", approved: "green", rejected: "red" };

export function PlatformAdmin() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>("stats");
  const me = useQuery({
    queryKey: ["platform-me"],
    queryFn: () => api.get<{ is_platform_admin: boolean }>("/api/admin/me"),
  });

  if (me.isLoading) return <Spinner />;
  // Admin bo'lmagan foydalanuvchi uchun bu sahifa mavjud emas: oddiy noma'lum manzil kabi bosh sahifaga qaytadi
  if (!me.data?.is_platform_admin) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="space-y-5">
      <PageHeader title={t("platform.title")} subtitle={t("platform.subtitle")} />
      <div role="tablist" className="flex flex-wrap gap-2">
        {TABS.map((key) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={clsx(
              "rounded-full px-4 py-2 text-sm font-semibold transition",
              tab === key ? "bg-brand text-white" : "bg-surface-2 text-zinc-600 dark:text-zinc-300",
            )}
          >
            {t(`platform.tabs.${key}`)}
          </button>
        ))}
      </div>
      {tab === "stats" && <StatsTab />}
      {tab === "shops" && <ShopsTab />}
      {tab === "users" && <UsersTab />}
      {tab === "broadcast" && <BroadcastTab />}
    </div>
  );
}

function errorText(e: unknown, t: (k: string) => string): string {
  if (e instanceof ApiError) {
    const key = `platform.errors.${e.message}`;
    const text = t(key);
    return text === key ? e.message : text;
  }
  return t("platform.errors.unknown");
}

function StatsTab() {
  const { t } = useTranslation();
  const stats = useQuery({ queryKey: ["platform-stats"], queryFn: () => api.get<Stats>("/api/admin/stats") });
  if (stats.isLoading || !stats.data) return <Spinner />;
  const s = stats.data;
  const tiles: [string, number][] = [
    [t("platform.stats.pending"), s.tenants.pending],
    [t("platform.stats.approved"), s.tenants.approved],
    [t("platform.stats.rejected"), s.tenants.rejected],
    [t("platform.stats.blocked"), s.tenants.blocked],
    [t("platform.stats.users"), s.users],
    [t("platform.stats.orders"), s.orders],
  ];
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
      {tiles.map(([label, value]) => (
        <Card key={label} className="p-5">
          <p className="text-sm text-zinc-500">{label}</p>
          <p className="tabular mt-1 text-3xl font-extrabold">{value}</p>
        </Card>
      ))}
    </div>
  );
}

function ShopsTab() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<ShopFilter>("pending");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const shops = useQuery({
    queryKey: ["platform-shops", filter, search],
    queryFn: () => {
      const params = new URLSearchParams({ status: filter });
      if (search) params.set("q", search);
      return api.get<Shop[]>(`/api/admin/tenants?${params}`);
    },
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["platform-shops"] });
    qc.invalidateQueries({ queryKey: ["platform-stats"] });
  };
  const moderate = useMutation({
    mutationFn: ({ id, action, note }: { id: string; action: string; note?: string }) =>
      api.post<Shop>(`/api/admin/tenants/${id}/moderate`, { action, note }),
    onSuccess: refresh,
  });
  const extend = useMutation({
    mutationFn: (id: string) => api.post(`/api/admin/tenants/${id}/extend`, { days: 30 }),
    onSuccess: refresh,
  });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<unknown>) => {
    setError(null);
    fn().catch((e) => setError(errorText(e, t)));
  };

  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(query.trim());
        }}
      >
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("platform.shops.search")} className="min-w-56 flex-1" />
        <Button type="submit" variant="secondary">{t("platform.shops.searchBtn")}</Button>
      </form>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((key) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={clsx(
              "rounded-full px-3 py-1.5 text-sm font-semibold",
              filter === key ? "bg-brand text-white" : "bg-surface-2 text-zinc-600 dark:text-zinc-300",
            )}
          >
            {t(`platform.filter.${key}`)}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
      {shops.isLoading ? (
        <Spinner />
      ) : !shops.data?.length ? (
        <Empty title={t("platform.shops.empty")} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {shops.data.map((shop) => (
            <Card key={shop.id} className={clsx("space-y-3 p-5", !shop.is_active && "opacity-70")}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-lg font-extrabold">{shop.name}</p>
                  <a href={shop.web_url} target="_blank" rel="noreferrer" className="text-sm text-brand break-all">
                    {shop.web_url}
                  </a>
                </div>
                <Badge tone={shop.is_active ? TONE[shop.moderation] : "red"}>
                  {shop.is_active ? t(`platform.status.${shop.moderation}`) : t("platform.status.blocked")}
                </Badge>
              </div>
              <p className="text-sm text-zinc-500">
                {t("platform.shops.owner")}: {shop.owner ? `${shop.owner.full_name}, ${shop.owner.phone}` : t("platform.shops.noOwner")}
              </p>
              <p className="text-sm text-zinc-500">
                {shop.paid_until
                  ? t("platform.shops.paidUntil", { date: new Date(shop.paid_until).toLocaleDateString(i18n.language) })
                  : t("platform.shops.noSubscription")}
              </p>
              {shop.moderation_note && <p className="text-sm text-zinc-600 dark:text-zinc-300">{shop.moderation_note}</p>}
              <Input
                value={notes[shop.id] ?? ""}
                onChange={(e) => setNotes({ ...notes, [shop.id]: e.target.value })}
                placeholder={t("platform.shops.notePlaceholder")}
              />
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => run(() => moderate.mutateAsync({ id: shop.id, action: "approve" }))}>
                  {t("platform.actions.approve")}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => run(() => moderate.mutateAsync({ id: shop.id, action: "reject", note: notes[shop.id] }))}
                >
                  {t("platform.actions.reject")}
                </Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    if (window.confirm(t("platform.actions.blockConfirm", { name: shop.name }))) {
                      run(() => moderate.mutateAsync({ id: shop.id, action: "block", note: notes[shop.id] }));
                    }
                  }}
                >
                  {t("platform.actions.block")}
                </Button>
                <Button variant="ghost" onClick={() => run(() => extend.mutateAsync(shop.id))}>
                  {t("platform.actions.extend")}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function UsersTab() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const users = useQuery({
    queryKey: ["platform-users", search],
    queryFn: () => api.get<AdminUser[]>(`/api/admin/users${search ? `?q=${encodeURIComponent(search)}` : ""}`),
  });
  const setActive = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      api.post(`/api/admin/users/${id}/active`, { is_active }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platform-users"] }),
  });
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(query.trim());
        }}
      >
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("platform.users.search")} className="min-w-56 flex-1" />
        <Button type="submit" variant="secondary">{t("platform.shops.searchBtn")}</Button>
      </form>
      {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
      {users.isLoading ? (
        <Spinner />
      ) : !users.data?.length ? (
        <Empty title={t("platform.users.empty")} />
      ) : (
        <div className="divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {users.data.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-bold">{u.full_name}</p>
                <p className="tabular text-sm text-zinc-500">
                  {u.phone} · {u.tenant_name} · {u.roles.join(", ")}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={u.is_active ? "green" : "red"}>
                  {u.is_active ? t("platform.users.active") : t("platform.users.inactive")}
                </Badge>
                <Button
                  variant={u.is_active ? "danger" : "secondary"}
                  onClick={() => {
                    setError(null);
                    if (u.is_active && !window.confirm(t("platform.users.blockConfirm", { name: u.full_name }))) return;
                    setActive.mutate(
                      { id: u.id, is_active: !u.is_active },
                      { onError: (e) => setError(errorText(e, t)) },
                    );
                  }}
                >
                  {u.is_active ? t("platform.users.block") : t("platform.users.unblock")}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function BroadcastTab() {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: (dry_run: boolean) => api.post<{ recipients: number; sent: boolean }>("/api/admin/broadcast", { text, dry_run }),
    onSuccess: (data) => {
      setError(null);
      setResult(
        data.sent
          ? t("platform.broadcast.sent", { n: data.recipients })
          : t("platform.broadcast.recipients", { n: data.recipients }),
      );
    },
    onError: (e) => setError(errorText(e, t)),
  });

  return (
    <Card className="max-w-2xl space-y-4 p-5">
      <label className="block space-y-2">
        <span className="text-sm font-semibold">{t("platform.broadcast.text")}</span>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={1000}
          rows={5}
          className="w-full rounded-xl border border-zinc-300 bg-transparent p-3 dark:border-zinc-700"
        />
      </label>
      <p className="text-xs text-zinc-500">{t("platform.broadcast.hint", { n: text.length })}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={!text.trim() || send.isPending} onClick={() => send.mutate(true)}>
          {t("platform.broadcast.dryRun")}
        </Button>
        <Button
          disabled={!text.trim() || send.isPending}
          onClick={() => {
            if (window.confirm(t("platform.broadcast.confirm"))) send.mutate(false);
          }}
        >
          {t("platform.broadcast.send")}
        </Button>
      </div>
      {result && <p className="text-sm font-semibold text-emerald-600">{result}</p>}
      {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
    </Card>
  );
}
