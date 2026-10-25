/**
 * §14.2 Bolaning hisob-fakturalari.
 * Oqim: Qoralama → Yaratildi → Yuborildi → Qisman to'landi → To'landi.
 * §14.7 — o'chirish yo'q, faqat bekor qilish (sabab bilan).
 */

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import { useAuthStore } from "@/store/authStore";
import type { Invoice } from "./types";
import { INVOICE_STATUS, money } from "./types";

export const FINANCE_ROLES = ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "ACCOUNTANT"];

function unwrap<T>(d: any): T[] {
  return Array.isArray(d) ? d : d?.results ?? [];
}

function nowYM() {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

export default function ChildInvoicesTab({ childId }: { childId: number }) {
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const canManage = !!user && FINANCE_ROLES.includes(user.role);

  const { data, isLoading } = useQuery({
    queryKey: ["child-invoices", childId],
    queryFn: () => api.get(`/billing/invoices/?student=${childId}&page_size=50`).then((r) => r.data),
  });
  const invoices = unwrap<Invoice>(data);
  const invalidate = () => qc.invalidateQueries({ queryKey: ["child-invoices", childId] });

  const generate = useMutation({
    mutationFn: () => {
      const { year, month } = nowYM();
      return api.post("/billing/invoices/generate/", { student: childId, year, month });
    },
    onSuccess: () => { toast.success("Hisob-faktura yaratildi"); invalidate(); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  if (isLoading) return <div className="h-40 bg-white rounded-2xl border animate-pulse" />;

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex justify-end">
          <button onClick={() => generate.mutate()} disabled={generate.isPending} className="btn-primary">
            {generate.isPending ? "Yaratilmoqda..." : "Shu oyga hisob-faktura"}
          </button>
        </div>
      )}

      {invoices.length === 0 ? (
        <div className="bg-white rounded-2xl border p-10 text-center">
          <p className="text-3xl mb-2">🧾</p>
          <p className="text-gray-500">Hisob-faktura yo'q</p>
        </div>
      ) : (
        <>
          {invoices.map((inv) => (
            <InvoiceCard key={inv.id} invoice={inv} canManage={canManage} onChange={invalidate} />
          ))}
          {/* Google Sheets uslubidagi pastdagi Jami */}
          <div className="sticky bottom-2 flex items-center justify-between bg-white border-2 border-gray-200 rounded-xl px-4 py-2.5 font-semibold text-gray-800 shadow-sm">
            <span className="text-sm">Jami · {invoices.length} faktura</span>
            <span className="tabular-nums">
              {money(invoices.reduce((s, i) => s + Number(i.total), 0))}
              {invoices.reduce((s, i) => s + Number(i.balance), 0) > 0 && (
                <span className="text-red-600 font-normal text-xs ml-2">qoldiq {money(invoices.reduce((s, i) => s + Number(i.balance), 0))}</span>
              )}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function InvoiceCard({
  invoice, canManage, onChange,
}: { invoice: Invoice; canManage: boolean; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const st = INVOICE_STATUS[invoice.status] ?? { label: invoice.status_display, cls: "bg-gray-100 text-gray-600" };

  const call = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: object }) =>
      api.post(`/billing/invoices/${invoice.id}/${path}/`, body ?? {}),
    onSuccess: () => { toast.success("Bajarildi"); onChange(); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  return (
    <div className="bg-white rounded-2xl border overflow-hidden">
      <button onClick={() => setOpen(!open)} className="w-full flex items-center gap-3 p-4 text-left hover:bg-gray-50">
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-gray-900 text-sm">
            {invoice.number}
            <span className="text-gray-400 font-normal">
              {" "}· {String(invoice.period_month).padStart(2, "0")}.{invoice.period_year}
            </span>
          </p>
          <p className="text-xs text-gray-400">
            Jami {money(invoice.total)} · To'langan {money(invoice.paid_amount)}
            {Number(invoice.balance) > 0 && (
              <span className="text-red-500"> · Qoldiq {money(invoice.balance)}</span>
            )}
          </p>
        </div>
        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0 ${st.cls}`}>{st.label}</span>
        <span className="text-gray-300 shrink-0">{open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</span>
      </button>

      {open && (
        <div className="px-4 pb-4 border-t border-gray-100 pt-3">
          <table className="w-full text-sm mb-3">
            <tbody>
              {invoice.lines.map((l) => (
                <tr key={l.id} className="border-b border-gray-50 last:border-0">
                  <td className="py-1.5 text-gray-500 text-xs w-40">{l.kind_display}</td>
                  <td className="py-1.5 text-gray-900">{l.description}</td>
                  <td className={`py-1.5 text-right font-medium ${
                    l.kind === "DISCOUNT" || Number(l.amount) < 0 ? "text-green-600" :
                    l.kind === "PENALTY" ? "text-red-600" : "text-gray-900"
                  }`}>
                    {l.kind === "DISCOUNT" ? "−" : ""}{money(l.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex justify-between text-sm font-semibold text-gray-900 py-2 border-t border-gray-200">
            <span>Jami to'lanadi</span>
            <span>{money(invoice.total)}</span>
          </div>
          <p className="text-xs text-gray-400">To'lov muddati: {invoice.due_date}</p>
          {invoice.cancel_reason && (
            <p className="text-xs text-red-600 mt-1">Bekor qilindi: {invoice.cancel_reason}</p>
          )}

          {canManage && (
            <div className="flex flex-wrap gap-2 mt-3">
              {invoice.status === "DRAFT" && (
                <button onClick={() => call.mutate({ path: "issue" })} className="btn-secondary text-xs py-1.5">
                  Rasmiylashtirish
                </button>
              )}
              {(invoice.status === "ISSUED" || invoice.status === "OVERDUE") && (
                <button onClick={() => call.mutate({ path: "send" })} className="btn-primary text-xs py-1.5">
                  Ota-onaga yuborish
                </button>
              )}
              {!["PAID", "CANCELED", "REFUNDED"].includes(invoice.status) && (
                <>
                  <button
                    onClick={() => {
                      const days = window.prompt("Necha kun kelmadi?");
                      if (!days) return;
                      const reason = window.prompt("Sababi (ta'til / kasallik):");
                      if (!reason?.trim()) return;
                      call.mutate({ path: "recalculate", body: { absent_days: Number(days), reason } });
                    }}
                    className="btn-secondary text-xs py-1.5"
                  >
                    Qayta hisoblash
                  </button>
                  {invoice.is_overdue && (
                    <button onClick={() => call.mutate({ path: "apply-penalty" })} className="btn-secondary text-xs py-1.5">
                      Jarima qo'llash
                    </button>
                  )}
                  <button
                    onClick={() => {
                      const reason = window.prompt("Bekor qilish sababi:");
                      if (reason?.trim()) call.mutate({ path: "cancel", body: { reason } });
                    }}
                    className="text-xs text-red-500 hover:text-red-700 px-2"
                  >
                    Bekor qilish
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
