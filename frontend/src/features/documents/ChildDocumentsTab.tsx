/**
 * §19 Bola hujjatlari — yuklash, ro'yxat, signed URL orqali yuklab olish.
 * Maxfiy (tibbiy) hujjatlar faqat vakolatli xodim/ota-onaga ochiladi (backend).
 */

import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import { useAuthStore } from "@/store/authStore";

const DOC_TYPES = [
  { value: "BIRTH_CERTIFICATE", label: "Tug'ilganlik guvohnomasi" },
  { value: "CONTRACT", label: "Shartnoma" },
  { value: "MEDICAL_CERTIFICATE", label: "Tibbiy ma'lumotnoma" },
  { value: "VACCINATION_CARD", label: "Emlash kartasi" },
  { value: "PARENT_DOCUMENT", label: "Ota-ona hujjati" },
  { value: "PAYMENT_RECEIPT", label: "To'lov kvitansiyasi" },
  { value: "ORDER", label: "Ariza / rozilik" },
  { value: "OTHER", label: "Boshqa" },
];

const SCAN_CLS: Record<string, string> = {
  CLEAN: "bg-green-100 text-green-700",
  PENDING: "bg-gray-100 text-gray-500",
  INFECTED: "bg-red-100 text-red-700",
  SKIPPED: "bg-gray-100 text-gray-400",
};

interface Doc {
  id: number;
  original_name: string;
  document_type: string;
  document_type_display: string;
  size_kb: number;
  scan_status: string;
  scan_status_display: string;
  is_sensitive: boolean;
  is_expired: boolean;
  expiry_date: string | null;
  version: number;
  download_count: number;
  uploaded_by_name: string | null;
  created_at: string;
}

const STAFF_UPLOAD = ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "ADMIN", "ACCOUNTANT", "HR_MANAGER", "NURSE", "RECEPTIONIST"];

function unwrap<T>(d: any): T[] {
  return Array.isArray(d) ? d : d?.results ?? [];
}

export default function ChildDocumentsTab({ childId }: { childId: number }) {
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const canUpload = !!user && STAFF_UPLOAD.includes(user.role);
  const fileRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState("CONTRACT");
  const [expiry, setExpiry] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["child-documents", childId],
    queryFn: () => api.get(`/documents/?owner_type=student&owner_id=${childId}`).then((r) => r.data),
  });
  const docs = unwrap<Doc>(data);

  const upload = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("document_type", docType);
      fd.append("owner_type", "student");
      fd.append("owner_id", String(childId));
      if (expiry) fd.append("expiry_date", expiry);
      return api.post("/documents/upload/", fd, { headers: { "Content-Type": "multipart/form-data" } });
    },
    onSuccess: () => {
      toast.success("Hujjat yuklandi");
      setExpiry("");
      if (fileRef.current) fileRef.current.value = "";
      qc.invalidateQueries({ queryKey: ["child-documents", childId] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const download = useMutation({
    mutationFn: async (docId: number) => {
      const { data } = await api.get(`/documents/${docId}/download-url/`);
      // download_url `/api/...` bilan boshlanadi; axios base ham `/api` — prefiksni olib tashlaymiz
      const path = data.download_url.replace(/^\/api/, "");
      const resp = await api.get(path, { responseType: "blob" });
      const url = window.URL.createObjectURL(resp.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = data.filename;
      a.click();
      window.URL.revokeObjectURL(url);
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  return (
    <div className="space-y-4">
      {canUpload && (
        <div className="bg-white rounded-2xl border p-4">
          <p className="font-semibold text-gray-900 mb-3 text-sm">Hujjat yuklash</p>
          <div className="flex flex-wrap gap-2 items-center">
            <select value={docType} onChange={(e) => setDocType(e.target.value)} className="ds-input">
              {DOC_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <input
              type="date"
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
              placeholder="Amal muddati"
              className="ds-input max-w-[160px]"
            />
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.docx,.xlsx,.csv,.jpg,.jpeg,.png,.heic"
              onChange={(e) => e.target.files?.[0] && upload.mutate(e.target.files[0])}
              className="text-sm"
            />
          </div>
          <p className="text-xs text-gray-400 mt-2">
            PDF, DOCX, XLSX, CSV, JPG, PNG, HEIC · maks 20 MB
          </p>
        </div>
      )}

      {isLoading ? (
        <div className="h-32 bg-white rounded-2xl border animate-pulse" />
      ) : docs.length === 0 ? (
        <div className="bg-white rounded-2xl border p-10 text-center text-gray-400">
          <p className="text-2xl mb-2">📄</p>
          <p>Hujjat yo'q</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border divide-y divide-gray-50">
          {docs.map((doc) => (
            <div key={doc.id} className="flex items-center gap-3 p-4">
              <div className="text-xl shrink-0">{doc.is_sensitive ? "🔒" : "📄"}</div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">{doc.original_name}</p>
                <p className="text-xs text-gray-400">
                  {doc.document_type_display} · {doc.size_kb} KB · v{doc.version}
                  {doc.expiry_date && (
                    <span className={doc.is_expired ? "text-red-500" : ""}> · {doc.expiry_date} gacha</span>
                  )}
                </p>
              </div>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0 ${SCAN_CLS[doc.scan_status]}`}>
                {doc.scan_status_display}
              </span>
              <button
                onClick={() => download.mutate(doc.id)}
                disabled={download.isPending || doc.scan_status === "INFECTED"}
                className="text-xs text-blue-600 hover:underline shrink-0 disabled:opacity-40"
              >
                Yuklab olish
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
