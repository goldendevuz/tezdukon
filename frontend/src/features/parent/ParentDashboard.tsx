/**
 * Parent Dashboard — ota-ona uchun.
 * Katta cardlar, qizil/yashil statuslar, tushunarli interface.
 */

import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { AlertTriangle, Link as LinkIcon } from "lucide-react";
import { api } from "@/api/axios";
import ParentDailyReports from "./ParentDailyReports";
import ParentMenuCard from "./ParentMenuCard";
import ParentInvoices from "./ParentInvoices";

function formatMoney(amount: number) {
  return new Intl.NumberFormat("uz-UZ").format(amount) + " so'm";
}

interface ChildData {
  id: number;
  full_name: string;
  status: string;
  group: { name: string | null; teacher: string | null; monthly_fee: number };
  branch: string | null;
  debt: number;
  total_paid: number;
  overpayment: number;
  today_attendance: { status: string; status_display: string } | null;
}

export default function ParentDashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ["parent-dashboard"],
    queryFn: () => api.get("/parent/dashboard/").then((r) => r.data),
    staleTime: 3 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 p-4 space-y-4">
        {[1, 2].map((i) => (
          <div key={i} className="bg-white rounded-2xl border p-5 h-48 animate-pulse" />
        ))}
      </div>
    );
  }

  const children: ChildData[] = data?.children || [];
  const totalDebt: number = data?.total_debt || 0;
  const hasTelegram: boolean = data?.has_telegram || false;

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      {/* Header */}
      <div className="mb-5">
        <h1 className="text-xl font-bold text-gray-900">Mening Farzandlarim</h1>
        <p className="text-gray-500 text-sm">
          {new Date().toLocaleDateString("uz-UZ", { weekday: "long", day: "numeric", month: "long" })}
        </p>
      </div>

      {/* Umumiy qarz ogohlantiruvi */}
      {totalDebt > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-5 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0" />
          <div>
            <p className="text-red-800 font-semibold text-sm">Umumiy qarz:</p>
            <p className="text-red-700 font-bold">{formatMoney(totalDebt)}</p>
          </div>
        </div>
      )}

      {/* Telegram ulash prompt */}
      {!hasTelegram && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-5 flex items-center gap-3">
          <LinkIcon className="w-5 h-5 text-blue-500 flex-shrink-0" />
          <div className="flex-1">
            <p className="text-blue-800 text-sm font-medium">Telegram'ni ulang</p>
            <p className="text-blue-600 text-xs">Bildirishnomalar Telegram orqali keladi</p>
          </div>
          <Link
            to="/parent/telegram"
            className="bg-blue-600 text-white text-xs px-3 py-1.5 rounded-lg flex-shrink-0"
          >
            Ulash
          </Link>
        </div>
      )}

      {/* Farzandlar */}
      <div className="space-y-4">
        {children.map((child: ChildData) => (
          <div key={child.id} className="bg-white rounded-2xl border overflow-hidden shadow-sm">
            {/* Card header */}
            <div className="p-5 border-b">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="font-bold text-gray-900 text-lg">{child.full_name}</h2>
                  <p className="text-gray-500 text-sm mt-0.5">
                    {child.group.name || "Guruh yo'q"} • {child.branch || "—"}
                  </p>
                  {child.group.teacher && (
                    <p className="text-gray-400 text-xs mt-0.5">
                      Tarbiyachi: {child.group.teacher}
                    </p>
                  )}
                </div>

                {/* Bugungi davomat */}
                {child.today_attendance ? (
                  <div className={`px-3 py-1.5 rounded-full text-xs font-medium ${
                    child.today_attendance.status === "PRESENT"
                      ? "bg-green-100 text-green-700"
                      : child.today_attendance.status === "LATE"
                      ? "bg-yellow-100 text-yellow-700"
                      : "bg-red-100 text-red-700"
                  }`}>
                    {child.today_attendance.status_display}
                  </div>
                ) : (
                  <div className="px-3 py-1.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500">
                    Bugun dars yo'q
                  </div>
                )}
              </div>
            </div>

            {/* To'lov holati */}
            <div className="p-5 grid grid-cols-3 gap-3">
              <div className="text-center">
                <p className="text-xs text-gray-500">Oylik to'lov</p>
                <p className="font-bold text-gray-900 text-sm mt-0.5">
                  {formatMoney(child.group.monthly_fee)}
                </p>
              </div>
              <div className="text-center">
                <p className="text-xs text-gray-500">To'langan</p>
                <p className="font-bold text-green-600 text-sm mt-0.5">
                  {formatMoney(child.total_paid)}
                </p>
              </div>
              <div className="text-center">
                <p className="text-xs text-gray-500">
                  {child.debt > 0 ? "Qarz" : child.overpayment > 0 ? "Ortiqcha" : "Holat"}
                </p>
                <p className={`font-bold text-sm mt-0.5 ${
                  child.debt > 0 ? "text-red-600" :
                  child.overpayment > 0 ? "text-blue-600" :
                  "text-green-600"
                }`}>
                  {child.debt > 0
                    ? formatMoney(child.debt)
                    : child.overpayment > 0
                    ? formatMoney(child.overpayment)
                    : "To'langan ✓"}
                </p>
              </div>
            </div>

            {/* Actions */}
            <div className="px-5 pb-5 flex gap-2">
              <Link
                to={`/parent/children/${child.id}/payment-status`}
                className="flex-1 bg-gray-100 text-gray-700 text-sm font-medium py-2 rounded-lg text-center"
              >
                To'lovlar
              </Link>
              <Link
                to={`/parent/children/${child.id}/attendance`}
                className="flex-1 bg-gray-100 text-gray-700 text-sm font-medium py-2 rounded-lg text-center"
              >
                Davomat
              </Link>
            </div>
          </div>
        ))}
      </div>

      {/* §14.2 — Hisob-fakturalar */}
      <div className="mt-6">
        <ParentInvoices />
      </div>

      {/* §18.1 — Bugungi menyu */}
      <div className="mt-6">
        <ParentMenuCard />
      </div>

      {/* §8.2 — Kunlik hisobotlar */}
      <div className="mt-6">
        <ParentDailyReports />
      </div>
    </div>
  );
}
