/**
 * Status badge komponenti — rang kodlash bilan.
 */

import clsx from "clsx";

type BadgeVariant = "success" | "danger" | "warning" | "info" | "gray";

interface StatusBadgeProps {
  label: string;
  variant?: BadgeVariant;
  size?: "sm" | "md";
}

const variantMap: Record<BadgeVariant, string> = {
  success: "bg-green-100 text-green-800",
  danger: "bg-red-100 text-red-800",
  warning: "bg-yellow-100 text-yellow-800",
  info: "bg-blue-100 text-blue-800",
  gray: "bg-gray-100 text-gray-600",
};

export function StatusBadge({ label, variant = "gray", size = "md" }: StatusBadgeProps) {
  return (
    <span
      className={clsx(
        "inline-flex items-center font-medium rounded-full",
        variantMap[variant],
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm"
      )}
    >
      {label}
    </span>
  );
}

// To'lov statuslari uchun helper
export function PaymentStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; variant: BadgeVariant }> = {
    CONFIRMED: { label: "Tasdiqlangan", variant: "success" },
    PENDING: { label: "Kutilmoqda", variant: "warning" },
    CANCELED: { label: "Bekor qilindi", variant: "danger" },
    REFUNDED: { label: "Qaytarildi", variant: "info" },
  };
  const config = map[status] || { label: status, variant: "gray" as BadgeVariant };
  return <StatusBadge {...config} />;
}

// Bola statuslari uchun helper
export function StudentStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; variant: BadgeVariant }> = {
    ACTIVE: { label: "Faol", variant: "success" },
    PAUSED: { label: "To'xtatilgan", variant: "warning" },
    LEFT: { label: "Ketgan", variant: "danger" },
    TRIAL: { label: "Sinov", variant: "info" },
    ARCHIVED: { label: "Arxiv", variant: "gray" },
  };
  const config = map[status] || { label: status, variant: "gray" as BadgeVariant };
  return <StatusBadge {...config} />;
}
