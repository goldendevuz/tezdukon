export const INVOICE_STATUS: Record<string, { label: string; cls: string }> = {
  DRAFT: { label: "Qoralama", cls: "bg-gray-100 text-gray-600" },
  ISSUED: { label: "Yaratildi", cls: "bg-blue-100 text-blue-700" },
  SENT: { label: "Yuborildi", cls: "bg-indigo-100 text-indigo-700" },
  PARTIALLY_PAID: { label: "Qisman to'landi", cls: "bg-amber-100 text-amber-700" },
  PAID: { label: "To'landi", cls: "bg-green-100 text-green-700" },
  OVERDUE: { label: "Muddati o'tdi", cls: "bg-red-100 text-red-700" },
  CANCELED: { label: "Bekor qilindi", cls: "bg-gray-100 text-gray-500" },
  REFUNDED: { label: "Qaytarildi", cls: "bg-purple-100 text-purple-700" },
};

export const LINE_KIND: Record<string, string> = {
  TARIFF: "Tarif",
  SERVICE: "Qo'shimcha xizmat",
  DISCOUNT: "Chegirma",
  PENALTY: "Kechikish jarimasi",
  RECALCULATION: "Qayta hisoblash",
};

export const PERIODS: Record<string, string> = {
  DAILY: "Kunlik",
  WEEKLY: "Haftalik",
  MONTHLY: "Oylik",
};

export interface Tariff {
  id: number;
  name: string;
  branch: number | null;
  branch_name: string | null;
  period: string;
  period_display: string;
  price: string;
  late_fee_percent: string;
  effective_from: string;
  effective_to: string | null;
  is_active: boolean;
}

export interface ExtraService {
  id: number;
  name: string;
  branch: number | null;
  branch_name: string | null;
  price: string;
  period: string;
  period_display: string;
  is_active: boolean;
}

export interface InvoiceLine {
  id: number;
  kind: string;
  kind_display: string;
  description: string;
  quantity: string;
  unit_price: string;
  amount: string;
}

export interface Invoice {
  id: number;
  number: string;
  student: number;
  student_name: string;
  branch_name: string;
  period_year: number;
  period_month: number;
  issue_date: string;
  due_date: string;
  status: string;
  status_display: string;
  subtotal: string;
  discount_total: string;
  penalty_total: string;
  total: string;
  paid_amount: string;
  balance: string;
  overpayment: string;
  is_overdue: boolean;
  cancel_reason: string;
  lines: InvoiceLine[];
}

export function money(v: string | number): string {
  return new Intl.NumberFormat("uz-UZ").format(Number(v)) + " so'm";
}
