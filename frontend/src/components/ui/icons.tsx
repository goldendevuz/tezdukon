import { Eraser } from "lucide-react";

/** Butun ilovada "Tozalash" amali uchun yagona ikon.
 *  Ikonni bir joyda o'zgartirish uchun shu yerda saqlanadi. */
export function ClearIcon({ className }: { className?: string }) {
  return <Eraser className={className} />;
}
