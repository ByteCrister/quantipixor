import type React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  accent,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  hint: string;
  accent?: "success";
}) {
  return (
    <Card
      className={cn(
        "border-black/6 dark:border-white/10",
        accent === "success" && "border-[#07CA6B]/25 ring-1 ring-[#07CA6B]/10",
      )}
    >
      <CardContent className="flex gap-4 p-5">
        <div
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#1856FF]/10 text-[#1856FF]",
            accent === "success" && "bg-[#07CA6B]/12 text-[#07CA6B]",
          )}
        >
          <Icon className="size-6" aria-hidden />
        </div>
        <div className="min-w-0">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#3A344E]/70 dark:text-white/45">
            {label}
          </p>
          <p className="mt-1 truncate text-xl font-bold text-[#141414] dark:text-white">
            {value}
          </p>
          <p className="mt-0.5 text-xs text-[#141414]/55 dark:text-white/45">
            {hint}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
