/**
 * §7.4 Kunlik jurnal — tarbiyachi uchun.
 * Guruh + kun tanlanadi → bolalar ro'yxati → har biri uchun hisobot to'ldiriladi va yuboriladi.
 * Status oqimi: Qoralama → To'ldirilmoqda → Yuborildi → Ota-ona ko'rdi → Izoh qoldirdi
 */

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import { useAuthStore } from "@/store/authStore";
import SearchableSelect from "@/components/ui/SearchableSelect";
import DailyReportForm from "./DailyReportForm";
import type { DailyReport, GroupDayResponse } from "./types";
import { REPORT_STATUS, MOOD } from "./types";

interface Group { id: number; name: string; branch_name?: string }

const TEACHER_ROLES = ["TEACHER", "ASSISTANT_TEACHER"];

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function DailyJournalPage() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const isTeacher = !!user && TEACHER_ROLES.includes(user.role);

  const [groupId, setGroupId] = useState("");
  const [day, setDay] = useState(todayISO());
  const [editing, setEditing] = useState<{ studentId: number; name: string; report: DailyReport | null } | null>(null);

  const { data: groups = [] } = useQuery<Group[]>({
    queryKey: ["journal-groups", isTeacher],
    queryFn: () =>
      isTeacher
        ? api.get("/teacher/groups/").then((r) => r.data)
        : api.get("/groups/?status=ACTIVE&page_size=100").then((r) => r.data.results ?? r.data),
  });

  // Birinchi guruhni avtomatik tanlash
  useEffect(() => {
    if (!groupId && groups.length > 0) setGroupId(String(groups[0].id));
  }, [groups, groupId]);

  const { data, isLoading } = useQuery<GroupDayResponse>({
    queryKey: ["journal-group-day", groupId, day],
    queryFn: () => api.get(`/daily-reports/group-day/?group=${groupId}&date=${day}`).then((r) => r.data),
    enabled: !!groupId,
  });

  const sendMutation = useMutation({
    mutationFn: (id: number) => api.post(`/daily-reports/${id}/send/`),
    onSuccess: () => {
      toast.success("Hisobot ota-onaga yuborildi");
      qc.invalidateQueries({ queryKey: ["journal-group-day"] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const rows = data?.rows ?? [];
  const t = data?.totals;

  return (
    <div className="min-h-screen">
      <div className="bg-white border-b px-4 md:px-6 py-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Kunlik jurnal</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Har bir bola uchun ovqat, uyqu, kayfiyat va sog'liq holatini yozing
          </p>
        </div>
      </div>

      <div className="px-4 md:px-6 pt-4 space-y-4">
        {/* Boshqaruv */}
        <div className="flex flex-wrap items-center gap-3">
          <SearchableSelect
            className="w-full sm:w-56"
            value={groupId}
            onChange={setGroupId}
            placeholder="Guruh tanlang"
            emptyLabel="— Guruh tanlang —"
            allowEmpty={false}
            options={groups.map((g) => ({ value: String(g.id), label: g.name, sub: g.branch_name }))}
          />
          <input
            type="date"
            value={day}
            max={todayISO()}
            onChange={(e) => setDay(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {day !== todayISO() && (
            <button onClick={() => setDay(todayISO())} className="text-xs text-blue-600 hover:underline">
              Bugun
            </button>
          )}
        </div>

        {/* Progress */}
        {t && (
          <div className="grid grid-cols-3 gap-3">
            {[
              { l: "Bolalar", v: t.children, c: "text-gray-900" },
              { l: "To'ldirilgan", v: t.filled, c: "text-blue-700" },
              { l: "Yuborilgan", v: t.sent, c: "text-green-700" },
            ].map((s) => (
              <div key={s.l} className="kpi-card !p-3 text-center">
                <p className={`text-xl font-bold ${s.c}`}>{s.v}</p>
                <p className="text-[11px] text-gray-400 mt-0.5">{s.l}</p>
              </div>
            ))}
          </div>
        )}

        {/* Bolalar */}
        {!groupId ? (
          <div className="bg-white rounded-2xl border p-12 text-center text-gray-400">
            <p className="text-3xl mb-2">📖</p>
            <p>Boshlash uchun guruh tanlang</p>
          </div>
        ) : isLoading ? (
          <div className="space-y-2">
            {[...Array(5)].map((_, i) => <div key={i} className="h-20 bg-white rounded-2xl border animate-pulse" />)}
          </div>
        ) : rows.length === 0 ? (
          <div className="bg-white rounded-2xl border p-12 text-center text-gray-400">
            <p className="text-3xl mb-2">👶</p>
            <p>Guruhda faol bola yo'q</p>
          </div>
        ) : (
          <div className="space-y-2">
            {rows.map((row) => {
              const r = row.report;
              const st = r ? REPORT_STATUS[r.status] : null;
              const canSend = r && r.status === "IN_PROGRESS";
              return (
                <div key={row.student_id} className="bg-white rounded-2xl border border-gray-200 p-3.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold shrink-0">
                      {row.full_name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900 text-sm">{row.full_name}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        {st ? (
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${st.cls}`}>{st.label}</span>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 font-medium">
                            To'ldirilmagan
                          </span>
                        )}
                        {r?.mood && (
                          <span className="text-[10px] text-gray-500">{MOOD[r.mood]?.icon} {MOOD[r.mood]?.label}</span>
                        )}
                        {r?.parent_comment && <span className="text-[10px] text-purple-600">💬 Ota-ona izohi</span>}
                      </div>
                    </div>

                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => setEditing({ studentId: row.student_id, name: row.full_name, report: r })}
                        className="text-xs border border-blue-200 text-blue-700 hover:bg-blue-50 rounded-lg px-3 py-2 font-medium transition-colors"
                      >
                        {r ? "Tahrirlash" : "To'ldirish"}
                      </button>
                      {canSend && (
                        <button
                          onClick={() => sendMutation.mutate(r!.id)}
                          disabled={sendMutation.isPending}
                          className="text-xs bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg px-3 py-2 font-medium transition-colors"
                        >
                          Yuborish
                        </button>
                      )}
                    </div>
                  </div>

                  {r?.parent_comment && (
                    <p className="mt-2.5 text-xs text-gray-600 bg-purple-50 border border-purple-100 rounded-lg px-3 py-2">
                      <b>Ota-ona:</b> {r.parent_comment}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {editing && data && (
        <DailyReportForm
          studentId={editing.studentId}
          studentName={editing.name}
          reportDate={day}
          existing={editing.report}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            qc.invalidateQueries({ queryKey: ["journal-group-day"] });
          }}
        />
      )}
    </div>
  );
}
