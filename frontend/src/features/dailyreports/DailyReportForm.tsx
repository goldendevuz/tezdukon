/**
 * §7.4 Kunlik hisobot formasi.
 * Bloklar: Holat · Ovqat · Uyqu · Faoliyat · Gigiyena · Sog'liq · Tavsiya
 */

import { useState } from "react";
import type { ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import type { DailyReport, MoodKey, PortionKey, SleepQualityKey } from "./types";
import { MOOD, PORTION, SLEEP_QUALITY } from "./types";

interface Props {
  studentId: number;
  studentName: string;
  reportDate: string;
  existing: DailyReport | null;
  onClose: () => void;
  onSaved: () => void;
}

const MEALS: { key: "breakfast" | "lunch" | "snack"; label: string }[] = [
  { key: "breakfast", label: "Nonushta" },
  { key: "lunch", label: "Tushlik" },
  { key: "snack", label: "Kechki ovqat" },
];

function Section({ title, icon, children }: { title: string; icon: string; children: ReactNode }) {
  return (
    <div className="border border-gray-200 rounded-xl p-3.5">
      <p className="text-sm font-semibold text-gray-900 mb-3">{icon} {title}</p>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <label className="block text-xs font-medium text-gray-600 mb-1.5">{children}</label>;
}

/** Tanlov tugmalari qatori */
function Choice<T extends string>({
  value, onChange, options, allowClear = true,
}: {
  value: T | "";
  onChange: (v: T | "") => void;
  options: { key: T; label: string; icon?: string }[];
  allowClear?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const active = value === o.key;
        return (
          <button
            key={o.key}
            type="button"
            onClick={() => onChange(active && allowClear ? "" : o.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              active ? "bg-blue-600 text-white border-blue-600" : "bg-white border-gray-200 text-gray-600 hover:border-blue-300"
            }`}
          >
            {o.icon ? `${o.icon} ` : ""}{o.label}
          </button>
        );
      })}
    </div>
  );
}

export default function DailyReportForm({ studentId, studentName, reportDate, existing, onClose, onSaved }: Props) {
  const [f, setF] = useState({
    mood: (existing?.mood ?? "") as MoodKey | "",
    activity_level: existing?.activity_level ?? null,
    general_comment: existing?.general_comment ?? "",

    breakfast: (existing?.breakfast ?? "") as PortionKey | "",
    lunch: (existing?.lunch ?? "") as PortionKey | "",
    snack: (existing?.snack ?? "") as PortionKey | "",
    water_glasses: existing?.water_glasses ?? null,
    meal_note: existing?.meal_note ?? "",

    sleep_start: existing?.sleep_start ?? "",
    sleep_end: existing?.sleep_end ?? "",
    sleep_quality: (existing?.sleep_quality ?? "") as SleepQualityKey | "",

    activities: existing?.activities ?? "",
    learned_topic: existing?.learned_topic ?? "",
    achievement: existing?.achievement ?? "",

    toilet_count: existing?.toilet_count ?? null,
    clothes_changed: existing?.clothes_changed ?? false,
    hygiene_note: existing?.hygiene_note ?? "",

    temperature: existing?.temperature ?? "",
    medication_given: existing?.medication_given ?? "",
    symptoms: existing?.symptoms ?? "",

    recommendation: existing?.recommendation ?? "",
  });

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        student: studentId,
        report_date: reportDate,
        ...f,
        // bo'sh vaqt/son maydonlarini null qilamiz
        sleep_start: f.sleep_start || null,
        sleep_end: f.sleep_end || null,
        temperature: f.temperature === "" ? null : f.temperature,
      };
      return existing
        ? api.patch(`/daily-reports/${existing.id}/`, payload)
        : api.post("/daily-reports/", payload);
    },
    onSuccess: () => {
      toast.success("Kunlik hisobot saqlandi");
      onSaved();
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const sendMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        student: studentId,
        report_date: reportDate,
        ...f,
        sleep_start: f.sleep_start || null,
        sleep_end: f.sleep_end || null,
        temperature: f.temperature === "" ? null : f.temperature,
      };
      const res = existing
        ? await api.patch(`/daily-reports/${existing.id}/`, payload)
        : await api.post("/daily-reports/", payload);
      return api.post(`/daily-reports/${res.data.id}/send/`);
    },
    onSuccess: () => {
      toast.success("Saqlandi va ota-onaga yuborildi");
      onSaved();
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const busy = saveMutation.isPending || sendMutation.isPending;
  const alreadySent = existing && existing.status !== "DRAFT" && existing.status !== "IN_PROGRESS";

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-xl max-h-[92vh] overflow-y-auto animate-slide-up">
        <div className="px-5 py-4 border-b sticky top-0 bg-white z-10 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-gray-900">{studentName}</h2>
            <p className="text-xs text-gray-500">{reportDate} · kunlik hisobot</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">✕</button>
        </div>

        {alreadySent && (
          <p className="mx-5 mt-4 text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-3 py-2">
            Hisobot allaqachon yuborilgan — tahrirlash uchun adminga murojaat qiling.
          </p>
        )}

        <div className="p-5 space-y-3">
          {/* Holat */}
          <Section title="Holat" icon="🙂">
            <div>
              <Label>Kayfiyat</Label>
              <Choice
                value={f.mood}
                onChange={(v) => set("mood", v)}
                options={(Object.keys(MOOD) as MoodKey[]).map((k) => ({ key: k, label: MOOD[k].label, icon: MOOD[k].icon }))}
              />
            </div>
            <div>
              <Label>Umumiy faollik (1–5)</Label>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => set("activity_level", f.activity_level === n ? null : n)}
                    className={`w-9 h-9 rounded-lg text-sm font-semibold border transition-colors ${
                      f.activity_level === n ? "bg-blue-600 text-white border-blue-600" : "bg-white border-gray-200 text-gray-600"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label>Izoh</Label>
              <textarea rows={2} className="ds-input resize-none" value={f.general_comment}
                onChange={(e) => set("general_comment", e.target.value)} />
            </div>
          </Section>

          {/* Ovqat */}
          <Section title="Ovqat" icon="🍽">
            {MEALS.map((m) => (
              <div key={m.key}>
                <Label>{m.label}</Label>
                <Choice
                  value={f[m.key]}
                  onChange={(v) => set(m.key, v)}
                  options={(Object.keys(PORTION) as PortionKey[]).map((k) => ({ key: k, label: PORTION[k].label, icon: PORTION[k].icon }))}
                />
              </div>
            ))}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Suv (stakan)</Label>
                <input type="number" min="0" max="20" className="ds-input"
                  value={f.water_glasses ?? ""} onChange={(e) => set("water_glasses", e.target.value === "" ? null : Number(e.target.value))} />
              </div>
              <div>
                <Label>Ovqat izohi</Label>
                <input className="ds-input" value={f.meal_note} onChange={(e) => set("meal_note", e.target.value)} />
              </div>
            </div>
          </Section>

          {/* Uyqu */}
          <Section title="Uyqu" icon="😴">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Boshlanish</Label>
                <input type="time" className="ds-input" value={f.sleep_start ?? ""} onChange={(e) => set("sleep_start", e.target.value)} />
              </div>
              <div>
                <Label>Tugash</Label>
                <input type="time" className="ds-input" value={f.sleep_end ?? ""} onChange={(e) => set("sleep_end", e.target.value)} />
              </div>
            </div>
            <div>
              <Label>Uyqu sifati</Label>
              <Choice
                value={f.sleep_quality}
                onChange={(v) => set("sleep_quality", v)}
                options={(Object.keys(SLEEP_QUALITY) as SleepQualityKey[]).map((k) => ({ key: k, label: SLEEP_QUALITY[k].label }))}
              />
            </div>
          </Section>

          {/* Faoliyat */}
          <Section title="Faoliyat" icon="🎨">
            <div>
              <Label>O'yin va mashg'ulotlar</Label>
              <textarea rows={2} className="ds-input resize-none" value={f.activities} onChange={(e) => set("activities", e.target.value)} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>O'rganilgan mavzu</Label>
                <input className="ds-input" value={f.learned_topic} onChange={(e) => set("learned_topic", e.target.value)} />
              </div>
              <div>
                <Label>Yutuq</Label>
                <input className="ds-input" value={f.achievement} onChange={(e) => set("achievement", e.target.value)} />
              </div>
            </div>
          </Section>

          {/* Gigiyena */}
          <Section title="Gigiyena" icon="🧼">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Hojatxona (marta)</Label>
                <input type="number" min="0" max="20" className="ds-input"
                  value={f.toilet_count ?? ""} onChange={(e) => set("toilet_count", e.target.value === "" ? null : Number(e.target.value))} />
              </div>
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={f.clothes_changed} onChange={(e) => set("clothes_changed", e.target.checked)}
                    className="w-4 h-4 rounded border-gray-300 text-blue-600" />
                  <span className="text-sm text-gray-700">Kiyim almashtirildi</span>
                </label>
              </div>
            </div>
            <div>
              <Label>Izoh</Label>
              <input className="ds-input" value={f.hygiene_note} onChange={(e) => set("hygiene_note", e.target.value)} />
            </div>
          </Section>

          {/* Sog'liq */}
          <Section title="Sog'liq" icon="🩺">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Harorat (°C)</Label>
                <input type="number" step="0.1" min="30" max="45" className="ds-input"
                  value={f.temperature ?? ""} onChange={(e) => set("temperature", e.target.value)} />
              </div>
              <div>
                <Label>Berilgan dori</Label>
                <input className="ds-input" value={f.medication_given} onChange={(e) => set("medication_given", e.target.value)} />
              </div>
            </div>
            <div>
              <Label>Alomatlar</Label>
              <input className="ds-input" value={f.symptoms} onChange={(e) => set("symptoms", e.target.value)} />
            </div>
          </Section>

          {/* Tavsiya */}
          <Section title="Ota-onaga tavsiya" icon="💡">
            <textarea rows={2} className="ds-input resize-none" value={f.recommendation}
              onChange={(e) => set("recommendation", e.target.value)} />
          </Section>
        </div>

        <div className="px-5 py-4 border-t flex items-center justify-between gap-3 sticky bottom-0 bg-white">
          <button onClick={onClose} className="btn-secondary">Yopish</button>
          <div className="flex gap-2">
            <button onClick={() => saveMutation.mutate()} disabled={busy || !!alreadySent} className="btn-secondary">
              {saveMutation.isPending ? "Saqlanmoqda..." : "Saqlash"}
            </button>
            <button onClick={() => sendMutation.mutate()} disabled={busy || !!alreadySent} className="btn-primary">
              {sendMutation.isPending ? "Yuborilmoqda..." : "Saqlash va yuborish"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
