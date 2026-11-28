import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogIn, LogOut } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../shared/api";
import type { AttendanceToday } from "../../shared/types";
import { Button, Card } from "../../shared/ui";
import { useMe } from "../App";
import { timeIn, todayIn } from "../hr";
import { submit } from "../offline/outbox";
import { api } from "../session";
import { IconBadge } from "./kit";

/** Xodimning o'zi «Keldim / Ketdim» bosadigan kartasi. Bosh sahifada va Davomat sahifasida ishlatiladi. */
export function CheckInCard() {
  const { t } = useTranslation();
  const { tenant } = useMe();
  const qc = useQueryClient();
  const today = useQuery({ queryKey: ["attendance", "today"], queryFn: () => api.get<AttendanceToday>("/api/attendance/today") });

  const act = useMutation({
    mutationFn: (action: "check-in" | "check-out") => submit<AttendanceToday>({ kind: "attendance", action }),
    onSuccess: (data) => {
      if (!data) return; // navbatda — ekran allaqachon yangilangan
      qc.setQueryData(["attendance", "today"], data);
      qc.invalidateQueries({ queryKey: ["attendance"] });
      qc.invalidateQueries({ queryKey: ["payroll"] });
    },
    // Boshqa qurilmadan allaqachon belgilangan bo'lishi mumkin — holatni yangilaymiz
    onError: (e) => {
      if (e instanceof ApiError && e.status === 409) qc.invalidateQueries({ queryKey: ["attendance", "today"] });
    },
  });

  // Oflaynda saqlangan kun eskirgan bo'lsa, bugun hali belgilanmagan hisoblanadi
  const date = todayIn(tenant.timezone);
  const d = today.data && today.data.work_date < date ? { work_date: date, check_in: null, check_out: null } : today.data;
  const state = !d?.check_in ? "idle" : d.check_out ? "done" : "working";

  return (
    <Card className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
      <IconBadge accent={state === "working" ? "mint" : state === "done" ? "aqua" : "sun"}>
        {state === "idle" ? <LogIn /> : <LogOut />}
      </IconBadge>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-zinc-500">{t("attendance.today")}</p>
        <p className="text-lg leading-snug font-extrabold">
          {!d
            ? "…"
            : state === "idle"
              ? t("attendance.notStarted")
              : state === "working"
                ? t("attendance.working", { time: timeIn(d.check_in, tenant.timezone) })
                : t("attendance.finished", { from: timeIn(d.check_in, tenant.timezone), to: timeIn(d.check_out, tenant.timezone) })}
        </p>
      </div>
      {state === "idle" && (
        <Button size="lg" loading={act.isPending} onClick={() => act.mutate("check-in")}>
          <LogIn className="size-4" /> {t("attendance.checkIn")}
        </Button>
      )}
      {state === "working" && (
        <Button size="lg" variant="secondary" loading={act.isPending} onClick={() => act.mutate("check-out")}>
          <LogOut className="size-4" /> {t("attendance.checkOut")}
        </Button>
      )}
    </Card>
  );
}
