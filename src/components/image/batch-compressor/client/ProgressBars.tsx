"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

export function ProgressBar({
  value,
  tone,
  label = "Compression progress",
}: {
  value: number;
  tone: "primary";
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      className="h-2.5 w-full overflow-hidden rounded-full bg-[#3A344E]/10 dark:bg-white/10"
    >
      <motion.div
        className={cn(
          "h-full rounded-full",
          tone === "primary" && "bg-[#1856FF]",
        )}
        initial={{ width: 0 }}
        animate={{ width: `${clamped}%` }}
        transition={{ type: "spring", stiffness: 300, damping: 30 }}
      />
    </div>
  );
}

export function IndeterminateBar({
  label = "Preparing download",
}: {
  label?: string;
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#3A344E]/10 dark:bg-white/10"
    >
      <motion.div
        className="absolute left-0 top-0 h-full w-2/5 rounded-full bg-[#E89558]"
        animate={{ x: ["-100%", "280%"] }}
        transition={{ duration: 1.15, repeat: Infinity, ease: "linear" }}
      />
    </div>
  );
}
