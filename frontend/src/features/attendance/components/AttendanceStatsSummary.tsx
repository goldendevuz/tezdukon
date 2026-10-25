import { useMemo } from "react";
import { MonthlyResponse, STATUS_CONFIG, AttendanceStatus } from "../statusConfig";

interface Props {
  data: MonthlyResponse;
}

export default function AttendanceStatsSummary({ data }: Props) {
  const stats = useMemo(() => {
    const counts: Record<string, number> = {
      PRESENT: 0, ABSENT: 0, EXCUSED: 0, UNEXCUSED: 0, LATE: 0, total_marked: 0,
    };
    const perStudentAbsent: { name: string; absent: number }[] = [];

    data.students.forEach((st) => {
      let absent = 0;
      Object.values(st.attendance).forEach((cell) => {
        if (cell.status === "NOT_MARKED") return;
        counts[cell.status] = (counts[cell.status] ?? 0) + 1;
        counts.total_marked++;
        if (cell.status === "ABSENT" || cell.status === "UNEXCUSED") absent++;
      });
      if (absent > 0) perStudentAbsent.push({ name: st.full_name, absent });
    });

    const present = counts.PRESENT + counts.LATE;
    const rate = counts.total_marked > 0 ? Math.round((present / counts.total_marked) * 100) : 0;
    const topAbsent = perStudentAbsent.sort((a, b) => b.absent - a.absent).slice(0, 3);

    return { counts, rate, topAbsent, totalLessons: data.lesson_days.length };
  }, [data]);

  const cards: { label: string; value: string | number; status?: AttendanceStatus; accent?: string }[] = [
    { label: "Darslar", value: stats.totalLessons, accent: "text-gray-900" },
    { label: "Keldi", value: stats.counts.PRESENT, status: "PRESENT" },
    { label: "Kelmadi", value: stats.counts.ABSENT, status: "ABSENT" },
    { label: "Uzrli", value: stats.counts.EXCUSED, status: "EXCUSED" },
    { label: "Uzrsiz", value: stats.counts.UNEXCUSED, status: "UNEXCUSED" },
    { label: "Kechikdi", value: stats.counts.LATE, status: "LATE" },
    { label: "Davomat %", value: `${stats.rate}%`, accent: stats.rate >= 75 ? "text-emerald-600" : "text-rose-600" },
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 md:grid-cols-7 gap-2">
        {cards.map((c) => (
          <div key={c.label} className="bg-white border border-gray-200 rounded-xl px-3 py-2.5 text-center">
            <p className={`text-xl font-bold ${c.status ? STATUS_CONFIG[c.status].soft.split(" ")[1] : c.accent}`}>
              {c.value}
            </p>
            <p className="text-[11px] text-gray-500 mt-0.5">{c.label}</p>
          </div>
        ))}
      </div>

      {stats.topAbsent.length > 0 && (
        <div className="bg-rose-50 border border-rose-100 rounded-xl px-4 py-2.5">
          <p className="text-xs font-semibold text-rose-700 mb-1">Eng ko'p kelmaganlar</p>
          <div className="flex flex-wrap gap-2">
            {stats.topAbsent.map((s) => (
              <span key={s.name} className="text-xs bg-white border border-rose-200 text-rose-600 px-2 py-0.5 rounded-full">
                {s.name} · {s.absent} marta
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
