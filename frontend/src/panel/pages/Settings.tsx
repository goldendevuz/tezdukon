import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, CreditCard, Send, Store } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../shared/api";
import type { Tenant } from "../../shared/types";
import { Button, Card, Field, Input, Select } from "../../shared/ui";
import { useMe } from "../App";
import { api } from "../session";
import { CheckPill, IconBadge, Notice, PageHeader } from "../components/kit";
import { OnlinePaymentCard } from "../components/OnlinePaymentCard";

export function Settings() {
  const { t } = useTranslation();
  const { tenant, user } = useMe();
  const qc = useQueryClient();
  const canEdit = user.roles.includes("owner") || user.roles.includes("admin");
  const [form, setForm] = useState({
    name: tenant.name,
    default_locale: tenant.default_locale,
    payment_card_number: tenant.payment_card_number ?? "",
    payment_card_holder: tenant.payment_card_holder ?? "",
    delivery_fee: String(tenant.delivery_fee),
    free_delivery_km: String(tenant.free_delivery_km ?? ""),
    delivery_note_uz: tenant.delivery_note_uz ?? "",
    delivery_note_ru: tenant.delivery_note_ru ?? "",
    min_order_total: String(tenant.min_order_total),
    work_days_per_month: String(tenant.work_days_per_month),
    allow_negative_stock: tenant.allow_negative_stock,
    web_store_enabled: tenant.web_store_enabled,
  });

  const save = useMutation({
    mutationFn: () =>
      api.patch<Tenant>("/api/tenant", {
        ...form,
        payment_card_number: form.payment_card_number || null,
        payment_card_holder: form.payment_card_holder || null,
        delivery_fee: Number(form.delivery_fee) || 0,
        delivery_note_uz: form.delivery_note_uz.trim() || null,
        delivery_note_ru: form.delivery_note_ru.trim() || null,
        free_delivery_km: Math.min(500, Math.round(Number(form.free_delivery_km))) || null,
        min_order_total: Number(form.min_order_total) || 0,
        work_days_per_month: Math.min(31, Math.max(1, Number(form.work_days_per_month) || 26)),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["me"] }),
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  // Naqd to'lov faqat egasi o'zgartiradi; boshqa maydonlar bilan birga yuborilmaydi
  const flag = useMutation({
    mutationFn: (body: { cash_disabled?: boolean; ask_address?: boolean }) => api.patch<Tenant>("/api/tenant", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["me"] }),
  });

  const [botToken, setBotToken] = useState("");
  const setBot = useMutation({
    mutationFn: () => api.post<Tenant>("/api/tenant/bot", { token: botToken.trim() }),
    onSuccess: () => {
      setBotToken("");
      qc.invalidateQueries({ queryKey: ["me"] });
    },
  });
  const submitBot = () => {
    if (botToken.trim()) setBot.mutate();
  };
  const botError =
    setBot.error instanceof ApiError
      ? setBot.error.code === "invalid_bot_token"
        ? t("settings.botInvalidToken")
        : setBot.error.code === "bot_already_used"
          ? t("settings.botAlreadyUsed")
          : setBot.error.code
      : null;

  return (
    <form
      className="max-w-3xl space-y-5"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <PageHeader title={t("settings.title")} />

      <fieldset disabled={!canEdit} className="space-y-5">
        <Card className="space-y-4 p-5">
          <div className="flex items-center gap-3">
            <IconBadge accent="sun">
              <Store />
            </IconBadge>
            <h2 className="text-lg font-extrabold tracking-tight">{t("settings.shop")}</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("settings.name")}>
              <Input value={form.name} onChange={set("name")} required />
            </Field>
            <Field label={t("common.language")}>
              <Select value={form.default_locale} onChange={set("default_locale")}>
                <option value="uz">O‘zbekcha</option>
                <option value="ru">Русский</option>
              </Select>
            </Field>
            <Field label={t("settings.freeKm")} hint={t("settings.freeKmHint")}>
              <Input inputMode="numeric" value={form.free_delivery_km} onChange={set("free_delivery_km")} />
            </Field>
            <Field label={t("settings.deliveryFee")}>
              <Input inputMode="numeric" value={form.delivery_fee} onChange={set("delivery_fee")} disabled={!!form.free_delivery_km.trim() || !!form.delivery_note_uz.trim()} />
            </Field>
            <Field label={t("settings.deliveryNoteUz")} hint={t("settings.deliveryNoteHint")}>
              <Input maxLength={200} value={form.delivery_note_uz} onChange={set("delivery_note_uz")} />
            </Field>
            <Field label={t("settings.deliveryNoteRu")}>
              <Input maxLength={200} value={form.delivery_note_ru} onChange={set("delivery_note_ru")} />
            </Field>
            <Field label={t("settings.minOrder")}>
              <Input inputMode="numeric" value={form.min_order_total} onChange={set("min_order_total")} />
            </Field>
            <Field label={t("settings.workDays")} hint={t("settings.workDaysHint")}>
              <Input inputMode="numeric" value={form.work_days_per_month} onChange={set("work_days_per_month")} />
            </Field>
          </div>
          <CheckPill checked={form.allow_negative_stock} onChange={(allow_negative_stock) => setForm({ ...form, allow_negative_stock })}>
            {t("settings.negative")}
          </CheckPill>
        </Card>

        <Card className="space-y-4 p-5">
          <div className="flex items-center gap-3">
            <IconBadge accent="mint">
              <CreditCard />
            </IconBadge>
            <h2 className="text-lg font-extrabold tracking-tight">{t("settings.payments")}</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("settings.card")}>
              <Input inputMode="numeric" value={form.payment_card_number} onChange={set("payment_card_number")} placeholder="8600 •••• •••• ••••" />
            </Field>
            <Field label={t("settings.holder")}>
              <Input value={form.payment_card_holder} onChange={set("payment_card_holder")} />
            </Field>
          </div>
          {user.roles.includes("owner") && (
            <CheckPill checked={!tenant.cash_disabled} onChange={(on) => flag.mutate({ cash_disabled: !on })}>
              {t("settings.cashOn")}
            </CheckPill>
          )}
          <CheckPill checked={tenant.ask_address} onChange={(on) => flag.mutate({ ask_address: on })}>
            {t("settings.askAddress")}
          </CheckPill>
        </Card>
        <Card className="space-y-3 p-5">
          <h2 className="text-lg font-extrabold tracking-tight">{t("settings.web")}</h2>
          <p className="text-sm font-medium text-zinc-500">{t("settings.webHint")}</p>
          <CheckPill checked={form.web_store_enabled} onChange={(v) => setForm({ ...form, web_store_enabled: v })}>
            {t("settings.webEnable")}
          </CheckPill>
          {tenant.web_store_enabled && (
            <a className="block text-sm font-bold break-all underline" href={tenant.web_url} target="_blank" rel="noreferrer">
              {tenant.web_url}
            </a>
          )}
        </Card>
      </fieldset>

      <OnlinePaymentCard />

      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <IconBadge accent="aqua">
              <Send />
            </IconBadge>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold tracking-tight">{t("settings.bot")}</h2>
              <p className="truncate text-sm text-zinc-500">{tenant.bot_username ? `@${tenant.bot_username}` : t("settings.botNotSet")}</p>
            </div>
          </div>
          {tenant.bot_username && (
            <a href={`https://t.me/${tenant.bot_username}`} target="_blank" rel="noreferrer">
              <Button type="button" variant="secondary">
                <Send className="size-4" /> Telegram
              </Button>
            </a>
          )}
        </div>

        {canEdit && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex-1">
              <Field label={tenant.bot_username ? t("settings.botChange") : t("settings.botConnect")} hint={t("settings.botTokenHint")}>
                <Input
                  value={botToken}
                  onChange={(e) => {
                    setBotToken(e.target.value);
                    setBot.reset();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      submitBot();
                    }
                  }}
                  placeholder="123456789:AA..."
                />
              </Field>
            </div>
            <Button type="button" variant="secondary" className="sm:mt-[1.625rem] sm:h-11" loading={setBot.isPending} disabled={!botToken.trim()} onClick={submitBot}>
              {t("settings.botConnect")}
            </Button>
          </div>
        )}
        {setBot.isSuccess && (
          <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-600">
            <Check className="size-4" /> {t("settings.botConnected")}
          </span>
        )}
        {botError && <Notice tone="error">{botError}</Notice>}
      </Card>

      {canEdit && (
        <div className="flex items-center gap-3">
          <Button type="submit" size="lg" loading={save.isPending}>
            {t("common.save")}
          </Button>
          {save.isSuccess && (
            <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-600">
              <Check className="size-4" /> {t("settings.saved")}
            </span>
          )}
        </div>
      )}
    </form>
  );
}
