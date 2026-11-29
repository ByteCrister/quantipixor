import type React from "react";
import { cn } from "@/lib/utils";

export const inputClass = cn(
  "w-full rounded-xl border border-black/[0.08] bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] px-3 py-2 text-sm text-[#141414] outline-none transition",
  "focus:border-[#1856FF]/50 focus:ring-2 focus:ring-[#1856FF]/25",
  "dark:border-white/10 dark:bg-white/[0.04] dark:text-white",
);

export function Field({
  label,
  hint,
  htmlFor,
  hintId,
  children,
}: {
  label: string;
  hint: string;
  htmlFor?: string;
  hintId?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="block text-sm font-semibold text-[#141414] dark:text-white"
      >
        {label}
      </label>
      <p
        id={hintId}
        className="mb-2 text-xs text-[#141414]/55 dark:text-white/45"
      >
        {hint}
      </p>
      {children}
    </div>
  );
}
