/**
 * §25 Integratsiyalar — SMS/Email provayder holati, sinov yuborish, yetkazish jurnali.
 * Sandbox rejimida xabarlar tashqariga chiqmaydi, faqat jurnalga yoziladi.
 */

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";

interface Delivery {
  id: number;
  channel: string;
  channel_display: string;
  provider: string;
  recipient: string;
  subject: string;
  status: string;
  status_display: string;
  is_sandbox: boolean;
  error: string;
  created_at: string;
}

const STATUS_CLS: Record<string, string> = {
  QUEUED: "bg-gray-100 text-gray-600",
  SENT: "bg-blue-100 text-blue-700",
  DELIVERED: "bg-green-100 text-green-700",
  FAILED: "bg-red-100 text-red-700",
};

function unwrap<T>(d: any): T[] {
  return Array.isArray(d) ? d : d?.results ?? [];
}

export default function IntegrationsPage() {
  const qc = useQueryClient();
  const [channel, setChannel] = useState("SMS");
  const [recipient, setRecipient] = useState("");
  const [text, setText] = useState("Bu — sinov xabari.");

  const { data: status } = useQuery({
    queryKey: ["integration-status"],
    queryFn: () => api.get("/integrations/status/").then((r) => r.data),
  });

  const { data, isLoading } = useQuery({
    queryKey: ["deliveries"],
    queryFn: () => api.get("/integrations/deliveries/?page_size=30").then((r) => r.data),
  });
  const logs = unwrap<Delivery>(data);

  const sendTest = useMutation({
    mutationFn: () => api.post("/integrations/deliveries/test/", { channel, recipient, text }),
    onSuccess: () => {
      toast.success("Sinov xabar yuborildi (sandbox)");
      setRecipient("");
      qc.invalidateQueries({ queryKey: ["deliveries"] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  return (
    <div className="p-4 md:p-6">
      <div className="mb-5">
        <h1 className="text-xl md:text-2xl font-bold text-gray-900">Integratsiyalar</h1>
        <p className="text-gray-500 text-sm">SMS va Email yetkazish (sandbox rejimi)</p>
      </div>

      {/* Provayder holati */}
      {status && (
        <div className="grid grid-cols-2 gap-3 mb-5">
          {[["SMS", status.sms], ["Email", status.email]].map(([label, p]: any) => (
            <div key={label} className="bg-white rounded-2xl border p-4">
              <p className="text-xs text-gray-500">{label}</p>
              <p className="font-semibold text-gray-900">{p.provider}</p>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${p.mode === "live" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                {p.mode === "live" ? "jonli" : "sandbox"}
              </span>
            </div>
          ))}
        </div>
      )}
      {status?.note && <p className="text-xs text-gray-400 mb-5">{status.note}</p>}

      {/* Sinov yuborish */}
      <div className="bg-white rounded-2xl border p-4 mb-5">
        <p className="font-semibold text-gray-900 text-sm mb-3">Sinov xabar</p>
        <div className="flex flex-wrap gap-2 items-center">
          <select value={channel} onChange={(e) => setChannel(e.target.value)} className="ds-input w-28">
            <option value="SMS">SMS</option>
            <option value="EMAIL">Email</option>
          </select>
          <input
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder={channel === "SMS" ? "+998..." : "email@..."}
            className="ds-input flex-1 min-w-[180px]"
          />
          <button onClick={() => sendTest.mutate()} disabled={!recipient || sendTest.isPending} className="btn-primary disabled:opacity-40">
            Yuborish
          </button>
        </div>
        <input value={text} onChange={(e) => setText(e.target.value)} className="ds-input w-full mt-2" />
      </div>

      {/* Jurnal */}
      <div className="bg-white rounded-2xl border overflow-hidden">
        <p className="px-4 py-3 border-b font-semibold text-gray-900 text-sm">Yetkazish jurnali</p>
        {isLoading ? (
          <div className="h-24 animate-pulse" />
        ) : logs.length === 0 ? (
          <p className="p-6 text-center text-gray-400 text-sm">Jurnal bo'sh</p>
        ) : (
          <div className="divide-y divide-gray-50">
            {logs.map((l) => (
              <div key={l.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="text-gray-900">
                    <span className="text-gray-400 text-xs">{l.channel}</span> {l.recipient}
                  </p>
                  {l.error && <p className="text-xs text-red-500">{l.error}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {l.is_sandbox && <span className="text-[10px] text-gray-400">sandbox</span>}
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${STATUS_CLS[l.status] ?? "bg-gray-100"}`}>
                    {l.status_display}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
