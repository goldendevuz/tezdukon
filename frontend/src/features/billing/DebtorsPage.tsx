/**
 * §14.4 Qarzdorlik — aging guruhlari bo'yicha.
 * Har bola qatorini ochib alohida hisob-fakturalarni ko'rish mumkin.
 * Qarzdorga to'g'ridan-to'g'ri xabar yuborish (Telegram/telefon) tugmasi.
 */

import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp } from "lucide-react";
import { api } from "@/api/axios";
import { useAuthStore } from "@/store/authStore";
import { useBranchStore } from "@/store/branchStore";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { PhoneLink } from "@/components/ui";
import { money } from "./types";

interface AgingBucket {
  bucket: string;
  label: string;
  amount: number;
  invoice_count: number;
}

interface DebtorInvoice {
  id: number;
  number: string;
  period: string;
  due_date: string;
  balance: number;
  days_overdue: number;
  bucket: string;
}

interface Debtor {
  student_id: number;
  student_name: string;
  group: string | null;
  branch: string | null;
  parent_name: string | null;
  parent_phone: string | null;
  total_debt: number;
  invoice_count: number;
  max_days_overdue: number;
  worst_bucket: string;
  worst_bucket_label: string;
  invoices: DebtorInvoice[];
}

interface AgingResponse {
  as_of: string;
  total_debt: number;
  debtor_count: number;
  aging: AgingBucket[];
  debtors: Debtor[];
}

const BUCKET_CLS: Record<string, string> = {
  current: "bg-gray-100 text-gray-600",
  d1_7: "bg-yellow-100 text-yellow-700",
  d8_30: "bg-amber-100 text-amber-700",
  d31_60: "bg-orange-100 text-orange-700",
  d60_plus: "bg-red-100 text-red-700",
};

const OWNER_ROLES = ["OWNER", "SUPER_ADMIN"];

interface Branch { id: number; name: string }

export default function DebtorsPage() {
  const { user } = useAuthStore();
  const { activeBranch } = useBranchStore();
  const isOwner = !!user && OWNER_ROLES.includes(user.role);

  const [branchId, setBranchId] = useState(activeBranch);
  const [filterBucket, setFilterBucket] = useState<string | null>(null);
  // Navbardagi filial almashsa — sinxronlash
  useEffect(() => { setBranchId(activeBranch); }, [activeBranch]);

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ["debtor-branches"],
    queryFn: () => api.get("/branches/?page_size=100").then((r) => r.data.results ?? r.data),
    enabled: isOwner,
  });

  const { data, isLoading } = useQuery<AgingResponse>({
    queryKey: ["debt-aging", branchId],
    queryFn: () =>
      api.get(`/billing/invoices/aging/${branchId ? `?branch=${branchId}` : ""}`).then((r) => r.data),
  });

  const debtors = (data?.debtors ?? []).filter(
    (d) => !filterBucket || d.worst_bucket === filterBucket,
  );

  return (
    <div className="p-4 md:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-gray-900">Qarzdorlik</h1>
          <p className="text-gray-500 text-sm">
            Muddat bo'yicha qarzdorlar {data && `· ${data.as_of} holatiga`}
          </p>
        </div>
        {isOwner && (
          <div className="min-w-[200px]">
            <SearchableSelect
              value={branchId}
              onChange={setBranchId}
              options={branches.map((b) => ({ value: String(b.id), label: b.name }))}
              placeholder="Barcha filiallar"
              allowEmpty
            />
          </div>
        )}
      </div>

      {/* Aging kartalari */}
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
          <button
            onClick={() => setFilterBucket(null)}
            className={`kpi-card text-left ${!filterBucket ? "ring-2 ring-blue-500" : ""}`}
          >
            <p className="text-xs text-gray-500">Jami qarz</p>
            <p className="text-lg font-bold text-gray-900">{money(data.total_debt)}</p>
            <p className="text-xs text-gray-400">{data.debtor_count} qarzdor</p>
          </button>
          {data.aging
            .filter((a) => a.bucket !== "current")
            .map((a) => (
              <button
                key={a.bucket}
                onClick={() => setFilterBucket(filterBucket === a.bucket ? null : a.bucket)}
                className={`kpi-card text-left ${filterBucket === a.bucket ? "ring-2 ring-blue-500" : ""}`}
              >
                <p className="text-xs text-gray-500">{a.label}</p>
                <p className={`text-lg font-bold ${a.amount > 0 ? "text-gray-900" : "text-gray-300"}`}>
                  {money(a.amount)}
                </p>
                <p className="text-xs text-gray-400">{a.invoice_count} faktura</p>
              </button>
            ))}
        </div>
      )}

      {isLoading ? (
        <div className="h-40 bg-white rounded-2xl border animate-pulse" />
      ) : debtors.length === 0 ? (
        <div className="bg-white rounded-2xl border p-10 text-center text-gray-400">
          {filterBucket ? "Bu guruhda qarzdor yo'q" : "Qarzdor yo'q 🎉"}
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {debtors.map((d) => (
              <DebtorRow key={d.student_id} debtor={d} />
            ))}
          </div>
          {/* Google Sheets uslubidagi pastdagi Jami (sticky) */}
          <div className="sticky bottom-2 mt-2 flex items-center justify-between bg-white border-2 border-gray-200 rounded-xl px-4 py-2.5 font-semibold text-gray-800 shadow-sm">
            <span className="text-sm">Jami · {debtors.length} qarzdor{filterBucket ? " (filtrlangan)" : ""}</span>
            <span className="text-red-600 tabular-nums">{money(debtors.reduce((s, d) => s + d.total_debt, 0))}</span>
          </div>
        </>
      )}
    </div>
  );
}

function DebtorRow({ debtor }: { debtor: Debtor }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="bg-white rounded-2xl border overflow-hidden">
      <button onClick={() => setOpen(!open)} className="w-full flex items-center gap-3 p-4 text-left hover:bg-gray-50">
        <div className="flex-1 min-w-0">
          <Link
            to={`/students/${debtor.student_id}`}
            onClick={(e) => e.stopPropagation()}
            className="font-semibold text-gray-900 text-sm hover:text-blue-600"
          >
            {debtor.student_name}
          </Link>
          <p className="text-xs text-gray-400">
            {debtor.group ?? "—"}
            {debtor.parent_name && ` · ${debtor.parent_name}`}
            {debtor.parent_phone && ` · ${debtor.parent_phone}`}
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="font-bold text-red-600 text-sm">{money(debtor.total_debt)}</p>
          <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${BUCKET_CLS[debtor.worst_bucket]}`}>
            {debtor.worst_bucket_label}
          </span>
        </div>
        <span className="text-gray-300 shrink-0">{open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</span>
      </button>

      {open && (
        <div className="px-4 pb-4 border-t border-gray-100 pt-3 space-y-2">
          {debtor.invoices.map((inv) => (
            <div key={inv.id} className="flex items-center justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="text-gray-900">{inv.number} <span className="text-gray-400">· {inv.period}</span></p>
                <p className="text-xs text-gray-400">
                  Muddat {inv.due_date}
                  {inv.days_overdue > 0 && <span className="text-red-500"> · {inv.days_overdue} kun kechikkan</span>}
                </p>
              </div>
              <p className="font-medium text-gray-900 shrink-0">{money(inv.balance)}</p>
            </div>
          ))}
          {debtor.parent_phone && (
            <div className="flex items-center gap-2 mt-1 text-sm pt-1 border-t border-gray-50">
              <span className="text-xs text-gray-500">{debtor.parent_name || "Ota-ona"}:</span>
              <PhoneLink phone={debtor.parent_phone} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
