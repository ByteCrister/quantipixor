"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  Film,
  ImageOff,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  computeTargetGeometry,
  predictOutputFormatLabel,
  type ResizeConfig,
} from "@/utils/image/resizer/resizerPipeline";
import { formatBytes } from "@/utils/image/shared/formatBytes";
import { downloadBlob } from "@/utils/image/shared/imageDownload";
import { cn } from "@/lib/utils";
import type { ResizerQueueItem } from "../../../../types/resizer.types";

interface ResizerImageCardProps {
  item: ResizerQueueItem;
  config: ResizeConfig;
  configSignature: string;
  isBusy: boolean;
  onResizeOne: (id: string) => void;
  onRemoveOne: (id: string) => void;
  onPreviewOne: (id: string) => void;
}

function shortFormat(mime: string | null | undefined): string {
  if (!mime) return "IMG";
  const sub = mime.split(";")[0]?.split("/")[1]?.toUpperCase() ?? "IMG";
  if (sub === "SVG+XML") return "SVG";
  if (sub === "X-ICON" || sub === "VND.MICROSOFT.ICON") return "ICO";
  if (sub === "X-MS-BMP") return "BMP";
  return sub;
}

export default function ResizerImageCard({
  item,
  config,
  configSignature,
  isBusy,
  onResizeOne,
  onRemoveOne,
  onPreviewOne,
}: ResizerImageCardProps) {
  const thumbSrc = item.result?.url ?? item.previewUrl;
  const [failedThumbSrc, setFailedThumbSrc] = useState<string | null>(null);
  const thumbFailed = item.decodeFailed || failedThumbSrc === thumbSrc;

  const origBytes = item.file.size;
  const outBytes = item.result?.blob.size ?? null;
  const savedPct =
    outBytes !== null && origBytes > 0
      ? Math.round(((origBytes - outBytes) / origBytes) * 100)
      : null;

  const isOutdated = Boolean(
    item.result && item.result.configSignature !== configSignature,
  );

  const predicted =
    !item.result && item.sourceWidth && item.sourceHeight
      ? computeTargetGeometry(item.sourceWidth, item.sourceHeight, config)
      : null;

  const predictedCodec = predictOutputFormatLabel(
    config.outputFormat,
    item.detectedMime ?? item.file.type,
  );

  const controlsDisabled = isBusy || item.status === "processing";

  return (
    <article
      className={cn(
        "flex flex-col justify-between overflow-hidden rounded-2xl border bg-white/88 shadow-xs transition-[border-color,box-shadow] hover:shadow-[0_12px_32px_-16px_rgba(24,86,255,0.22)] dark:bg-white/[0.04]",
        item.status === "error"
          ? "border-[#EA2143]/40"
          : isOutdated
            ? "border-[#E89558]/45"
            : item.status === "done"
              ? "border-[#07CA6B]/40"
              : "border-black/8 dark:border-white/12",
      )}
    >
      <div>
        {/* Preview box */}
        <div className="group relative flex h-44 items-center justify-center overflow-hidden border-b border-black/6 bg-[repeating-conic-gradient(#e4e4e7_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-2 dark:border-white/10 dark:bg-[repeating-conic-gradient(#27272a_0%_25%,#18181b_0%_50%)]">
          {!thumbFailed ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={thumbSrc}
              alt={item.file.name}
              loading="lazy"
              decoding="async"
              onError={() => setFailedThumbSrc(thumbSrc)}
              className="max-h-full max-w-full rounded object-contain transition-transform duration-200 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-center text-[#141414]/55 dark:text-white/55">
              <ImageOff className="size-8 opacity-75" aria-hidden="true" />
              <span className="text-[11px] font-medium">Preview unavailable</span>
            </div>
          )}

          {/* Top-left format / animation tags */}
          <div className="absolute left-2 top-2 flex flex-wrap gap-1">
            <Badge
              variant="secondary"
              className="bg-white/90 font-mono text-[10px] backdrop-blur-sm dark:bg-black/65"
            >
              {shortFormat(item.result?.mimeType ?? item.detectedMime ?? item.file.type)}
            </Badge>
            {item.isAnimated && (
              <Badge
                variant="warning"
                className="gap-1 bg-white/90 font-mono text-[10px] backdrop-blur-sm dark:bg-black/70"
                title="Animated input uses first frame when resized"
              >
                <Film className="size-2.5" aria-hidden="true" />
                Frame 1
              </Badge>
            )}
          </div>

          {/* Top-right status badge */}
          <div className="absolute right-2 top-2">
            {item.status === "processing" && (
              <Badge variant="default" className="gap-1 font-mono text-[10px]">
                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                Resizing
              </Badge>
            )}
            {item.status === "done" && !isOutdated && (
              <Badge variant="success" className="gap-1 font-mono text-[10px]">
                <CheckCircle2 className="size-3" aria-hidden="true" />
                Done
              </Badge>
            )}
            {item.status === "done" && isOutdated && (
              <Badge variant="warning" className="gap-1 font-mono text-[10px]">
                <RefreshCw className="size-2.5" aria-hidden="true" />
                Outdated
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

          {/* Bottom-right Preview / Compare trigger */}
          {!thumbFailed && (
            <button
              type="button"
              onClick={() => onPreviewOne(item.id)}
              aria-label={`Preview and compare ${item.file.name}`}
              title="Preview & compare"
              className="absolute bottom-2 right-2 flex size-9 items-center justify-center rounded-full border border-white/25 bg-[#141414]/65 text-white shadow-md backdrop-blur-sm transition hover:bg-[#1856FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Eye className="size-4" aria-hidden="true" />
            </button>
          )}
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
                : item.decodeFailed
                  ? "Unreadable"
                  : "Inspecting..."}
            </span>
            {item.result ? (
              <>
                <span aria-hidden="true">→</span>
                <span className="font-semibold text-[#1856FF] dark:text-[#9cb9ff]">
                  {item.result.outputWidth}×{item.result.outputHeight}
                </span>
              </>
            ) : (
              predicted && (
                <>
                  <span aria-hidden="true">→</span>
                  <span className="text-[#1856FF]/85 dark:text-[#9cb9ff]/85">
                    ~{predicted.canvasW}×{predicted.canvasH} ({predictedCodec})
                  </span>
                </>
              )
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
            <p className="text-[11px] leading-snug text-[#EA2143] dark:text-red-400">
              {item.error}
            </p>
          )}
        </div>
      </div>

      {/* Card actions */}
      <div className="flex items-center gap-1.5 border-t border-black/6 p-2.5 dark:border-white/10">
        {item.result ? (
          <>
            <Button
              type="button"
              size="sm"
              className="h-9 flex-1 text-xs"
              onClick={() => downloadBlob(item.result!.blob, item.result!.filename)}
            >
              <Download className="size-3.5" aria-hidden="true" />
              Download
            </Button>
            <Button
              type="button"
              variant={isOutdated ? "secondary" : "outline"}
              size="sm"
              disabled={controlsDisabled}
              onClick={() => onResizeOne(item.id)}
              aria-label={`Re-resize ${item.file.name}`}
              title={isOutdated ? "Re-resize with updated settings" : "Re-resize"}
              className={cn(
                "h-9 px-2.5",
                isOutdated && "border-[#E89558]/50 text-[#b45309] dark:text-[#fcd9a6]",
              )}
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={controlsDisabled || item.decodeFailed}
            className="h-9 flex-1 text-xs"
            onClick={() => onResizeOne(item.id)}
          >
            {item.status === "processing" ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-3.5" aria-hidden="true" />
            )}
            {item.status === "error" ? "Retry" : "Resize"}
          </Button>
        )}

        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={controlsDisabled}
          aria-label={`Remove ${item.file.name} from queue`}
          className="h-9 px-2.5 text-[#141414]/65 hover:text-[#EA2143] dark:text-white/65 dark:hover:text-red-400"
          onClick={() => onRemoveOne(item.id)}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </article>
  );
}
