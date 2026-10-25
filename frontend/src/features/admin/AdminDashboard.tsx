/**
 * Admin Dashboard — operatsion boshqaruv.
 */

import { useQuery } from "@tanstack/react-query";
import { AlertCircle, TrendingUp, Users, DollarSign } from "lucide-react";
import { DashboardCard } from "@/components/ui/DashboardCard";
import { PhoneLink } from "@/components/ui";
import { api } from "@/api/axios";

export default function AdminDashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: () => api.get("/admin/dashboard/").then((r) => r.data),
    staleTime: 3 * 60 * 1000,
  });

  const { data: debtors } = useQuery({
    queryKey: ["debtors"],
    queryFn: () => api.get("/admin/finance/debts/").then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });

  const formatMoney = (n: number) => new Intl.NumberFormat("uz-UZ").format(n) + " so'm";

  const financial = data?.financial;
  const overview = data?.overview;
  const attendance = data?.attendance;
  const debt = data?.debt;

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
        <p className="text-gray-500 text-sm">{new Date().toLocaleDateString("uz-UZ", {
          weekday: "long", year: "numeric", month: "long", day: "numeric"
        })}</p>
      </div>

      {/* Moliyaviy ko'rsatkichlar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <DashboardCard
          title="Bugungi Tushum"
          value={formatMoney(financial?.today_income || 0)}
          icon={<DollarSign />}
          color="green"
          loading={isLoading}
        />
        <DashboardCard
          title="Oylik Foyda"
          value={formatMoney(financial?.monthly_net_profit || 0)}
          icon={<TrendingUp />}
          color={financial?.monthly_net_profit >= 0 ? "green" : "red"}
          loading={isLoading}
        />
        <DashboardCard
          title="Aktiv Bolalar"
          value={overview?.students?.active || 0}
          icon={<Users />}
          color="blue"
          loading={isLoading}
        />
        <DashboardCard
          title="Umumiy Qarz"
          value={formatMoney(debt?.total_debt || 0)}
          subtitle={`${debt?.debtor_count || 0} ta qarzdor`}
          icon={<AlertCircle />}
          color="red"
          loading={isLoading}
        />
      </div>

      {/* Davomat */}
      <div className="bg-white rounded-xl border p-4 mb-5">
        <h2 className="font-semibold text-gray-900 mb-3">Bugungi Davomat</h2>
        <div className="flex items-center gap-4">
          <div className="flex-1 bg-gray-100 rounded-full h-3 overflow-hidden">
            <div
              className="bg-green-500 h-full rounded-full transition-all"
              style={{ width: `${attendance?.today_rate || 0}%` }}
            />
          </div>
          <span className="text-lg font-bold text-gray-900 w-16 text-right">
            {attendance?.today_rate || 0}%
          </span>
        </div>
        <p className="text-sm text-gray-500 mt-2">
          {attendance?.today_present || 0} keldi / {attendance?.today_total || 0} jami
        </p>
      </div>

      {/* Eng katta qarzdorlar */}
      {debtors && debtors.length > 0 && (
        <div className="bg-white rounded-xl border p-4">
          <h2 className="font-semibold text-gray-900 mb-3">Eng Ko'p Qarzdorlar</h2>
          <div className="space-y-3">
            {debtors.slice(0, 5).map((d: {
              student_id: number;
              student_name: string;
              parent_phone: string | null;
              group_name: string | null;
              debt: number;
            }) => (
              <div key={d.student_id} className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-900">{d.student_name}</p>
                  <p className="text-xs text-gray-500 flex items-center gap-1.5">{d.group_name} • {d.parent_phone ? <PhoneLink phone={d.parent_phone} /> : "—"}</p>
                </div>
                <span className="text-sm font-bold text-red-600">
                  {formatMoney(d.debt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
