import { phoneDisplay, phoneStored } from "@/lib/phone";

/**
 * Telefon uchun masklangan kirish maydoni.
 * Ko'rinish: +998 (90) 123 45-67 (faqat raqam kiritiladi).
 * `onChange` bazaga yoziladigan oddiy shaklni qaytaradi: +998XXXXXXXXX.
 */
export function PhoneInput({
  value,
  onChange,
  className,
  placeholder = "+998 (__) ___ __-__",
  ...rest
}: {
  value: string;
  onChange: (stored: string) => void;
  className?: string;
  placeholder?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <input
      {...rest}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      value={phoneDisplay(value)}
      placeholder={placeholder}
      onChange={(e) => onChange(phoneStored(e.target.value))}
      className={className ?? "ds-input"}
    />
  );
}
