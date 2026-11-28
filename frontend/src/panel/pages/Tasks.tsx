import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { ArrowRight, Check, ChevronDown, CircleCheck, EyeOff, Lightbulb, ListChecks, RotateCcw, UserPlus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { dateTime } from "../../shared/format";
import { currentLocale } from "../../shared/i18n";
import type { Task, User } from "../../shared/types";
import { Badge, Button, Card, Empty, Spinner } from "../../shared/ui";
import { useMe } from "../App";
import { api } from "../session";
import { Chip, ChipRow, IconBadge, PageHeader } from "../components/kit";

export function ProgressBar({ done, total, className }: { done: number; total: number; className?: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div className={clsx("h-3 overflow-hidden rounded-full border-2 border-[var(--line)] bg-white dark:bg-ink-800", className)} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-brand-gradient transition-all duration-500" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Vazifa matni: backend ikkala tilni qaytaradi, joriy tilni tanlaymiz. */
const tr = <T,>(v: Record<"uz" | "ru", T>): T => v[currentLocale()];

export function Tasks() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<"open" | "archive">("open");
  const tasks = useQuery({ queryKey: ["tasks"], queryFn: () => api.get<Task[]>("/api/tasks") });

  const open = (tasks.data ?? []).filter((x) => x.status === "open");
  const archive = (tasks.data ?? []).filter((x) => x.status !== "open");
  const list = tab === "open" ? open : archive;

  return (
    <div className="space-y-5">
      <PageHeader title={t("tasks.title")} subtitle={t("tasks.subtitle")} />

      <ChipRow>
        {(["open", "archive"] as const).map((k) => (
          <Chip key={k} active={tab === k} onClick={() => setTab(k)}>
            {t(`tasks.${k}`)}
            <span className="tabular text-xs opacity-70">{k === "open" ? open.length : archive.length}</span>
          </Chip>
        ))}
      </ChipRow>

      {tasks.isLoading ? (
        <Spinner />
      ) : !list.length ? (
        <Card>
          <Empty icon={<CircleCheck className="size-10" />} title={tab === "open" ? t("tasks.allDone") : t("tasks.empty")}>
            {tab === "open" && t("tasks.allDoneHint")}
          </Empty>
        </Card>
      ) : (
        <div className="space-y-4">
          {list.map((task) => (
            <TaskCard key={task.key} task={task} defaultOpen={tab === "open" && list.length === 1} />
          ))}
        </div>
      )}
    </div>
  );
}

function TaskCard({ task, defaultOpen }: { task: Task; defaultOpen: boolean }) {
  const { t } = useTranslation();
  const { user } = useMe();
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(defaultOpen);
  const [assigning, setAssigning] = useState(false);
  const isAdmin = user.roles.includes("owner") || user.roles.includes("admin");
  const archived = task.status !== "open";

  const refresh = (updated: Task) => {
    qc.setQueryData<Task[]>(["tasks"], (prev) => prev?.map((x) => (x.key === updated.key ? updated : x)));
  };
  const act = useMutation({
    mutationFn: (action: "complete" | "reopen" | "dismiss") => api.post<Task>(`/api/tasks/${task.key}/${action}`),
    onSuccess: refresh,
  });

  const steps = tr(task.steps);
  const tips = tr(task.tips) ?? [];

  return (
    <Card className={clsx("overflow-hidden", archived && "opacity-80")}>
      <div className="flex items-start gap-3 p-4 sm:p-5">
        <IconBadge accent={task.status === "done" ? "mint" : task.status === "dismissed" ? "aqua" : "sun"}>
          {task.status === "done" ? <Check /> : task.status === "dismissed" ? <EyeOff /> : <ListChecks />}
        </IconBadge>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg leading-snug font-extrabold tracking-tight">{tr(task.title)}</h2>
            {task.assigned_to_me && <Badge tone="brand">{t("tasks.assignedToMe")}</Badge>}
          </div>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{tr(task.summary)}</p>

          {task.progress && (
            <div className="mt-3 flex items-center gap-3">
              <ProgressBar done={task.progress.done} total={task.progress.total} className="flex-1" />
              <span className="tabular text-xs font-semibold text-zinc-500">
                {t("tasks.progress", { done: task.progress.done, total: task.progress.total })}
              </span>
            </div>
          )}

          {archived && (
            <p className="mt-2 text-xs text-zinc-500">
              {task.status === "dismissed"
                ? t("tasks.dismissed")
                : task.completed_at
                  ? task.completed_by
                    ? t("tasks.doneBy", { date: dateTime(task.completed_at), name: task.completed_by })
                    : t("tasks.doneAuto", { date: dateTime(task.completed_at) })
                  : null}
            </p>
          )}

          {task.assignees.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {task.assignees.map((a) => (
                <Badge key={a.id}>{a.full_name}</Badge>
              ))}
            </div>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between rule-t px-4 py-2.5 text-sm font-extrabold text-brand-700 hover:bg-mist sm:px-5 dark:text-brand-300 dark:hover:bg-ink-800/50"
      >
        {t("tasks.howTo")}
        <ChevronDown className={clsx("size-4 transition", expanded && "rotate-180")} />
      </button>

      {expanded && (
        <div className="space-y-4 rule-t bg-mist/60 px-4 py-4 sm:px-5 dark:bg-ink-950/40">
          <ol className="space-y-3">
            {steps.map((step, i) => (
              <li key={i} className="flex gap-3 text-sm leading-relaxed">
                <span className="tabular flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-ink-950 bg-sun text-xs font-extrabold text-ink-950">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          {tips.length > 0 && (
            <div className="rounded-2xl border-2 border-ink-950 bg-sun/35 p-3 text-sm font-medium dark:border-sun/60 dark:bg-sun/10">
              <p className="mb-1 flex items-center gap-1.5 font-semibold">
                <Lightbulb className="size-4" /> {t("tasks.tips")}
              </p>
              <ul className="list-disc space-y-1 pl-5">
                {tips.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {assigning && <Assign task={task} onDone={(u) => { refresh(u); setAssigning(false); }} onCancel={() => setAssigning(false)} />}

      <div className="flex flex-wrap items-center gap-3 rule-t px-4 py-3 sm:px-5">
        {!archived && (
          <Link to={task.link}>
            <Button size="sm">
              {t("tasks.go")} <ArrowRight className="size-4" />
            </Button>
          </Link>
        )}
        {!archived && !task.per_user && (
          <Button size="sm" variant="secondary" loading={act.isPending && act.variables === "complete"} onClick={() => act.mutate("complete")}>
            <Check className="size-4" /> {t("tasks.markDone")}
          </Button>
        )}
        {!archived && !task.per_user && isAdmin && (
          <Button size="sm" variant="ghost" onClick={() => setAssigning(!assigning)}>
            <UserPlus className="size-4" /> {t("tasks.assign")}
          </Button>
        )}
        {!archived && isAdmin && !task.per_user && (
          <Button size="sm" variant="ghost" className="ml-auto" loading={act.isPending && act.variables === "dismiss"} onClick={() => act.mutate("dismiss")}>
            <EyeOff className="size-4" /> {t("tasks.dismiss")}
          </Button>
        )}
        {archived && isAdmin && !task.per_user && (
          <Button size="sm" variant="secondary" loading={act.isPending} onClick={() => act.mutate("reopen")}>
            <RotateCcw className="size-4" /> {t("tasks.reopen")}
          </Button>
        )}
        {archived && (
          <Link to={task.link} className="ml-auto text-sm font-semibold text-brand-600 dark:text-brand-300">
            {t("tasks.go")}
          </Link>
        )}
      </div>
    </Card>
  );
}

function Assign({ task, onDone, onCancel }: { task: Task; onDone: (t: Task) => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const users = useQuery({ queryKey: ["users"], queryFn: () => api.get<User[]>("/api/users") });
  const [selected, setSelected] = useState<string[]>(task.assignees.map((a) => a.id));
  const save = useMutation({
    mutationFn: () => api.put<Task>(`/api/tasks/${task.key}/assignees`, { user_ids: selected }),
    onSuccess: onDone,
  });
  const toggle = (id: string) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  return (
    <div className="space-y-3 rule-t px-4 py-4 sm:px-5">
      <p className="text-sm text-zinc-500">{t("tasks.assignHint")}</p>
      <div className="flex flex-wrap gap-2">
        {(users.data ?? [])
          .filter((u) => u.is_active)
          .map((u) => (
            <Chip key={u.id} active={selected.includes(u.id)} onClick={() => toggle(u.id)}>
              {u.full_name}
            </Chip>
          ))}
      </div>
      <div className="flex gap-2">
        <Button size="sm" loading={save.isPending} onClick={() => save.mutate()}>
          {t("common.save")}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
      </div>
    </div>
  );
}
