import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { CalendarCheck } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../shared/api";
import { money } from "../../shared/format";
import type { Appointment, Barber, BookingService } from "../../shared/types";
import { Badge, Spinner } from "../../shared/ui";
import { setLocale } from "../../shared/i18n";
import { shopApi } from "../App";
import { Screen } from "./Checkout";

const isoDay = (d: Date) => new Intl.DateTimeFormat("en-CA").format(d);
const hhmm = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
// Til aralashmasligi uchun nomlar qo'lda: brauzer locale'iga tayanilmaydi
const WD = {
  uz: ["Yak", "Dush", "Sesh", "Chor", "Pay", "Jum", "Shan"],
  ru: ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"],
} as const;
const WD_LONG = {
  uz: [
    "yakshanba",
    "dushanba",
    "seshanba",
    "chorshanba",
    "payshanba",
    "juma",
    "shanba",
  ],
  ru: [
    "воскресенье",
    "понедельник",
    "вторник",
    "среда",
    "четверг",
    "пятница",
    "суббота",
  ],
} as const;
const MONTH = {
  uz: [
    "yanvar",
    "fevral",
    "mart",
    "aprel",
    "may",
    "iyun",
    "iyul",
    "avgust",
    "sentabr",
    "oktabr",
    "noyabr",
    "dekabr",
  ],
  ru: [
    "января",
    "февраля",
    "марта",
    "апреля",
    "мая",
    "июня",
    "июля",
    "августа",
    "сентября",
    "октября",
    "ноября",
    "декабря",
  ],
} as const;
const L = (lang: string) => (lang === "ru" ? "ru" : "uz");
const fullDate = (iso: string, lang: string) => {
  const d = new Date(iso);
  const l = L(lang);
  return `${d.getDate()}-${MONTH[l][d.getMonth()]}, ${WD_LONG[l][d.getDay()]}`.replace(
    /^(\d+)-/,
    l === "ru" ? "$1 " : "$1-",
  );
};

function Pick({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "mx-card w-full px-4 py-3 text-left transition",
        active ? "ring-2 ring-[var(--mx-accent)]" : "bg-[var(--mx-bg)]",
      )}
    >
      {children}
    </button>
  );
}

const STATUS_TONE = {
  booked: "brand",
  arrived: "blue",
  in_service: "amber",
  done: "green",
  cancelled: "gray",
  no_show: "red",
} as const;

