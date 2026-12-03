import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Scissors } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../shared/api";
import { money } from "../../shared/format";
import type { BookingService, User, WorkingHour } from "../../shared/types";
import { Badge, Button, Card, Empty, Field, Input, Spinner } from "../../shared/ui";
import { PageHeader } from "../components/kit";
import { api } from "../session";

export function BookingSetup() {
  const { t } = useTranslation();
  const users = useQuery({ queryKey: ["users"], queryFn: () => api.get<User[]>("/api/users") });
  const barbers = (users.data ?? []).filter((u) => u.roles.includes("barber") && u.is_active);

  return (
    <div className="space-y-6">
      <PageHeader title={t("booking.setup")} />
      <Services />
      <section className="space-y-3">
        <h2 className="text-lg font-extrabold">{t("booking.hours")}</h2>
        {users.isLoading ? (
          <Spinner />
        ) : !barbers.length ? (
          <Card>
            <Empty icon={<Scissors className="size-10" />} title={t("booking.noBarbers")} />
          </Card>
        ) : (
          barbers.map((b) => <Hours key={b.id} user={b} />)
        )}
      </section>
    </div>
  );
}

function Services() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["booking-services"], queryFn: () => api.get<BookingService[]>("/api/booking/services") });
  const [name, setName] = useState("");
  const [duration, setDuration] = useState("30");
  const [price, setPrice] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["booking-services"] });

  const create = useMutation({
    mutationFn: () =>
      api.post("/api/booking/services", { name: name.trim(), duration_min: Number(duration), price: Number(price) || 0 }),
    onSuccess: () => {
      setName("");
      setPrice("");
      refresh();
    },
  });
  const toggle = useMutation({
    mutationFn: (s: BookingService) =>
      api.put(`/api/booking/services/${s.id}`, {
        name: s.name,
        duration_min: s.duration_min,
        price: s.price,
        is_active: !s.is_active,
      }),
    onSuccess: refresh,
  });

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-extrabold">{t("booking.services")}</h2>
      <Card className="space-y-3 p-4">
        <form
          className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim() && Number(duration) >= 5) create.mutate();
          }}
        >
          <Field label={t("booking.serviceName")}>
            <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
          </Field>
          <Field label={t("booking.duration")}>
            <Input type="number" min={5} max={480} step={5} value={duration} onChange={(e) => setDuration(e.target.value)} required />
          </Field>
          <Field label={t("booking.price")}>
            <Input type="number" min={0} step={1000} value={price} onChange={(e) => setPrice(e.target.value)} />
          </Field>
          <Button type="submit" loading={create.isPending}>
            {t("booking.add")}
          </Button>
        </form>
        {create.error instanceof ApiError && <p className="text-sm font-semibold text-red-600">{create.error.code}</p>}
      </Card>
      {list.isLoading ? (
        <Spinner />
      ) : (
        <ul className="space-y-2">
          {(list.data ?? []).map((s) => (
            <li key={s.id}>
              <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-bold">{s.name}</p>
                  <p className="text-sm text-zinc-500">
                    {s.duration_min} {t("booking.min")} · <span className="tabular">{money(s.price)}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={s.is_active ? "green" : "gray"}>{t(s.is_active ? "booking.active" : "booking.inactive")}</Badge>
                  <Button size="sm" variant="secondary" onClick={() => toggle.mutate(s)}>
                    {t(s.is_active ? "booking.inactive" : "booking.active")}
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type Row = { on: boolean; start: string; end: string };
const DEFAULT: Row = { on: false, start: "09:00", end: "18:00" };
const trim = (v: string) => v.slice(0, 5);

function Hours({ user }: { user: User }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const remote = useQuery({
    queryKey: ["booking-hours", user.id],
    queryFn: () => api.get<WorkingHour[]>(`/api/booking/staff/${user.id}/hours`),
  });
  const [edited, setEdited] = useState<Row[] | null>(null);

  const rows: Row[] =
    edited ??
    Array.from({ length: 7 }, (_, d) => {
      const h = remote.data?.find((x) => x.weekday === d);
      return h ? { on: true, start: trim(h.start_time), end: trim(h.end_time) } : DEFAULT;
    });
  const patch = (d: number, v: Partial<Row>) => setEdited(rows.map((r, i) => (i === d ? { ...r, ...v } : r)));

  const save = useMutation({
    mutationFn: () =>
      api.put(
        `/api/booking/staff/${user.id}/hours`,
        rows.flatMap((r, weekday) => (r.on ? [{ weekday, start_time: r.start, end_time: r.end }] : [])),
      ),
    onSuccess: () => {
      setEdited(null);
      qc.invalidateQueries({ queryKey: ["booking-hours", user.id] });
    },
  });
  const invalid = rows.some((r) => r.on && r.start >= r.end);

  return (
    <Card className="space-y-3 p-4">
      <p className="font-extrabold">{user.full_name}</p>
      <ul className="space-y-2">
        {rows.map((r, d) => (
          <li key={d} className="grid grid-cols-[7.5rem_auto_1fr] items-center gap-3">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={r.on} onChange={(e) => patch(d, { on: e.target.checked })} className="size-4" />
              {t(`booking.weekdays.${d}`)}
            </label>
            {r.on ? (
              <div className="col-span-2 flex items-center gap-2">
                <Input type="time" className="h-9 w-28" value={r.start} onChange={(e) => patch(d, { start: e.target.value })} />
                <span>–</span>
                <Input type="time" className="h-9 w-28" value={r.end} onChange={(e) => patch(d, { end: e.target.value })} />
              </div>
            ) : (
              <span className="col-span-2 text-sm text-zinc-400">{t("booking.dayOff")}</span>
            )}
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-3">
        <Button size="sm" disabled={!edited || invalid} loading={save.isPending} onClick={() => save.mutate()}>
          {t("booking.save")}
        </Button>
        {save.isSuccess && !edited && <span className="text-sm font-semibold text-emerald-600">{t("booking.saved")}</span>}
        {invalid && <span className="text-sm font-semibold text-red-600">{t("booking.error.bad_hours")}</span>}
      </div>
    </Card>
  );
}
