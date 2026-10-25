import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/axios";

interface Notification {
  id: number;
  title: string;
  message: string;
  channel: string;
  notification_type: string;
  type_display: string;
  priority: string;
  priority_display: string;
  status: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

const TYPE_ICONS: Record<string, string> = {
  PAYMENT_RECEIPT:   "💳",
  PAYMENT_REMINDER:  "⏰",
  DEBT_REMINDER:     "⚠️",
  ATTENDANCE_MARKED: "✅",
  ATTENDANCE_MISSING:"❌",
  DAILY_REPORT:      "📊",
  MONTHLY_REPORT:    "📈",
  SALARY_CALCULATED: "💰",
  SALARY_PAID:       "💸",
  KPI_REPORT:        "🎯",
  LESSON_CANCELED:   "🚫",
  LESSON_RESCHEDULED:"🔄",
  SYSTEM_ALERT:      "🔔",
  ADMIN_MESSAGE:     "📢",
  PARENT_FEEDBACK:   "💬",
};

const PRIORITY_CONFIG: Record<string, { color: string; dot: string }> = {
  LOW:    { color: "text-gray-400",  dot: "bg-gray-300" },
  NORMAL: { color: "text-blue-500",  dot: "bg-blue-400" },
  HIGH:   { color: "text-orange-500",dot: "bg-orange-400" },
  URGENT: { color: "text-red-500",   dot: "bg-red-500" },
};

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "Hozirgina";
  if (min < 60) return `${min} daqiqa oldin`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} soat oldin`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} kun oldin`;
  return new Date(dateStr).toLocaleDateString("uz-UZ");
}

export default function NotificationsPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"all" | "unread">("all");

  const { data, isLoading } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.get("/notifications/?page_size=100").then((r) => r.data),
    refetchInterval: 30_000,
  });

  const readMutation = useMutation({
    mutationFn: (id: number) => api.post(`/notifications/${id}/read/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const readAllMutation = useMutation({
    mutationFn: () => api.post("/notifications/read-all/"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const all: Notification[] = data?.results ?? [];
  const unread = all.filter((n) => !n.is_read);
  const shown = filter === "unread" ? unread : all;

  return (
    <div className="p-4 md:p-6 max-w-3xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-gray-900">Bildirishnomalar</h1>
          {unread.length > 0 && (
            <span className="bg-blue-600 text-white text-xs font-bold px-2 py-0.5 rounded-full">
              {unread.length}
            </span>
          )}
        </div>
        {unread.length > 0 && (
          <button
            onClick={() => readAllMutation.mutate()}
            disabled={readAllMutation.isPending}
            className="text-sm text-blue-600 hover:text-blue-800 font-medium disabled:opacity-50 flex items-center gap-1"
          >
            ✓✓ Hammasini o'qildi
          </button>
        )}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 bg-gray-100 p-1 rounded-lg w-fit mb-5">
        {(["all", "unread"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              filter === f ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {f === "all" ? `Barchasi (${all.length})` : `O'qilmagan (${unread.length})`}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="space-y-2">
        {isLoading && [...Array(5)].map((_, i) => (
          <div key={i} className="bg-white rounded-xl border p-4 animate-pulse">
            <div className="flex gap-3">
              <div className="w-10 h-10 bg-gray-100 rounded-xl shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-gray-100 rounded w-3/4" />
                <div className="h-3 bg-gray-100 rounded w-full" />
                <div className="h-3 bg-gray-100 rounded w-1/3" />
              </div>
            </div>
          </div>
        ))}

        {!isLoading && shown.length === 0 && (
          <div className="text-center py-16 text-gray-400">
            <p className="text-5xl mb-3">🔔</p>
            <p className="text-lg font-medium text-gray-500 mb-1">
              {filter === "unread" ? "O'qilmagan bildirishnomalar yo'q" : "Bildirishnomalar yo'q"}
            </p>
            <p className="text-sm">Yangi bildirishnomalar shu yerda ko'rinadi</p>
          </div>
        )}

        {shown.map((n) => {
          const icon = TYPE_ICONS[n.notification_type] ?? "📌";
          const priority = PRIORITY_CONFIG[n.priority] ?? PRIORITY_CONFIG.NORMAL;
          return (
            <div
              key={n.id}
              onClick={() => !n.is_read && readMutation.mutate(n.id)}
              className={`rounded-xl border p-4 transition-all ${
                n.is_read
                  ? "bg-white border-gray-100"
                  : "bg-blue-50 border-blue-100 cursor-pointer hover:border-blue-300"
              }`}
            >
              <div className="flex items-start gap-3">
                {/* Icon */}
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 ${
                  n.is_read ? "bg-gray-100" : "bg-blue-100"
                }`}>
                  {icon}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className={`text-sm leading-snug ${n.is_read ? "text-gray-700" : "font-semibold text-gray-900"}`}>
                      {n.title}
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* Priority dot */}
                      <span className={`w-2 h-2 rounded-full ${priority.dot}`} title={n.priority_display} />
                      {!n.is_read && (
                        <span className="w-2 h-2 rounded-full bg-blue-500" />
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{n.message}</p>
                  <div className="flex items-center gap-3 mt-2">
                    <span className="text-xs text-gray-400">{timeAgo(n.created_at)}</span>
                    <span className="text-xs text-gray-300">·</span>
                    <span className="text-xs text-gray-400">{n.type_display}</span>
                    {n.channel !== "SYSTEM" && (
                      <>
                        <span className="text-xs text-gray-300">·</span>
                        <span className="text-xs text-gray-400">{n.channel}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