export function BookingFlow({
  base,
  onBack,
}: {
  base: string;
  onBack: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [tab, setTab] = useState<"new" | "mine">("new");
  return (
    <Screen title={t("booking.tab")} onBack={onBack}>
      <div
        className="mb-2 flex justify-end gap-1"
        role="group"
        aria-label="Til / Язык"
      >
        {(["uz", "ru"] as const).map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => setLocale(l)}
            className={clsx(
              "rounded-full px-3 py-1 text-xs font-extrabold uppercase",
              L(i18n.language) === l
                ? "bg-[var(--mx-accent)] text-white"
                : "bg-[var(--mx-sep)] text-[var(--mx-hint)]",
            )}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="mb-3 grid grid-cols-2 gap-1 rounded-full bg-[var(--mx-sep)] p-1 text-sm font-bold">
        {(["new", "mine"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={clsx(
              "rounded-full py-2",
              tab === k
                ? "bg-[var(--mx-bg)] shadow-sm"
                : "text-[var(--mx-hint)]",
            )}
          >
            {t(k === "new" ? "booking.newBooking" : "booking.mine")}
          </button>
        ))}
      </div>
      {tab === "new" ? (
        <NewBooking
          base={base}
          lang={i18n.language}
          onDone={() => setTab("mine")}
        />
      ) : (
        <Mine base={base} lang={i18n.language} />
      )}
    </Screen>
  );
}

function NewBooking({
  base,
  lang,
  onDone,
}: {
  base: string;
  lang: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [service, setService] = useState<BookingService | null>(null);
  const [barber, setBarber] = useState<Barber | null>(null);
  const [day, setDay] = useState(() => isoDay(new Date()));
  const [slot, setSlot] = useState<string | null>(null);

  const services = useQuery({
    queryKey: ["bk-services"],
    queryFn: () => shopApi.get<BookingService[]>(`${base}/booking/services`),
  });
  const barbers = useQuery({
    queryKey: ["bk-barbers"],
    queryFn: () => shopApi.get<Barber[]>(`${base}/booking/barbers`),
  });
  const slots = useQuery({
    queryKey: ["bk-slots", service?.id, barber?.id, day],
    queryFn: () =>
      shopApi.get<{ slots: string[] }>(
        `${base}/booking/slots?staff_id=${barber!.id}&service_id=${service!.id}&day=${day}`,
      ),
    enabled: !!service && !!barber,
  });
  const book = useMutation({
    mutationFn: () =>
      shopApi.post(`${base}/booking/appointments`, {
        staff_id: barber!.id,
        service_id: service!.id,
        starts_at: slot,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["bk-mine"] });
      onDone();
    },
    onError: () => {
      setSlot(null);
      qc.invalidateQueries({ queryKey: ["bk-slots"] });
    },
  });

  const days = Array.from(
    { length: 14 },
    (_, i) => new Date(Date.now() + i * 86_400_000),
  );
  const error = book.error instanceof ApiError ? book.error.code : null;

  if (services.isLoading || barbers.isLoading) return <Spinner />;
  if (!services.data?.length)
    return (
      <p className="py-16 text-center text-[var(--mx-hint)]">
        {t("booking.noServices")}
      </p>
    );

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h2 className="text-xs font-bold tracking-wide text-[var(--mx-hint)] uppercase">
          {t("booking.pickService")}
        </h2>
        {services.data.map((s) => (
          <Pick
            key={s.id}
            active={service?.id === s.id}
            onClick={() => {
              setService(s);
              setSlot(null);
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold">{s.name}</span>
              <span className="tabular font-extrabold">{money(s.price)}</span>
            </div>
            <p className="text-xs text-[var(--mx-hint)]">
              {s.duration_min} {t("booking.min")}
            </p>
          </Pick>
        ))}
      </section>

      {service && (
        <section className="space-y-2">
          <h2 className="text-xs font-bold tracking-wide text-[var(--mx-hint)] uppercase">
            {t("booking.pickBarber")}
          </h2>
          {(barbers.data ?? []).map((b) => (
            <Pick
              key={b.id}
              active={barber?.id === b.id}
              onClick={() => {
                setBarber(b);
                setSlot(null);
              }}
            >
              <span className="font-bold">{b.full_name}</span>
            </Pick>
          ))}
        </section>
      )}

      {service && barber && (
        <section className="space-y-3">
          <h2 className="text-xs font-bold tracking-wide text-[var(--mx-hint)] uppercase">
            {t("booking.pickDate")}
          </h2>
          <p className="text-sm font-bold capitalize">
            {MONTH[L(lang)][new Date(`${day}T12:00:00`).getMonth()]}{" "}
            {new Date(`${day}T12:00:00`).getFullYear()}
          </p>
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {days.map((d) => {
              const k = isoDay(d);
              const on = day === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setDay(k);
                    setSlot(null);
                  }}
                  className={clsx(
                    "flex w-14 shrink-0 flex-col items-center rounded-2xl py-2 transition",
                    on
                      ? "bg-[var(--mx-accent)] text-white shadow-md"
                      : "bg-[var(--mx-sep)]",
                  )}
                >
                  <span
                    className={clsx(
                      "text-[11px] font-semibold uppercase",
                      on ? "text-white/80" : "text-[var(--mx-hint)]",
                    )}
                  >
                    {WD[L(lang)][d.getDay()]}
                  </span>
                  <span className="tabular text-lg font-extrabold">
                    {d.getDate()}
                  </span>
                </button>
              );
            })}
          </div>
          <h2 className="text-xs font-bold tracking-wide text-[var(--mx-hint)] uppercase">
            {t("booking.pickTime")}
          </h2>
          {slots.isLoading ? (
            <Spinner className="py-6" />
          ) : !slots.data?.slots.length ? (
            <p className="py-4 text-center text-[var(--mx-hint)]">
              {t("booking.noSlots")}
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {slots.data.slots.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSlot(s)}
                  className={clsx(
                    "tabular rounded-xl py-2 text-sm font-bold",
                    slot === s
                      ? "bg-[var(--mx-accent)] text-white"
                      : "bg-[var(--mx-sep)]",
                  )}
                >
                  {hhmm(s)}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {slot && service && barber && (
        <section className="mx-card space-y-1 bg-[var(--mx-bg)] p-4">
          <h2 className="text-xs font-bold tracking-wide text-[var(--mx-hint)] uppercase">
            {t("booking.summary")}
          </h2>
          <p className="font-bold">
            {service.name} · {money(service.price)}
          </p>
          <p>{barber.full_name}</p>
          <p className="tabular">
            {fullDate(slot, lang)}, {hhmm(slot)}
          </p>
          {error && (
            <p className="pt-1 text-sm font-semibold text-red-600">
              {t(`booking.error.${error}`, { defaultValue: error })}
            </p>
          )}
          <button
            type="button"
            disabled={book.isPending}
            onClick={() => book.mutate()}
            className="mt-2 h-12 w-full rounded-2xl bg-[var(--mx-accent)] font-bold text-white disabled:opacity-60"
          >
            {t("booking.confirm")}
          </button>
        </section>
      )}
    </div>
  );
}

function Mine({ base, lang }: { base: string; lang: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["bk-mine"],
    queryFn: () => shopApi.get<Appointment[]>(`${base}/booking/appointments`),
  });
  const cancel = useMutation({
    mutationFn: (id: string) =>
      shopApi.post(`${base}/booking/appointments/${id}/cancel`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bk-mine"] }),
  });
  const error = cancel.error instanceof ApiError ? cancel.error.code : null;

  if (list.isLoading) return <Spinner />;
  if (!list.data?.length)
    return (
      <p className="py-16 text-center text-[var(--mx-hint)]">
        {t("booking.noMine")}
      </p>
    );
  return (
    <ul className="space-y-2.5">
      {error && (
        <li className="text-sm font-semibold text-red-600">
          {t(`booking.error.${error}`, { defaultValue: error })}
        </li>
      )}
      {list.data.map((a) => (
        <li key={a.id} className="mx-card mx-rise bg-[var(--mx-bg)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="tabular font-bold">
              {fullDate(a.starts_at, lang)}, {hhmm(a.starts_at)}
            </span>
            <Badge tone={STATUS_TONE[a.status]}>
              {t(`booking.status.${a.status}`)}
            </Badge>
          </div>
          <p className="mt-1 text-sm">
            {a.service_name} · {a.staff_name}
          </p>
          <p className="tabular mt-1 font-extrabold">{money(a.price)}</p>
          {a.status === "booked" && (
            <button
              type="button"
              onClick={() => cancel.mutate(a.id)}
              disabled={cancel.isPending}
              className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-red-600"
            >
              <CalendarCheck className="size-4" /> {t("booking.cancelBooking")}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
