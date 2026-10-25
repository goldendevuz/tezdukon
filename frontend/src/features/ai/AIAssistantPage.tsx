/**
 * §21 AI biznes yordamchi — Claude uslubidagi chat.
 * Har AI javobida manba/davr/hisoblash izohi (§21.6 explainability).
 * Tasdiq talab qiladigan amallar (§21.5) preview + Tasdiqlash/Rad tugmalari bilan.
 */

import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";

interface PendingAction {
  id: number;
  action_type: string;
  level: number;
  level_display: string;
  description: string;
  preview: any;
  status: string;
  status_display: string;
  result_note: string;
}

interface AIMessage {
  id: number;
  role: "USER" | "ASSISTANT";
  content: string;
  tool_used: string;
  sources: string[];
  period: string;
  method_note: string;
  is_estimate: boolean;
  engine: string;
  pending_action: PendingAction | null;
  data: any;
}

export default function AIAssistantPage() {
  const qc = useQueryClient();
  const [convId, setConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: status } = useQuery({
    queryKey: ["ai-status"],
    queryFn: () => api.get("/ai/status/").then((r) => r.data),
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = useMutation({
    mutationFn: (message: string) =>
      api.post("/ai/conversations/send/", { message, conversation: convId ?? undefined }),
    onSuccess: (r) => {
      setConvId(r.data.conversation);
      setMessages((prev) => [...prev, r.data.reply]);
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  function submit(text: string) {
    if (!text.trim() || send.isPending) return;
    const userMsg: AIMessage = {
      id: Date.now(), role: "USER", content: text, tool_used: "", sources: [],
      period: "", method_note: "", is_estimate: false, engine: "", pending_action: null, data: null,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    send.mutate(text);
  }

  const resolveAction = useMutation({
    mutationFn: ({ id, verb }: { id: number; verb: "approve" | "reject" }) =>
      api.post(`/ai/actions/${id}/${verb}/`),
    onSuccess: (r, vars) => {
      toast.success(vars.verb === "approve" ? "Tasdiqlandi va bajarildi" : "Rad etildi");
      // Xabardagi pending_action holatini yangilaymiz
      setMessages((prev) =>
        prev.map((m) =>
          m.pending_action?.id === vars.id ? { ...m, pending_action: r.data } : m,
        ),
      );
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] max-w-5xl mx-auto w-full p-4">
      <div className="mb-3">
        <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
          AI yordamchi
          {status && (
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${status.mode === "live" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
              {status.mode === "live" ? "jonli" : "demo rejim"}
            </span>
          )}
        </h1>
        <p className="text-gray-500 text-xs">Ma'lumotlaringiz doirasida savol bering</p>
      </div>

      {/* Xabarlar */}
      <div className="flex-1 overflow-y-auto space-y-4 pb-4">
        {messages.length === 0 && (
          <div className="text-center pt-8">
            <p className="text-4xl mb-3">🤖</p>
            <p className="text-gray-500 text-sm mb-4">Namuna so'rovlar:</p>
            <div className="flex flex-col gap-2 max-w-md mx-auto">
              {(status?.examples ?? []).map((ex: string) => (
                <button
                  key={ex}
                  onClick={() => submit(ex)}
                  className="text-left text-sm bg-white border rounded-xl px-4 py-2.5 hover:bg-gray-50 text-gray-700"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === "USER" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-2xl px-4 py-3 ${m.role === "USER" ? "bg-blue-600 text-white" : "bg-white border"}`}>
              <p className="text-sm whitespace-pre-wrap">{m.content}</p>

              {/* §21.6 Explainability */}
              {m.role === "ASSISTANT" && (m.sources.length > 0 || m.period) && (
                <div className="mt-2 pt-2 border-t border-gray-100 text-[11px] text-gray-400 space-y-0.5">
                  {m.sources.length > 0 && <p>📊 Manba: {m.sources.join(", ")}</p>}
                  {m.period && <p>🗓 Davr: {m.period}</p>}
                  {m.method_note && <p>ℹ️ {m.method_note}</p>}
                  {m.is_estimate && <p className="text-amber-500">⚠️ Bu — taxmin, aniq kafolat emas.</p>}
                </div>
              )}

              {/* §21.5 Tasdiqlanadigan amal */}
              {m.pending_action && (
                <PendingActionCard
                  action={m.pending_action}
                  onResolve={(verb) => resolveAction.mutate({ id: m.pending_action!.id, verb })}
                  busy={resolveAction.isPending}
                />
              )}
            </div>
          </div>
        ))}

        {send.isPending && (
          <div className="flex justify-start">
            <div className="bg-white border rounded-2xl px-4 py-3">
              <div className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="w-2 h-2 bg-gray-300 rounded-full animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </div>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Kiritish */}
      <form
        onSubmit={(e) => { e.preventDefault(); submit(input); }}
        className="flex gap-2 pt-2 border-t"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Savolingizni yozing..."
          className="ds-input flex-1"
        />
        <button type="submit" disabled={!input.trim() || send.isPending} className="btn-primary disabled:opacity-40">
          Yuborish
        </button>
      </form>
    </div>
  );
}

function PendingActionCard({
  action, onResolve, busy,
}: { action: PendingAction; onResolve: (verb: "approve" | "reject") => void; busy: boolean }) {
  const resolved = action.status !== "PENDING";

  return (
    <div className={`mt-3 rounded-xl p-3 border ${action.level >= 3 ? "bg-red-50 border-red-200" : "bg-amber-50 border-amber-200"}`}>
      <p className="text-xs font-semibold text-gray-800">
        {action.level >= 3 ? "🔴" : "🟡"} {action.description}
      </p>
      <p className="text-[11px] text-gray-500 mb-2">Tasdiqlash darajasi: {action.level_display}</p>

      {action.preview?.message && (
        <div className="bg-white rounded-lg p-2 text-xs text-gray-700 mb-2 border">
          "{action.preview.message}"
          {action.preview.count != null && (
            <p className="text-[11px] text-gray-400 mt-1">{action.preview.count} ta qabul qiluvchi</p>
          )}
        </div>
      )}

      {resolved ? (
        <p className={`text-xs font-medium ${action.status === "APPROVED" ? "text-green-600" : "text-gray-500"}`}>
          {action.status === "APPROVED" ? `✓ ${action.result_note || "Bajarildi"}` : "✕ Rad etildi"}
        </p>
      ) : (
        <div className="flex gap-2">
          <button onClick={() => onResolve("approve")} disabled={busy} className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded-lg font-medium disabled:opacity-40">
            Tasdiqlash
          </button>
          <button onClick={() => onResolve("reject")} disabled={busy} className="text-xs bg-gray-100 text-gray-600 px-3 py-1.5 rounded-lg">
            Rad etish
          </button>
        </div>
      )}
    </div>
  );
}
