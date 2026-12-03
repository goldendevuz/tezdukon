import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, ChevronLeft, ChevronRight, Phone } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../shared/api";
import { money } from "../../shared/format";
import type { Appointment, AppointmentStatus } from "../../shared/types";
import { Badge, Button, Card, Empty, Spinner } from "../../shared/ui";
import { PageHeader } from "../components/kit";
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

const TONE: Record<AppointmentStatus, "brand" | "blue" | "amber" | "green" | "gray" | "red"> = {
  booked: "brand",
  arrived: "blue",
  in_service: "amber",
  done: "green",
  cancelled: "gray",
  no_show: "red",
};

const isoDay = (d: Date) => new Intl.DateTimeFormat("en-CA").format(d);
const hhmm = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

export function Bookings() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [day, setDay] = useState(() => new Date());
  const key = isoDay(day);
  const list = useQuery({
    queryKey: ["appointments", key],
    queryFn: () => api.get<Appointment[]>(`/api/booking/appointments?day=${key}`),
    refetchInterval: 30_000,
  });
  const move = useMutation({
    mutationFn: ({ id, status }: { id: string; status: AppointmentStatus }) =>
      api.post<Appointment>(`/api/booking/appointments/${id}/status`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["appointments"] }),
  });
  const shift = (n: number) => setDay((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
  const errorKey = move.error instanceof ApiError ? move.error.code : null;

  return (
    <div className="space-y-5">
      <PageHeader title={t("booking.queue")}>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => shift(-1)} aria-label="-1">
            <ChevronLeft className="size-4" />
          </Button>
          <input
            type="date"
            value={key}
            onChange={(e) => e.target.value && setDay(new Date(`${e.target.value}T00:00:00`))}
            className="h-9 rounded-full border-2 border-[var(--line)] bg-transparent px-3 text-sm font-semibold"
          />
          <Button variant="secondary" size="sm" onClick={() => shift(1)} aria-label="+1">
            <ChevronRight className="size-4" />
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setDay(new Date())}>
            {t("booking.today")}
          </Button>
        </div>
      </PageHeader>

      {errorKey && <p className="text-sm font-semibold text-red-600">{t(`booking.error.${errorKey}`, { defaultValue: errorKey })}</p>}

      {list.isLoading ? (
        <Spinner />
      ) : !list.data?.length ? (
        <Card>
          <Empty icon={<CalendarClock className="size-10" />} title={t("booking.noAppointments")} />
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
                  <Badge tone={TONE[a.status]}>{t(`booking.status.${a.status}`)}</Badge>
                </div>
                <div className="text-sm">
                  <p className="font-bold">{a.customer_name || "—"}</p>
                  {a.customer_phone && (
                    <a href={`tel:${a.customer_phone}`} className="inline-flex items-center gap-1 text-zinc-500">
                      <Phone className="size-3.5" /> {a.customer_phone}
                    </a>
                  )}
                  <p className="mt-1">
                    {a.service_name} · {a.staff_name} · <span className="tabular font-bold">{money(a.price)}</span>
                  </p>
                </div>
                {NEXT[a.status].length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {NEXT[a.status].map((s, i) => (
                      <Button
                        key={s}
                        size="sm"
                        variant={i === 0 || s === "in_service" ? "primary" : "secondary"}
                        loading={move.isPending && move.variables?.id === a.id && move.variables?.status === s}
                        onClick={() => move.mutate({ id: a.id, status: s })}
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
