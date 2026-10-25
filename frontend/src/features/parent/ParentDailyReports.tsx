/**
 * §8.2 Ota-ona kabineti — kunlik hisobotlar.
 * Ota-ona faqat YUBORILGAN hisobotlarni ko'radi (backend scope).
 * Ochilganda avtomatik "Ko'rdim" belgilanadi; izoh qoldirish mumkin.
 */

import { useState } from "react";
import type { ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import type { DailyReport } from "@/features/dailyreports/types";
import { REPORT_STATUS, MOOD, PORTION, SLEEP_QUALITY } from "@/features/dailyreports/types";

function fmtDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("uz-UZ", { day: "numeric", month: "long", weekday: "short" });
}

function fmtSleep(minutes: number | null) {
  if (!minutes || minutes <= 0) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} soat${m ? ` ${m} daq` : ""}` : `${m} daqiqa`;
}

/** Bitta ma'lumot qatori — qiymati bo'lmasa umuman chizilmaydi */
function Item({ label, value }: { label: string; value: ReactNode }) {
  if (value === null || value === undefined || value === "" || value === false) return null;
  return (
    <div className="flex justify-between gap-3 py-1.5 text-sm">
      <span className="text-gray-500 shrink-0">{label}</span>
      <span className="text-gray-900 font-medium text-right">{value}</span>
    </div>
  );
}

function Block({ title, icon, children }: { title: string; icon: string; children: ReactNode }) {
  return (
    <div className="border border-gray-100 rounded-xl p-3">
      <p className="text-xs font-semibold text-gray-500 mb-1">{icon} {title}</p>
      {children}
    </div>
  );
}

function ReportCard({ report }: { report: DailyReport }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState("");

  const st = REPORT_STATUS[report.status];
  const mood = report.mood ? MOOD[report.mood] : null;

  const viewedMutation = useMutation({
    mutationFn: () => api.post(`/daily-reports/${report.id}/mark-viewed/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["parent-daily-reports"] }),
  });

  const commentMutation = useMutation({
    mutationFn: () => api.post(`/daily-reports/${report.id}/comment/`, { comment }),
    onSuccess: () => {
      toast.success("Izohingiz yuborildi");
      setComment("");
      qc.invalidateQueries({ queryKey: ["parent-daily-reports"] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  function toggle() {
    const next = !open;
    setOpen(next);
    // Birinchi ochilganda "Ko'rdim" belgilanadi
    if (next && report.status === "SENT") viewedMutation.mutate();
  }

  const sleep = fmtSleep(report.sleep_minutes);
  const meals = [
    report.breakfast && `Nonushta: ${PORTION[report.breakfast].label}`,
    report.lunch && `Tushlik: ${PORTION[report.lunch].label}`,
    report.snack && `Kechki: ${PORTION[report.snack].label}`,
  ].filter(Boolean);

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <button onClick={toggle} className="w-full flex items-center gap-3 p-4 text-left hover:bg-gray-50 transition-colors">
        <div className="text-2xl shrink-0">{mood?.icon ?? "📋"}</div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-gray-900 text-sm">{report.student_name}</p>
          <p className="text-xs text-gray-400">
            {fmtDate(report.report_date)}
            {mood && ` · ${mood.label}`}
            {sleep && ` · ${sleep} uxladi`}
          </p>
        </div>
        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0 ${st.cls}`}>{st.label}</span>
        <span className="text-gray-300 shrink-0">{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-2.5 border-t border-gray-100 pt-3">
          {(mood || report.activity_level || report.general_comment) && (
            <Block title="Holat" icon="🙂">
              <Item label="Kayfiyat" value={mood ? `${mood.icon} ${mood.label}` : null} />
              <Item label="Faollik" value={report.activity_level ? `${report.activity_level}/5` : null} />
              <Item label="Izoh" value={report.general_comment} />
            </Block>
          )}

          {(meals.length > 0 || report.water_glasses || report.meal_note) && (
            <Block title="Ovqat" icon="🍽">
              {meals.map((m) => <p key={m as string} className="text-sm text-gray-700 py-0.5">{m}</p>)}
              <Item label="Suv" value={report.water_glasses ? `${report.water_glasses} stakan` : null} />
              <Item label="Izoh" value={report.meal_note} />
            </Block>
          )}

          {(sleep || report.sleep_quality) && (
            <Block title="Uyqu" icon="😴">
              <Item label="Davomiyligi" value={sleep} />
              <Item label="Vaqti" value={report.sleep_start && report.sleep_end ? `${report.sleep_start.slice(0, 5)}–${report.sleep_end.slice(0, 5)}` : null} />
              <Item label="Sifati" value={report.sleep_quality ? SLEEP_QUALITY[report.sleep_quality].label : null} />
            </Block>
          )}

          {(report.activities || report.learned_topic || report.achievement) && (
            <Block title="Faoliyat" icon="🎨">
              <Item label="Mashg'ulot" value={report.activities} />
              <Item label="Mavzu" value={report.learned_topic} />
              <Item label="Yutuq" value={report.achievement} />
            </Block>
          )}

          {(report.toilet_count !== null || report.clothes_changed || report.hygiene_note) && (
            <Block title="Gigiyena" icon="🧼">
              <Item label="Hojatxona" value={report.toilet_count !== null ? `${report.toilet_count} marta` : null} />
              <Item label="Kiyim" value={report.clothes_changed ? "Almashtirildi" : null} />
              <Item label="Izoh" value={report.hygiene_note} />
            </Block>
          )}

          {(report.temperature || report.medication_given || report.symptoms) && (
            <Block title="Sog'liq" icon="🩺">
              <Item label="Harorat" value={report.temperature ? `${report.temperature} °C` : null} />
              <Item label="Dori" value={report.medication_given} />
              <Item label="Alomatlar" value={report.symptoms} />
            </Block>
          )}

          {report.recommendation && (
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-3">
              <p className="text-xs font-semibold text-blue-700 mb-1">💡 Tarbiyachi tavsiyasi</p>
              <p className="text-sm text-blue-900">{report.recommendation}</p>
            </div>
          )}

          {/* Izoh */}
          {report.parent_comment ? (
            <div className="bg-purple-50 border border-purple-100 rounded-xl p-3">
              <p className="text-xs font-semibold text-purple-700 mb-1">💬 Sizning izohingiz</p>
              <p className="text-sm text-purple-900">{report.parent_comment}</p>
            </div>
          ) : (
            <div className="pt-1">
              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Tarbiyachiga izoh yozing..."
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              />
              <button
                onClick={() => commentMutation.mutate()}
                disabled={!comment.trim() || commentMutation.isPending}
                className="mt-2 w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-sm font-semibold py-2.5 rounded-xl transition-colors"
              >
                {commentMutation.isPending ? "Yuborilmoqda..." : "Izoh yuborish"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ParentDailyReports() {
  const { data, isLoading } = useQuery<{ results?: DailyReport[] } | DailyReport[]>({
    queryKey: ["parent-daily-reports"],
    queryFn: () => api.get("/daily-reports/?page_size=20").then((r) => r.data),
    staleTime: 60_000,
  });

  const reports: DailyReport[] = Array.isArray(data) ? data : data?.results ?? [];
  const unread = reports.filter((r) => r.status === "SENT").length;

  if (isLoading) {
    return <div className="h-24 bg-white rounded-2xl border animate-pulse" />;
  }

  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <h2 className="text-base font-semibold text-gray-900">Kunlik hisobotlar</h2>
        {unread > 0 && (
          <span className="text-[10px] bg-blue-600 text-white font-bold px-2 py-0.5 rounded-full">
            {unread} yangi
          </span>
        )}
      </div>

      {reports.length === 0 ? (
        <div className="bg-white rounded-2xl border p-8 text-center text-gray-400">
          <p className="text-2xl mb-2">📋</p>
          <p className="text-sm">Hali kunlik hisobot yuborilmagan</p>
        </div>
      ) : (
        <div className="space-y-2">
          {reports.map((r) => <ReportCard key={r.id} report={r} />)}
        </div>
      )}
    </div>
  );
}
