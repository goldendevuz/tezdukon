/**
 * Reusable dashboard card komponenti.
 * Trend ko'rsatib, oldingi davr bilan taqqoslaydi.
 */

import clsx from "clsx";
import { TrendingDown, TrendingUp } from "lucide-react";

interface DashboardCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: React.ReactNode;
  trend?: number;           // foiz o'zgarish, masalan: +15 yoki -5
  color?: "blue" | "green" | "red" | "yellow" | "purple";
  loading?: boolean;
}

const colorMap = {
  blue: "bg-blue-50 text-blue-700 border-blue-200",
  green: "bg-green-50 text-green-700 border-green-200",
  red: "bg-red-50 text-red-700 border-red-200",
  yellow: "bg-yellow-50 text-yellow-700 border-yellow-200",
  purple: "bg-purple-50 text-purple-700 border-purple-200",
};

export function DashboardCard({
  title,
  value,
  subtitle,
  icon,
  trend,
  color = "blue",
  loading = false,
}: DashboardCardProps) {
  if (loading) {
    return (
      <div className="bg-white rounded-xl border p-5 animate-pulse">
        <div className="h-4 bg-gray-200 rounded w-1/2 mb-3" />
        <div className="h-8 bg-gray-200 rounded w-3/4 mb-2" />
        <div className="h-3 bg-gray-200 rounded w-1/3" />
      </div>
    );
  }

  return (
    <div className={clsx("bg-white rounded-xl border p-5 transition-shadow hover:shadow-md", colorMap[color])}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-sm font-medium opacity-80">{title}</p>
          <p className="text-2xl font-bold mt-1">{value}</p>
          {subtitle && <p className="text-xs opacity-60 mt-1">{subtitle}</p>}
        </div>
        {icon && (
          <div className="text-2xl opacity-70">{icon}</div>
        )}
      </div>

      {trend !== undefined && (
        <div className="flex items-center mt-3 gap-1">
          {trend >= 0 ? (
            <TrendingUp className="w-4 h-4 text-green-500" />
          ) : (
            <TrendingDown className="w-4 h-4 text-red-500" />
          )}
          <span className={clsx("text-xs font-medium", trend >= 0 ? "text-green-600" : "text-red-600")}>
            {trend >= 0 ? "+" : ""}
            {trend}% oldingi davrga nisbatan
          </span>
        </div>
      )}
    </div>
  );
}
