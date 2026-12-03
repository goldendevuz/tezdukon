import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, ChevronLeft, ChevronRight, Phone } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../shared/api";
import { money } from "../../shared/format";
import type {
  Appointment,
  AppointmentStatus,
  Cashbox,
} from "../../shared/types";
import { Badge, Button, Card, Empty, Input, Spinner } from "../../shared/ui";
import { PageHeader, StatTile } from "../components/kit";
import { api } from "../session";

/** Joriy holatdan o'tish mumkin bo'lgan keyingi holatlar (backend bilan mos). */
const NEXT: Record<AppointmentStatus, AppointmentStatus[]> = {
  booked: ["arrived", "in_service", "no_show", "cancelled"],
  arrived: ["in_service", "no_show", "cancelled"],
  in_service: ["done"],
  done: [],
  cancelled: [],
  no_show: [],
};

const TONE: Record<
  AppointmentStatus,
  "brand" | "blue" | "amber" | "green" | "gray" | "red"
> = {
  booked: "brand",
  arrived: "blue",
  in_service: "amber",
  done: "green",
  cancelled: "gray",
  no_show: "red",
};

const isoDay = (d: Date) => new Intl.DateTimeFormat("en-CA").format(d);
const hhmm = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));

export function Bookings() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [day, setDay] = useState(() => new Date());
  const key = isoDay(day);
  const list = useQuery({
    queryKey: ["appointments", key],
    queryFn: () =>
      api.get<Appointment[]>(`/api/booking/appointments?day=${key}`),
    refetchInterval: 30_000,
  });
  const box = useQuery({
    queryKey: ["cashbox", key],
    queryFn: () => api.get<Cashbox>(`/api/booking/cashbox?day=${key}`),
    refetchInterval: 30_000,
  });
  // "Tugatish" bosilganda avval to'lov turi so'raladi
  const [payFor, setPayFor] = useState<string | null>(null);
  const move = useMutation({
    mutationFn: ({
      id,
      status,
      payment_method,
    }: {
      id: string;
      status: AppointmentStatus;
      payment_method?: string;
    }) =>
      api.post<Appointment>(`/api/booking/appointments/${id}/status`, {
        status,
        payment_method,
      }),
    onSuccess: () => {
      setPayFor(null);
      qc.invalidateQueries({ queryKey: ["appointments"] });
      qc.invalidateQueries({ queryKey: ["cashbox"] });
    },
  });
  // Sartarosh mijoz uchun narxni o'zi yozib, hisobni Telegram orqali yuboradi
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [sentId, setSentId] = useState<string | null>(null);
  const invoice = useMutation({
    mutationFn: ({ id, price }: { id: string; price: number }) =>
      api.post<Appointment>(`/api/booking/appointments/${id}/invoice`, {
        price,
      }),
    onSuccess: (_, v) => setSentId(v.id),
    onSettled: () => qc.invalidateQueries({ queryKey: ["appointments"] }),
  });
  const shift = (n: number) =>
    setDay((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
  const err = move.error ?? invoice.error;
  const errorKey = err instanceof ApiError ? err.code : null;

  return (
    <div className="space-y-5">
      <PageHeader title={t("booking.queue")}>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => shift(-1)}
            aria-label="-1"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <input
            type="date"
            value={key}
            onChange={(e) =>
              e.target.value && setDay(new Date(`${e.target.value}T00:00:00`))
            }
            className="h-9 rounded-full border-2 border-[var(--line)] bg-transparent px-3 text-sm font-semibold"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => shift(1)}
            aria-label="+1"
          >
            <ChevronRight className="size-4" />
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setDay(new Date())}
          >
            {t("booking.today")}
          </Button>
        </div>
      </PageHeader>

      {errorKey && (
        <p className="text-sm font-semibold text-red-600">
          {t(`booking.error.${errorKey}`, { defaultValue: errorKey })}
        </p>
      )}

      {box.data && (
        <div className="grid gap-3 sm:grid-cols-4">
          <StatTile
            label={t("booking.collected")}
            value={money(box.data.collected_total)}
          />
          <StatTile
            label={t("booking.expected")}
            value={money(box.data.expected_total)}
          />
          <StatTile
            label={t("booking.doneCount")}
            value={String(box.data.done_count)}
          />
          <StatTile
            label={t("booking.noShowCount")}
            value={String(box.data.no_show_count)}
          />
        </div>
      )}

      {list.isLoading ? (
        <Spinner />
      ) : !list.data?.length ? (
        <Card>
          <Empty
            icon={<CalendarClock className="size-10" />}
            title={t("booking.noAppointments")}
          />
        </Card>
      ) : (
        <ul className="space-y-3">
          {list.data.map((a) => (
            <li key={a.id}>
              <Card className="space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="tabular text-xl font-extrabold">
                    {hhmm(a.starts_at)}–{hhmm(a.ends_at)}
                  </p>
                  <Badge tone={TONE[a.status]}>
                    {t(`booking.status.${a.status}`)}
                  </Badge>
                </div>
                <div className="text-sm">
                  <p className="font-bold">{a.customer_name || "—"}</p>
                  {a.customer_phone && (
                    <a
                      href={`tel:${a.customer_phone}`}
                      className="inline-flex items-center gap-1 text-zinc-500"
                    >
                      <Phone className="size-3.5" /> {a.customer_phone}
                    </a>
                  )}
                  <p className="mt-1">
                    {a.service_name} · {a.staff_name} ·{" "}
                    <span className="tabular font-bold">{money(a.price)}</span>
                  </p>
                </div>
                {a.status === "done" && a.payment_method && (
                  <p className="text-sm font-semibold text-emerald-600">
                    {t(`booking.pay.${a.payment_method}`)}
                  </p>
                )}
                {payFor === a.id && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold">
                      {t("booking.payHow")}
                    </span>
                    {(["cash", "card_transfer"] as const).map((m) => (
                      <Button
                        key={m}
                        size="sm"
                        loading={
                          move.isPending && move.variables?.payment_method === m
                        }
                        onClick={() =>
                          move.mutate({
                            id: a.id,
                            status: "done",
                            payment_method: m,
                          })
                        }
                      >
                        {t(`booking.pay.${m}`)}
                      </Button>
                    ))}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setPayFor(null)}
                    >
                      ✕
                    </Button>
                  </div>
                )}
                {NEXT[a.status].length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      aria-label={t("booking.invoice.price")}
                      placeholder={t("booking.invoice.price")}
                      className="w-36"
                      value={prices[a.id] ?? String(a.price)}
                      onChange={(e) =>
                        setPrices((p) => ({ ...p, [a.id]: e.target.value }))
                      }
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={
                        invoice.isPending && invoice.variables?.id === a.id
                      }
                      onClick={() =>
                        invoice.mutate({
                          id: a.id,
                          price: Number(prices[a.id] ?? a.price) || 0,
                        })
                      }
                    >
                      {t("booking.invoice.send")}
                    </Button>
                    {sentId === a.id && (
                      <span className="text-sm font-semibold text-green-600">
                        {t("booking.invoice.sent")}
                      </span>
                    )}
                  </div>
                )}
                {NEXT[a.status].length > 0 && payFor !== a.id && (
                  <div className="flex flex-wrap gap-2">
                    {NEXT[a.status].map((s, i) => (
                      <Button
                        key={s}
                        size="sm"
                        variant={
                          i === 0 || s === "in_service"
                            ? "primary"
                            : "secondary"
                        }
                        loading={
                          move.isPending &&
                          move.variables?.id === a.id &&
                          move.variables?.status === s
                        }
                        onClick={() =>
                          s === "done"
                            ? setPayFor(a.id)
                            : move.mutate({ id: a.id, status: s })
                        }
                      >
                        {t(`booking.action.${s}`)}
                      </Button>
                    ))}
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
