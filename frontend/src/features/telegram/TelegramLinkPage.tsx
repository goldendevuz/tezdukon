/**
 * Telegram ulash sahifasi.
 */

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle, Copy, ExternalLink } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "@/api/axios";

export default function TelegramLinkPage() {
  const [code, setCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const { data: status } = useQuery({
    queryKey: ["telegram-status"],
    queryFn: () => api.get("/telegram/status/").then((r) => r.data),
  });

  const generateMutation = useMutation({
    mutationFn: () => api.post("/telegram/link-code/").then((r) => r.data),
    onSuccess: (data) => {
      setCode(data.code);
      setExpiresAt(data.expires_at);
    },
    onError: () => toast.error("Kod yaratishda xato"),
  });

  const unlinkMutation = useMutation({
    mutationFn: () => api.post("/telegram/unlink/"),
    onSuccess: () => {
      toast.success("Telegram uzildi");
      setCode(null);
    },
  });

  const copyCode = () => {
    if (!code) return;
    navigator.clipboard.writeText(`/link ${code}`);
    setCopied(true);
    toast.success("Nusxalandi!");
    setTimeout(() => setCopied(false), 2000);
  };

  const isLinked = status?.linked;

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-md mx-auto">
        <h1 className="text-xl font-bold text-gray-900 mb-5">Telegram Ulash</h1>

        {isLinked ? (
          <div className="bg-white rounded-2xl border p-6">
            <div className="flex items-center gap-3 mb-4">
              <CheckCircle className="w-8 h-8 text-green-500" />
              <div>
                <p className="font-semibold text-gray-900">Telegram ulangan</p>
                {status?.username && (
                  <p className="text-gray-500 text-sm">@{status.username}</p>
                )}
              </div>
            </div>
            <p className="text-gray-500 text-sm mb-5">
              Bildirishnomalar Telegram orqali kelyapti.
            </p>
            <button
              onClick={() => unlinkMutation.mutate()}
              disabled={unlinkMutation.isPending}
              className="w-full bg-red-50 text-red-600 font-medium py-2.5 rounded-lg border border-red-200"
            >
              Telegram'ni uzish
            </button>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border p-6">
            <p className="text-gray-600 text-sm mb-5">
              Telegram botimizni ulash uchun:
              <br />1. Quyidagi tugmani bosing
              <br />2. Keyin botga yozing: <code className="bg-gray-100 px-1 rounded">/link KOD</code>
            </p>

            {!code ? (
              <button
                onClick={() => generateMutation.mutate()}
                disabled={generateMutation.isPending}
                className="w-full bg-blue-600 text-white font-semibold py-3 rounded-xl"
              >
                {generateMutation.isPending ? "..." : "Kod Yaratish"}
              </button>
            ) : (
              <div className="space-y-4">
                {/* Kod */}
                <div className="bg-gray-50 rounded-xl p-4 text-center">
                  <p className="text-xs text-gray-500 mb-1">Sizning kodingiz:</p>
                  <p className="text-3xl font-bold tracking-widest text-gray-900">{code}</p>
                  {expiresAt && (
                    <p className="text-xs text-gray-400 mt-1">
                      30 daqiqa amal qiladi
                    </p>
                  )}
                </div>

                {/* Nusxalash */}
                <button
                  onClick={copyCode}
                  className="w-full flex items-center justify-center gap-2 bg-gray-100 text-gray-700 font-medium py-2.5 rounded-xl"
                >
                  {copied ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? "Nusxalandi!" : `/link ${code} — Nusxalash`}
                </button>

                {/* Bot'ga o'tish */}
                <a
                  href={`https://t.me/${status?.bot_username || "bogcha_bot"}?start=link_${code}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 bg-blue-50 text-blue-600 font-medium py-2.5 rounded-xl border border-blue-200"
                >
                  <ExternalLink className="w-4 h-4" />
                  Botni ochish
                </a>

                <button
                  onClick={() => generateMutation.mutate()}
                  className="w-full text-gray-400 text-sm py-2"
                >
                  Yangi kod yaratish
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
