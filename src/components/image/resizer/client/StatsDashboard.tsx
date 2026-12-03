"use client";

import { Archive, FileImage, HardDrive, Layers } from "lucide-react";
import { StatCard } from "@/components/image/batch-compressor/StatCard";
import { formatBytes } from "@/utils/image/shared/formatBytes";
import {
  RESIZER_MAX_TOTAL_IMAGES,
  type ResizerQueueItem,
} from "../../../../types/resizer.types";

interface StatsDashboardProps {
  items: readonly ResizerQueueItem[];
}

export default function StatsDashboard({ items }: StatsDashboardProps) {
  const totalCount = items.length;
  const doneItems = items.filter((item) => item.status === "done" && item.result);
  const errorCount = items.filter((item) => item.status === "error").length;
  const pendingCount = totalCount - doneItems.length - errorCount;

  const originalTotal = items.reduce((acc, item) => acc + item.file.size, 0);
  const doneOriginalTotal = doneItems.reduce(
    (acc, item) => acc + item.file.size,
    0,
  );
  const resizedTotal = doneItems.reduce(
    (acc, item) => acc + (item.result?.blob.size ?? 0),
    0,
  );

  const deltaBytes = doneOriginalTotal - resizedTotal;
  const deltaPercent =
    doneOriginalTotal > 0
      ? Math.round((deltaBytes / doneOriginalTotal) * 100)
      : 0;

  const queueHintParts = [`${doneItems.length} resized`];
  if (pendingCount > 0) queueHintParts.push(`${pendingCount} pending`);
  if (errorCount > 0) queueHintParts.push(`${errorCount} error`);

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        icon={Layers}
        label="Queue items"
        value={String(totalCount)}
        hint={`${queueHintParts.join(" · ")} (cap ${RESIZER_MAX_TOTAL_IMAGES})`}
      />
      <StatCard
        icon={FileImage}
        label="Source total"
        value={formatBytes(originalTotal)}
        hint={
          totalCount === 1 && items[0]?.sourceWidth && items[0]?.sourceHeight
            ? `${items[0].sourceWidth}×${items[0].sourceHeight} px original`
            : "Selected input bytes"
        }
      />
      <StatCard
        icon={HardDrive}
        label="Output total"
        value={doneItems.length > 0 ? formatBytes(resizedTotal) : "—"}
        hint={
          doneItems.length > 0
            ? `Across ${doneItems.length} encoded result${doneItems.length === 1 ? "" : "s"}`
            : "Run resize to compute"
        }
      />
      <StatCard
        icon={Archive}
        label="Size delta"
        value={
          doneItems.length > 0
            ? `${deltaPercent >= 0 ? `-${deltaPercent}` : `+${Math.abs(deltaPercent)}`}%`
            : "—"
        }
        hint={
          doneItems.length > 0
            ? deltaBytes >= 0
              ? `Saved ${formatBytes(deltaBytes)}`
              : `+${formatBytes(Math.abs(deltaBytes))} (upscaled / lossless)`
            : "Calculated after resize"
        }
        accent={doneItems.length > 0 && deltaPercent >= 0 ? "success" : undefined}
      />
    </div>
  );
}
