/**
 * Teacher Dashboard — bugungi darslar va davomat.
 */

import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle, Clock, Users } from "lucide-react";
import { api } from "@/api/axios";
import { useAuthStore } from "@/store/authStore";

export default function TeacherDashboard() {
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ["teacher-dashboard"],
    queryFn: () => api.get("/teacher/dashboard/").then((r) => r.data),
    staleTime: 2 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 p-4">
        <div className="animate-pulse space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-xl border p-5 h-24" />
          ))}
        </div>
      </div>
    );
  }

  const todayGroups = data?.today_groups || [];
  const pendingCount = data?.attendance_pending_count || 0;

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-xl font-bold text-gray-900">Salom, {user?.full_name}!</h1>
        <p className="text-gray-500 text-sm">
          {new Date().toLocaleDateString("uz-UZ", {
            weekday: "long", day: "numeric", month: "long",
          })}
        </p>
      </div>

      {/* Davomat eslatmasi */}
      {pendingCount > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-5 flex items-center gap-3">
          <Clock className="w-5 h-5 text-amber-600 flex-shrink-0" />
          <div>
            <p className="text-amber-800 font-medium text-sm">
              {pendingCount} ta guruh uchun davomat kiritilmagan
            </p>
            <Link to="/teacher/attendance" className="text-amber-600 text-xs underline">
              Davomat kiritish →
            </Link>
          </div>
        </div>
      )}

      {/* Bugungi darslar */}
      <h2 className="text-base font-semibold text-gray-900 mb-3">Bugungi Darslar</h2>

      {todayGroups.length === 0 ? (
        <div className="bg-white rounded-xl border p-8 text-center text-gray-400">
          <p className="text-lg mb-1">📅</p>
          <p>Bugun dars yo'q</p>
        </div>
      ) : (
        <div className="space-y-3">
          {todayGroups.map((group: {
            id: number;
            name: string;
            branch: string;
            student_count: number;
            attendance_submitted: boolean;
            schedule: Array<{ start: string; end: string; room: string }>;
          }) => (
            <div
              key={group.id}
              onClick={() => navigate(`/teacher/attendance/monthly?group=${group.id}`)}
              className="bg-white rounded-xl border p-4 flex items-center gap-4 cursor-pointer hover:border-blue-300 hover:shadow-sm transition-all"
            >
              {/* Davomat holati */}
              <div className="flex-shrink-0">
                {group.attendance_submitted ? (
                  <CheckCircle className="w-8 h-8 text-green-500" />
                ) : (
                  <div className="w-8 h-8 rounded-full border-2 border-amber-400 flex items-center justify-center">
                    <Clock className="w-4 h-4 text-amber-400" />
                  </div>
                )}
              </div>

              {/* Ma'lumotlar */}
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900">{group.name}</p>
                <p className="text-sm text-gray-500">{group.branch}</p>
                <div className="flex items-center gap-3 mt-1">
                  {group.schedule.map((s, i) => (
                    <span key={i} className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                      {s.start} – {s.end} {s.room && `(${s.room})`}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-blue-600 mt-1.5">Bolalar va davomatni ko'rish →</p>
              </div>

              {/* Bolalar soni */}
              <div className="flex items-center gap-1 text-gray-500">
                <Users className="w-4 h-4" />
                <span className="text-sm">{group.student_count}</span>
              </div>

              {/* Davomat tugmasi */}
              {!group.attendance_submitted && (
                <Link
                  to={`/teacher/attendance?group=${group.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="bg-blue-600 text-white text-sm px-3 py-2 rounded-lg hover:bg-blue-700 transition-colors flex-shrink-0"
                >
                  Davomat
                </Link>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Statistika */}
      <div className="grid grid-cols-2 gap-3 mt-5">
        <div className="bg-white rounded-xl border p-4 text-center">
          <p className="text-2xl font-bold text-blue-600">{data?.total_groups || 0}</p>
          <p className="text-xs text-gray-500 mt-1">Guruhlar</p>
        </div>
        <div className="bg-white rounded-xl border p-4 text-center">
          <p className="text-2xl font-bold text-green-600">{data?.total_students || 0}</p>
          <p className="text-xs text-gray-500 mt-1">Bolalar</p>
        </div>
      </div>
    </div>
  );
}
