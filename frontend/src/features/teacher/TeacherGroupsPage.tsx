import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "@/api/axios";

interface Group {
  id: number;
  name: string;
  branch_name: string;
  course_name: string | null;
  student_count: number;
  schedules?: {
    weekday: number;
    weekday_display: string;
    start_time: string;
    end_time: string;
    room?: string;
  }[];
}

const TODAY_ISO = new Date().toISOString().split("T")[0];

function todayDow(): number {
  const d = new Date().getDay();
  return d === 0 ? 7 : d;
}

export default function TeacherGroupsPage() {
  const { data: groups = [], isLoading } = useQuery<Group[]>({
    queryKey: ["teacher-my-groups"],
    queryFn: () => api.get("/teacher/groups/").then((r) => r.data),
    staleTime: 2 * 60 * 1000,
  });

  const todayDow_ = todayDow();

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-gray-900">Guruhlarim</h1>
        <p className="text-gray-500 text-sm mt-0.5">
          {groups.length > 0 ? `${groups.length} ta guruh` : "Guruhlar yuklanmoqda"}
        </p>
      </div>

      {isLoading && (
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-24 bg-white rounded-xl border animate-pulse" />
          ))}
        </div>
      )}

      {!isLoading && groups.length === 0 && (
        <div className="bg-white rounded-xl border p-10 text-center text-gray-400">
          <p className="text-3xl mb-3">👥</p>
          <p className="font-medium text-gray-600">Sizga biriktirilgan guruh yo'q</p>
          <p className="text-sm mt-1">Admin orqali guruhga tarbiyachi sifatida qo'shiling</p>
        </div>
      )}

      <div className="space-y-3">
        {groups.map((g) => {
          const hasClassToday = g.schedules?.some((s) => s.weekday === todayDow_);
          return (
            <div key={g.id} className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-4">
              {/* Color badge */}
              <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                <span className="text-blue-600 font-bold text-sm">
                  {g.name.charAt(0).toUpperCase()}
                </span>
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-semibold text-gray-900">{g.name}</p>
                  {hasClassToday && (
                    <span className="text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">
                      Bugun dars bor
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-400 mt-0.5">
                  {g.course_name ? `${g.course_name} · ` : ""}{g.branch_name} · {g.student_count} bola
                </p>
                {g.schedules && g.schedules.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-1.5">
                    {g.schedules.map((s, i) => (
                      <span key={i} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                        {s.weekday_display} {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}
                        {s.room ? ` · ${s.room}` : ""}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-col gap-2 shrink-0">
                <Link
                  to={`/teacher/attendance?group=${g.id}&date=${TODAY_ISO}`}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium px-3 py-2 rounded-lg transition-colors text-center"
                >
                  Davomat kiritish
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}