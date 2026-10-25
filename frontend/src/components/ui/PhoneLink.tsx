import { Phone } from "lucide-react";
import { cn } from "@/lib/cmd";
import { phoneDial, phoneDisplay } from "@/lib/phone";
import { CopyText } from "./CopyText";

/**
 * Telefon raqami — nusxalash (CopyText) + qo'ng'iroq qilish (tel:) tugmalari bilan.
 * Barcha ro'yxat/kartalarda bir xil ko'rinish uchun.
 */
export function PhoneLink({
  phone,
  className,
  dash = "—",
  size = "sm",
}: {
  phone?: string | null;
  className?: string;
  dash?: string;
  size?: "sm" | "md";
}) {
  if (!phone) return <span className="text-gray-400">{dash}</span>;
  const icon = size === "md" ? "w-4 h-4" : "w-3.5 h-3.5";
  const dial = phoneDial(phone);
  const shown = phoneDisplay(phone) || phone;
  return (
    <span className={cn("inline-flex items-center gap-1.5 min-w-0", className)}>
      <CopyText value={dial} className="text-gray-600">{shown}</CopyText>
      <a
        href={`tel:${dial}`}
        onClick={(e) => e.stopPropagation()}
        title="Qo'ng'iroq qilish"
        className={cn("text-gray-300 hover:text-primary-600 shrink-0 transition-colors", icon)}
      >
        <Phone className={icon} />
      </a>
    </span>
  );
}
