/**
 * §14.2 — ota-ona hisob-fakturalarni ko'radi.
 * Backend qoralamani bermaydi; faqat yuborilgan va keyingi holatdagilar.
 */

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import type { Invoice } from "@/features/billing/types";
import { INVOICE_STATUS, money } from "@/features/billing/types";

const PROVIDERS = [
  { code: "PAYME", label: "Payme" },
  { code: "CLICK", label: "Click" },
  { code: "UZUM", label: "Uzum" },
] as const;

export default function ParentInvoices() {
  const { data, isLoading } = useQuery({
    queryKey: ["parent-invoices"],
    queryFn: () => api.get("/billing/invoices/?page_size=12").then((r) => r.data),
    staleTime: 60_000,
  });

  const invoices: Invoice[] = Array.isArray(data) ? data : data?.results ?? [];
  const unpaid = invoices.filter((i) => Number(i.balance) > 0);

  if (isLoading) return <div className="h-24 bg-white rounded-2xl border animate-pulse" />;
  if (invoices.length === 0) return null;

  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <h2 className="text-base font-semibold text-gray-900">Hisob-fakturalar</h2>
        {unpaid.length > 0 && (
          <span className="text-[10px] bg-red-500 text-white font-bold px-2 py-0.5 rounded-full">
            {unpaid.length} to'lanmagan
          </span>
        )}
      </div>

      <div className="space-y-2">
        {invoices.map((inv) => (
          <ParentInvoiceCard key={inv.id} invoice={inv} />
        ))}
      </div>
    </div>
  );
}

function ParentInvoiceCard({ invoice }: { invoice: Invoice }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [payUrl, setPayUrl] = useState<string | null>(null);
  const [txnId, setTxnId] = useState<number | null>(null);
  const st = INVOICE_STATUS[invoice.status] ?? { label: invoice.status_display, cls: "bg-gray-100 text-gray-600" };
  const canPay = Number(invoice.balance) > 0;

  const createLink = useMutation({
    mutationFn: (provider: string) =>
      api.post("/gateway/transactions/create_link/", { invoice: invoice.id, provider }),
    onSuccess: (r) => {
      setPayUrl(r.data.pay_url);
      setTxnId(r.data.id);
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  // Sandbox: haqiqiy provayder sahifasi o'rniga to'lovni shu yerda "amalga oshiramiz"
  const simulate = useMutation({
    mutationFn: () => api.post(`/gateway/transactions/${txnId}/simulate/`, { event: "paid" }),
    onSuccess: () => {
      toast.success("To'lov qabul qilindi");
      setPayUrl(null);
      setTxnId(null);
      qc.invalidateQueries({ queryKey: ["parent-invoices"] });
      qc.invalidateQueries({ queryKey: ["parent-dashboard"] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  return (
    <div className="bg-white rounded-2xl border overflow-hidden">
      <button onClick={() => setOpen(!open)} className="w-full flex items-center gap-3 p-4 text-left">
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-gray-900 text-sm">
            {invoice.student_name}
            <span className="text-gray-400 font-normal">
              {" "}· {String(invoice.period_month).padStart(2, "0")}.{invoice.period_year}
            </span>
          </p>
          <p className="text-xs text-gray-400">
            {money(invoice.total)}
            {Number(invoice.balance) > 0 ? (
              <span className="text-red-500"> · Qoldiq {money(invoice.balance)}</span>
            ) : (
              <span className="text-green-600"> · To'liq to'langan</span>
            )}
          </p>
          {invoice.is_overdue && (
            <p className="text-xs text-red-600 mt-0.5">Muddat o'tgan: {invoice.due_date}</p>
          )}
        </div>
        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0 ${st.cls}`}>{st.label}</span>
        <span className="text-gray-300 shrink-0">{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div className="px-4 pb-4 border-t border-gray-100 pt-3">
          {invoice.lines.map((l) => (
            <div key={l.id} className="flex justify-between gap-3 text-sm py-1">
              <span className="text-gray-600">{l.description}</span>
              <span className={`font-medium shrink-0 ${
                l.kind === "DISCOUNT" || Number(l.amount) < 0 ? "text-green-600" :
                l.kind === "PENALTY" ? "text-red-600" : "text-gray-900"
              }`}>
                {l.kind === "DISCOUNT" ? "−" : ""}{money(l.amount)}
              </span>
            </div>
          ))}
          <div className="flex justify-between text-sm font-semibold text-gray-900 pt-2 mt-2 border-t border-gray-100">
            <span>Jami</span>
            <span>{money(invoice.total)}</span>
          </div>
          <p className="text-xs text-gray-400 mt-1">To'lov muddati: {invoice.due_date}</p>

          {/* §14.3 Onlayn to'lov */}
          {canPay && (
            <div className="mt-3 pt-3 border-t border-gray-100">
              {!payUrl ? (
                <>
                  <p className="text-xs text-gray-500 mb-2">Onlayn to'lash:</p>
                  <div className="flex gap-2">
                    {PROVIDERS.map((p) => (
                      <button
                        key={p.code}
                        onClick={() => createLink.mutate(p.code)}
                        disabled={createLink.isPending}
                        className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold py-2 rounded-lg disabled:opacity-40"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="bg-blue-50 border border-blue-100 rounded-xl p-3">
                  <p className="text-xs text-blue-800 mb-2">
                    To'lov havolasi tayyor. Sinov rejimida to'lovni shu yerda tasdiqlashingiz mumkin.
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => simulate.mutate()}
                      disabled={simulate.isPending}
                      className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold py-2 rounded-lg disabled:opacity-40"
                    >
                      {simulate.isPending ? "..." : "To'lovni tasdiqlash"}
                    </button>
                    <button
                      onClick={() => { setPayUrl(null); setTxnId(null); }}
                      className="px-3 text-xs text-gray-500 hover:text-gray-700"
                    >
                      Bekor
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
