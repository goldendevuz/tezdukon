import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../shared/api";
import { money } from "../../shared/format";
import type { Tenant } from "../../shared/types";
import { Button, Card, Field, Input } from "../../shared/ui";
import { useMe } from "../App";
import { api } from "../session";
import { CheckPill, IconBadge, Notice } from "./kit";

/** Do'konning o'z inPAY kassasini ulash. Faqat egasiga; kalit qaytarib ko'rsatilmaydi. */
export function OnlinePaymentCard() {
  const { t } = useTranslation();
  const { tenant, user } = useMe();
  const qc = useQueryClient();
  const [key, setKey] = useState("");
  const done = () => {
    setKey("");
    void qc.invalidateQueries({ queryKey: ["me"] });
  };
  const connect = useMutation({
    mutationFn: () => api.post<Tenant>("/api/tenant/inpay", { api_key: key.trim() }),
    onSuccess: done,
  });
  const disconnect = useMutation({ mutationFn: () => api.delete<Tenant>("/api/tenant/inpay"), onSuccess: done });
  const disable = useMutation({
    mutationFn: (on: boolean) => api.patch<Tenant>("/api/tenant", { online_payment_disabled: on }),
    onSuccess: done,
  });
  const owner = user.roles.includes("owner");
  const payouts = useQuery({
    queryKey: ["payouts"],
    queryFn: () => api.get<{ orders: number; due: number }>("/api/tenant/payouts"),
    enabled: owner,
  });
  if (!owner) return null;

  const code = connect.error instanceof ApiError ? connect.error.code : null;
  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-center gap-3">
        <IconBadge accent="lilac">
          <Globe />
        </IconBadge>
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">{t("settings.online")}</h2>
          <p className="text-sm text-zinc-500">
            {t(
              tenant.online_payment_disabled
                ? "settings.onlineDisabledByOwner"
                : tenant.own_inpay
                  ? "settings.onlineOn"
                  : tenant.online_payment
                    ? "settings.onlinePlatformOn"
                    : "settings.onlineOff",
            )}
          </p>
        </div>
      </div>
      {!tenant.own_inpay && tenant.platform_available && (
        <p className="text-sm font-medium text-zinc-500">
          {t("settings.platformHint", { fee: tenant.platform_fee_percent })}
        </p>
      )}
      {(tenant.own_inpay || tenant.platform_available) && (
        <CheckPill checked={!tenant.online_payment_disabled} onChange={(v) => disable.mutate(!v)}>
          {t("settings.platformKeepEnabled")}
        </CheckPill>
      )}
      {!!payouts.data?.orders && (
        <Notice tone="ok">
          {t("settings.payoutDue", { sum: money(payouts.data.due), n: payouts.data.orders })}
        </Notice>
      )}
      <p className="text-sm font-medium text-zinc-500">{t("settings.onlineHint")}</p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field label={t("settings.onlineKey")}>
            <Input
              type="password"
              autoComplete="off"
              value={key}
              placeholder="sk_live_..."
              onChange={(e) => {
                setKey(e.target.value);
                connect.reset();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
            />
          </Field>
        </div>
        <Button type="button" disabled={!key.trim() || connect.isPending} onClick={() => connect.mutate()}>
          {t("settings.botConnect")}
        </Button>
        {tenant.own_inpay && (
          <Button
            type="button"
            variant="secondary"
            disabled={disconnect.isPending}
            onClick={() => window.confirm(t("settings.onlineConfirm")) && disconnect.mutate()}
          >
            {t("settings.onlineDisconnect")}
          </Button>
        )}
      </div>
      {code && (
        <Notice tone="error">
          {t(code === "invalid_key" || code === "live_key_required" ? "settings.onlineBadKey" : "billing.error")}
        </Notice>
      )}
    </Card>
  );
}
