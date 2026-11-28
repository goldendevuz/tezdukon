import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { dateTime, money } from "../../shared/format";
import type { Billing as BillingData, SubscriptionPayment } from "../../shared/types";
import { Button, Card, Spinner } from "../../shared/ui";
import { IconBadge, Notice, PageHeader, Segmented } from "../components/kit";
import { api } from "../session";

const date = (iso: string) => new Intl.DateTimeFormat("ru-RU").format(new Date(iso));

export function Billing() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [months, setMonths] = useState("1");
  const billing = useQuery({ queryKey: ["billing"], queryFn: () => api.get<BillingData>("/api/billing") });

  // To'lov sahifasidan qaytilganda holatni to'lov tizimidan so'raymiz
  const refresh = useMutation({
    mutationFn: () => api.post<BillingData>("/api/billing/refresh"),
    onSuccess: (data) => qc.setQueryData(["billing"], data),
  });
  const waiting = billing.data?.enabled && billing.data.payments.some((p) => p.status === "pending");
  const check = refresh.mutate;
  useEffect(() => {
    if (waiting) check();
  }, [waiting, check]);

  const pay = useMutation({
    mutationFn: () => api.post<SubscriptionPayment>("/api/billing/payments", { months: Number(months) }),
    onSuccess: (payment) => {
      if (payment.checkout_url) window.location.assign(payment.checkout_url);
    },
  });

  const data = billing.data;
  if (!data) return billing.isError ? <Notice tone="error">{t("offline.needsInternet")}</Notice> : <Spinner />;

  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader title={t("billing.title")} />

      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-3">
          <IconBadge accent={data.active ? "mint" : "coral"}>
            <CreditCard />
          </IconBadge>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight">
              {t(!data.active ? "billing.expired" : data.trial ? "billing.trial" : "billing.active")}
            </h2>
            <p className="text-sm font-medium text-zinc-500">
              {t(data.active ? "billing.until" : "billing.ended", { date: date(data.until) })}
            </p>
          </div>
        </div>
        <p className="text-sm font-medium text-zinc-500">
          {t("billing.chain")}{" "}
          <a className="underline" href="https://t.me/TezdukonSupport" target="_blank" rel="noreferrer">
            @TezdukonSupport
          </a>
        </p>
        <p className="tabular text-2xl font-extrabold">{t("billing.perMonth", { sum: money(data.price) })}</p>

        {data.enabled ? (
          <>
            <Segmented
              value={months}
              onChange={setMonths}
              options={data.options.map((o) => ({ value: String(o.months), label: t("billing.months", { n: o.months }) }))}
            />
            <Button type="button" disabled={pay.isPending} onClick={() => pay.mutate()}>
              {t("billing.pay")} · {money(data.options.find((o) => String(o.months) === months)?.amount ?? data.price)}
            </Button>
            <p className="text-sm font-medium text-zinc-500">{t("billing.yearly")}</p>
          </>
        ) : (
          <Notice tone="warn">
            {t("billing.soon")}{" "}
            <a className="underline" href="https://t.me/TezdukonSupport" target="_blank" rel="noreferrer">
              @TezdukonSupport
            </a>
          </Notice>
        )}
        {(pay.isError || refresh.isError) && <Notice tone="error">{t("billing.error")}</Notice>}
      </Card>

      {data.payments.length > 0 && (
        <Card className="space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold tracking-tight">{t("billing.history")}</h2>
            {waiting && (
              <Button type="button" variant="secondary" disabled={refresh.isPending} onClick={() => check()}>
                {t("billing.check")}
              </Button>
            )}
          </div>
          <ul className="space-y-2">
            {data.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
                <span>
                  {dateTime(p.created_at)} · {t("billing.months", { n: p.months })} · {money(p.amount)}
                </span>
                {p.status === "pending" && p.checkout_url ? (
                  <a className="underline" href={p.checkout_url}>
                    {t("billing.status.pending")}
                  </a>
                ) : (
                  <span className="text-zinc-500">{t(`billing.status.${p.status}`)}</span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
