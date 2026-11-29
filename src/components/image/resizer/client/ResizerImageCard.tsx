"use client";

import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/utils/image/shared/formatBytes";
import { downloadBlob } from "@/utils/image/shared/imageDownload";
import { cn } from "@/lib/utils";
import type { ResizerQueueItem } from "../resizerTypes";

interface ResizerImageCardProps {
  item: ResizerQueueItem;
  isBatchRunning: boolean;
  onResizeOne: (id: string) => void;
  onRemoveOne: (id: string) => void;
}

export default function ResizerImageCard({
  item,
  isBatchRunning,
  onResizeOne,
  onRemoveOne,
}: ResizerImageCardProps) {
  const thumbSrc = item.result?.url ?? item.previewUrl;
  const origBytes = item.file.size;
  const outBytes = item.result?.blob.size ?? null;
  const savedPct =
    outBytes !== null && origBytes > 0
      ? Math.round(((origBytes - outBytes) / origBytes) * 100)
      : null;

  return (
    <div
      className={cn(
        "flex flex-col justify-between overflow-hidden rounded-2xl border bg-white/85 shadow-xs transition dark:bg-white/[0.04]",
        item.status === "error"
          ? "border-red-500/35"
          : item.status === "done"
            ? "border-[#07CA6B]/35"
            : "border-black/8 dark:border-white/12",
      )}
    >
      <div>
        {/* Preview box */}
        <div className="relative flex h-40 items-center justify-center overflow-hidden border-b border-black/6 bg-[repeating-conic-gradient(#e4e4e7_0%_25%,transparent_0%_50%)] bg-[length:16px_16px] p-2 dark:border-white/10 dark:bg-[repeating-conic-gradient(#27272a_0%_25%,#18181b_0%_50%)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={thumbSrc}
            alt={item.file.name}
            loading="lazy"
            className="max-h-full max-w-full rounded object-contain"
          />

          <div className="absolute right-2 top-2">
            {item.status === "processing" && (
              <Badge variant="default" className="gap-1 font-mono text-[10px]">
                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                Resizing
              </Badge>
            )}
            {item.status === "done" && (
              <Badge variant="success" className="gap-1 font-mono text-[10px]">
                <CheckCircle2 className="size-3" aria-hidden="true" />
                Done
              </Badge>
            )}
            {item.status === "error" && (
              <Badge variant="warning" className="gap-1 font-mono text-[10px]">
                <AlertCircle className="size-3" aria-hidden="true" />
                Error
              </Badge>
            )}
            {item.status === "pending" && (
              <Badge variant="secondary" className="font-mono text-[10px]">
                Pending
              </Badge>
            )}
          </div>
        </div>

        {/* Metadata */}
        <div className="space-y-1.5 p-3.5">
          <p
            className="truncate text-xs font-semibold text-[#141414] dark:text-white"
            title={item.file.name}
          >
            {item.file.name}
          </p>

          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[#141414]/65 dark:text-white/65">
            <span>
              {item.sourceWidth && item.sourceHeight
                ? `${item.sourceWidth}×${item.sourceHeight}`
                : "Decoding..."}
            </span>
            {item.result && (
              <>
                <span aria-hidden="true">→</span>
                <span className="font-semibold text-[#1856FF] dark:text-[#9cb9ff]">
                  {item.result.outputWidth}×{item.result.outputHeight}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
            <span className="text-[#141414]/60 dark:text-white/60">
              {formatBytes(origBytes)}
              {outBytes !== null ? ` → ${formatBytes(outBytes)}` : ""}
            </span>
            {savedPct !== null && (
              <span
                className={
                  savedPct >= 0
                    ? "font-semibold text-[#07CA6B]"
                    : "font-semibold text-amber-500"
                }
              >
                {savedPct >= 0 ? `-${savedPct}%` : `+${Math.abs(savedPct)}%`}
              </span>
            )}
          </div>

          {item.error && (
            <p className="text-[11px] text-red-600 dark:text-red-400">
              {item.error}
            </p>
          )}
        </div>
      </div>

      {/* Card actions */}
      <div className="flex items-center gap-1.5 border-t border-black/6 p-2.5 dark:border-white/10">
        {item.result ? (
          <Button
            type="button"
            size="sm"
            className="h-8 flex-1 text-xs"
            onClick={() => downloadBlob(item.result!.blob, item.result!.filename)}
          >
            <Download className="size-3.5" aria-hidden="true" />
            Download
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBatchRunning || item.status === "processing"}
            className="h-8 flex-1 text-xs"
            onClick={() => onResizeOne(item.id)}
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Resize
          </Button>
        )}

        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isBatchRunning || item.status === "processing"}
          aria-label={`Remove ${item.file.name} from queue`}
          className="h-8 px-2"
          onClick={() => onRemoveOne(item.id)}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
