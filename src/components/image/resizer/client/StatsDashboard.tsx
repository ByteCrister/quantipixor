"use client";

import { ArrowDownRight, FileImage, HardDrive, Layers } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { formatBytes } from "@/utils/image/shared/formatBytes";
import type { ResizerQueueItem } from "../resizerTypes";

interface StatsDashboardProps {
  items: readonly ResizerQueueItem[];
}

export default function StatsDashboard({ items }: StatsDashboardProps) {
  const totalCount = items.length;
  const doneItems = items.filter((item) => item.status === "done" && item.result);
  const originalTotal = items.reduce((acc, item) => acc + item.file.size, 0);
  const doneOriginalTotal = doneItems.reduce((acc, item) => acc + item.file.size, 0);
  const resizedTotal = doneItems.reduce(
    (acc, item) => acc + (item.result?.blob.size ?? 0),
    0,
  );

  const deltaPercent =
    doneOriginalTotal > 0
      ? Math.round(((doneOriginalTotal - resizedTotal) / doneOriginalTotal) * 100)
      : 0;

  const cards = [
    {
      icon: Layers,
      label: "Queue items",
      value: `${totalCount}`,
      sub: `${doneItems.length} resized`,
      accent: "text-[#1856FF]",
    },
    {
      icon: FileImage,
      label: "Original size",
      value: formatBytes(originalTotal),
      sub: totalCount > 0 ? "Selected input total" : "Waiting for images",
      accent: "text-[#3A344E] dark:text-[#b6afd2]",
    },
    {
      icon: HardDrive,
      label: "Output size",
      value: doneItems.length > 0 ? formatBytes(resizedTotal) : "—",
      sub: doneItems.length > 0 ? "Encoded result bytes" : "Not processed yet",
      accent: "text-[#07CA6B]",
    },
    {
      icon: ArrowDownRight,
      label: "Size delta",
      value:
        doneItems.length > 0
          ? `${deltaPercent >= 0 ? `-${deltaPercent}` : `+${Math.abs(deltaPercent)}`}%`
          : "—",
      sub:
        doneItems.length > 0
          ? deltaPercent >= 0
            ? "Smaller than input"
            : "Higher quality / upscale"
          : "Calculated after resize",
      accent: deltaPercent >= 0 ? "text-[#07CA6B]" : "text-amber-500",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((stat) => {
        const Icon = stat.icon;
        return (
          <Card
            key={stat.label}
            className="border-black/8 bg-white/80 shadow-xs backdrop-blur-sm dark:border-white/12 dark:bg-white/[0.04]"
          >
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#141414]/60 dark:text-white/60">
                  {stat.label}
                </span>
                <Icon className={`size-4 ${stat.accent}`} aria-hidden="true" />
              </div>
              <p className="mt-1.5 text-xl font-bold tracking-tight text-[#141414] dark:text-white">
                {stat.value}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-[#141414]/55 dark:text-white/55">
                {stat.sub}
              </p>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
