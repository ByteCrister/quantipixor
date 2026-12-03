"use client";

import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Columns2,
  Download,
  Eye,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  ZoomIn,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  computeTargetGeometry,
  getConfigSignature,
  normalizeHexColor,
  type CropAnchor,
  type ResizeConfig,
} from "@/utils/image/resizer/resizerPipeline";
import { formatBytes } from "@/utils/image/shared/formatBytes";
import { downloadBlob } from "@/utils/image/shared/imageDownload";
import { cn } from "@/lib/utils";
import type { ResizerQueueItem } from "../../../../types/resizer.types";

type PreviewViewMode = "side-by-side" | "split" | "output";
type PreviewBackdrop = "checkerboard" | "white" | "black";

interface ResizerPreviewDialogProps {
  item: ResizerQueueItem | null;
  config: ResizeConfig;
  open: boolean;
  isBusy: boolean;
  onOpenChange: (open: boolean) => void;
  onResizeOne: (id: string) => void;
}

const BACKDROPS: ReadonlyArray<{
  id: PreviewBackdrop;
  label: string;
  swatchClass: string;
}> = [
    {
      id: "checkerboard",
      label: "Transparent",
      swatchClass:
        "bg-[repeating-conic-gradient(#d4d4d8_0%_25%,#ffffff_0%_50%)] bg-[length:8px_8px] border border-black/15",
    },
    {
      id: "white",
      label: "White",
      swatchClass: "bg-white border border-black/20",
    },
    {
      id: "black",
      label: "Black",
      swatchClass: "bg-[#101015] border border-white/25",
    },
  ];

function anchorToObjectPosition(anchor: CropAnchor): string {
  switch (anchor) {
    case "top-left":
      return "left top";
    case "top":
      return "center top";
    case "top-right":
      return "right top";
    case "left":
      return "left center";
    case "right":
      return "right center";
    case "bottom-left":
      return "left bottom";
    case "bottom":
      return "center bottom";
    case "bottom-right":
      return "right bottom";
    default:
      return "center center";
  }
}

function shortFormatFromMime(mime: string | null | undefined): string {
  if (!mime) return "IMAGE";
  const part = mime.split(";")[0]?.split("/")[1]?.toUpperCase() ?? "IMAGE";
  return part === "SVG+XML" ? "SVG" : part === "X-ICON" ? "ICO" : part;
}

export default function ResizerPreviewDialog({
  item,
  config,
  open,
  isBusy,
  onOpenChange,
  onResizeOne,
}: ResizerPreviewDialogProps) {
  const [viewMode, setViewMode] = useState<PreviewViewMode>("side-by-side");
  const [backdrop, setBackdrop] = useState<PreviewBackdrop>("checkerboard");
  const [splitPercent, setSplitPercent] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);

  const splitContainerRef = useRef<HTMLDivElement>(null);

  const updateSplitFromClientX = useCallback((clientX: number) => {
    const el = splitContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPercent(Math.max(2, Math.min(98, Math.round(pct))));
  }, []);

  useEffect(() => {
    if (!isDraggingSplit) return;
    const onMove = (e: PointerEvent) => updateSplitFromClientX(e.clientX);
    const onUp = () => setIsDraggingSplit(false);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [isDraggingSplit, updateSplitFromClientX]);

  if (!item) return null;

  const hasResult = Boolean(item.result);
  const activeSignature = getConfigSignature(config);
  const isOutdated = Boolean(
    item.result && item.result.configSignature !== activeSignature,
  );
  const effectiveViewMode: PreviewViewMode = hasResult ? viewMode : "side-by-side";

  const predicted =
    item.sourceWidth && item.sourceHeight
      ? computeTargetGeometry(item.sourceWidth, item.sourceHeight, config)
      : null;

  const backdropClass =
    backdrop === "checkerboard"
      ? "bg-[repeating-conic-gradient(#e4e4e7_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] dark:bg-[repeating-conic-gradient(#27272a_0%_25%,#18181b_0%_50%)]"
      : backdrop === "white"
        ? "bg-white"
        : "bg-[#0e0e14]";

  const origBytes = item.file.size;
  const outBytes = item.result?.blob.size ?? null;
  const deltaPct =
    outBytes !== null && origBytes > 0
      ? Math.round(((origBytes - outBytes) / origBytes) * 100)
      : null;

  const handleSplitKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSplitPercent((p) => Math.max(2, p - step));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setSplitPercent((p) => Math.min(98, p + step));
    }
  };

  // Visual preview style for unresized target framing simulation
  const simulatedFrameBackground =
    config.fitMode === "pad" && config.padBackground !== "transparent"
      ? config.padBackground === "white"
        ? "#ffffff"
        : config.padBackground === "black"
          ? "#0e0e14"
          : normalizeHexColor(config.padCustomColor)
      : undefined;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 pr-8 text-base sm:text-lg">
            <span className="truncate">{item.file.name}</span>
            {isOutdated && (
              <Badge variant="warning" className="font-mono text-[10px]">
                Settings updated
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            {hasResult
              ? "Compare original and resized output, inspect transparency backdrops, and export."
              : "Inspect original image and simulated output framing before resizing."}
          </DialogDescription>
        </DialogHeader>

        {/* Controls toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/8 bg-black/[0.025] px-3.5 py-2.5 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex flex-wrap items-center gap-2">
            {hasResult && (
              <div
                role="group"
                aria-label="Preview comparison mode"
                className="inline-flex rounded-xl border border-black/10 bg-white/80 p-0.5 dark:border-white/15 dark:bg-black/30"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("side-by-side")}
                  aria-pressed={effectiveViewMode === "side-by-side"}
                  className={cn(
                    "inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                    effectiveViewMode === "side-by-side"
                      ? "bg-[#1856FF] text-white"
                      : "text-[#141414]/70 hover:text-[#141414] dark:text-white/70 dark:hover:text-white",
                  )}
                >
                  <Columns2 className="size-3.5" aria-hidden="true" />
                  Side-by-Side
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("split")}
                  aria-pressed={effectiveViewMode === "split"}
                  className={cn(
                    "inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                    effectiveViewMode === "split"
                      ? "bg-[#1856FF] text-white"
                      : "text-[#141414]/70 hover:text-[#141414] dark:text-white/70 dark:hover:text-white",
                  )}
                >
                  <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                  Split
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("output")}
                  aria-pressed={effectiveViewMode === "output"}
                  className={cn(
                    "inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                    effectiveViewMode === "output"
                      ? "bg-[#1856FF] text-white"
                      : "text-[#141414]/70 hover:text-[#141414] dark:text-white/70 dark:hover:text-white",
                  )}
                >
                  <Eye className="size-3.5" aria-hidden="true" />
                  Output
                </button>
              </div>
            )}

            <div
              role="group"
              aria-label="Preview backdrop"
              className="flex flex-wrap items-center gap-1"
            >
              {BACKDROPS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBackdrop(b.id)}
                  aria-pressed={backdrop === b.id}
                  className={cn(
                    "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                    backdrop === b.id
                      ? "border-[#1856FF] bg-[#1856FF]/10 text-[#1856FF] dark:bg-[#1856FF]/22 dark:text-white"
                      : "border-black/10 text-[#141414]/70 hover:border-black/25 dark:border-white/15 dark:text-white/70",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn("size-3 rounded-full", b.swatchClass)}
                  />
                  <span className="hidden sm:inline">{b.label}</span>
                </button>
              ))}
            </div>
          </div>

          <label
            htmlFor="resizer-preview-zoom"
            className="flex items-center gap-2 text-xs font-medium text-[#141414]/75 dark:text-white/75"
          >
            <ZoomIn className="size-3.5 text-[#1856FF]" aria-hidden="true" />
            <span className="font-mono">{zoom.toFixed(1)}×</span>
            <input
              id="resizer-preview-zoom"
              type="range"
              min={1}
              max={3}
              step={0.1}
              value={zoom}
              aria-valuetext={`${zoom.toFixed(1)} times zoom`}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-24 accent-[#1856FF]"
            />
          </label>
        </div>

        {/* Main visual stage */}
        {effectiveViewMode === "side-by-side" && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Before pane */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#141414] dark:text-white">
                  Original
                </span>
                <span className="font-mono text-[#141414]/65 dark:text-white/65">
                  {item.sourceWidth && item.sourceHeight
                    ? `${item.sourceWidth}×${item.sourceHeight}`
                    : "—"}{" "}
                  · {formatBytes(origBytes)} ·{" "}
                  {shortFormatFromMime(item.detectedMime ?? item.file.type)}
                </span>
              </div>
              <div
                className={cn(
                  "flex h-64 sm:h-80 items-center justify-center overflow-hidden rounded-2xl border border-black/10 p-3 dark:border-white/12",
                  backdropClass,
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.previewUrl}
                  alt={`Original: ${item.file.name}`}
                  style={{ transform: `scale(${zoom})` }}
                  className="max-h-full max-w-full object-contain transition-transform duration-150"
                />
              </div>
            </div>

            {/* After / Simulated Target pane */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#141414] dark:text-white">
                  {item.result ? "Resized output" : "Target framing preview"}
                </span>
                {item.result ? (
                  <span className="font-mono text-[#1856FF] dark:text-[#9cb9ff]">
                    {item.result.outputWidth}×{item.result.outputHeight} ·{" "}
                    {formatBytes(item.result.blob.size)} ·{" "}
                    {shortFormatFromMime(item.result.mimeType)}
                    {deltaPct !== null &&
                      ` (${deltaPct >= 0 ? `-${deltaPct}%` : `+${Math.abs(deltaPct)}%`})`}
                  </span>
                ) : predicted ? (
                  <span className="font-mono text-[#141414]/65 dark:text-white/65">
                    ~{predicted.canvasW}×{predicted.canvasH} px
                  </span>
                ) : null}
              </div>

              <div
                style={{ containerType: "size" }}
                className={cn(
                  "flex h-64 sm:h-80 items-center justify-center overflow-hidden rounded-2xl border border-black/10 p-3 dark:border-white/12",
                  backdropClass,
                )}
              >
                {item.result ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={item.result.url}
                    alt={`Resized: ${item.result.filename}`}
                    style={{ transform: `scale(${zoom})` }}
                    className="max-h-full max-w-full object-contain transition-transform duration-150"
                  />
                ) : predicted ? (
                  <div
                    className="relative flex items-center justify-center overflow-hidden rounded-lg border border-dashed border-[#1856FF]/70 shadow-xs transition-transform duration-150"
                    style={{
                      aspectRatio: `${predicted.canvasW} / ${predicted.canvasH}`,
                      width: `min(100cqw, calc(100cqh * ${predicted.canvasW / predicted.canvasH}))`,
                      backgroundColor: simulatedFrameBackground,
                      transform: `scale(${zoom})`,
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt={`Framing preview for ${item.file.name}`}
                      style={{
                        objectPosition:
                          config.fitMode === "cover"
                            ? anchorToObjectPosition(config.cropAnchor)
                            : "center",
                      }}
                      className={cn(
                        "h-full w-full",
                        config.fitMode === "cover"
                          ? "object-cover"
                          : config.fitMode === "stretch"
                            ? "object-fill"
                            : "object-contain",
                      )}
                    />
                  </div>
                ) : (
                  <p className="text-xs text-[#141414]/60 dark:text-white/60">
                    Preview unavailable for this file.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {effectiveViewMode === "split" && item.result && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono text-[#141414]/70 dark:text-white/70">
                Left: Original ({item.sourceWidth}×{item.sourceHeight} ·{" "}
                {formatBytes(origBytes)})
              </span>
              <span className="font-mono font-semibold text-[#1856FF] dark:text-[#9cb9ff]">
                Right: Resized ({item.result.outputWidth}×{item.result.outputHeight} ·{" "}
                {formatBytes(item.result.blob.size)})
              </span>
            </div>

            <div
              ref={splitContainerRef}
              onPointerDown={(e) => {
                setIsDraggingSplit(true);
                updateSplitFromClientX(e.clientX);
              }}
              className={cn(
                "relative flex h-72 sm:h-96 w-full select-none items-center justify-center overflow-hidden rounded-2xl border border-black/10 p-3 dark:border-white/12",
                backdropClass,
              )}
            >
              {/* Base layer: Resized output */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.result.url}
                alt={`Resized: ${item.result.filename}`}
                style={{ transform: `scale(${zoom})` }}
                className="pointer-events-none max-h-full max-w-full object-contain"
              />

              {/* Clipped overlay: Original */}
              <div
                style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                className="pointer-events-none absolute inset-0 flex items-center justify-center p-3"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.previewUrl}
                  alt={`Original: ${item.file.name}`}
                  style={{ transform: `scale(${zoom})` }}
                  className="max-h-full max-w-full object-contain"
                />
              </div>

              {/* Divider handle */}
              <div
                role="slider"
                tabIndex={0}
                aria-label="Before and after split comparison position"
                aria-valuemin={2}
                aria-valuemax={98}
                aria-valuenow={splitPercent}
                onKeyDown={handleSplitKeyDown}
                style={{ left: `${splitPercent}%` }}
                className="absolute inset-y-0 w-0.5 -translate-x-1/2 cursor-ew-resize touch-pan-y bg-[#1856FF] shadow-[0_0_10px_rgba(24,86,255,0.75)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <div className="absolute left-1/2 top-1/2 flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-[#1856FF] text-xs font-bold text-white shadow-lg">
                  ↔
                </div>
              </div>
            </div>
          </div>
        )}

        {effectiveViewMode === "output" && item.result && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono font-semibold text-[#1856FF] dark:text-[#9cb9ff]">
                {item.result.filename}
              </span>
              <span className="font-mono text-[#141414]/65 dark:text-white/65">
                {item.result.outputWidth}×{item.result.outputHeight} ·{" "}
                {formatBytes(item.result.blob.size)} ·{" "}
                {item.result.durationMs} ms
              </span>
            </div>
            <div
              className={cn(
                "flex h-72 sm:h-96 items-center justify-center overflow-hidden rounded-2xl border border-black/10 p-3 dark:border-white/12",
                backdropClass,
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.result.url}
                alt={`Resized output: ${item.result.filename}`}
                style={{ transform: `scale(${zoom})` }}
                className="max-h-full max-w-full object-contain transition-transform duration-150"
              />
            </div>
          </div>
        )}

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/8 pt-3 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#141414]/65 dark:text-white/65">
            {item.result ? (
              <>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {shortFormatFromMime(item.result.mimeType)}
                </Badge>
                {item.result.hasAlpha && (
                  <Badge variant="success" className="font-mono text-[10px]">
                    Alpha preserved
                  </Badge>
                )}
                <span>Processed in {item.result.durationMs} ms</span>
              </>
            ) : (
              <span>Not resized yet — apply settings to encode output.</span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant={item.result && !isOutdated ? "outline" : "default"}
              size="sm"
              disabled={isBusy || item.status === "processing"}
              onClick={() => onResizeOne(item.id)}
            >
              {item.status === "processing" ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="size-3.5" aria-hidden="true" />
              )}
              {item.result ? "Re-resize" : "Resize now"}
            </Button>

            {item.result && (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  downloadBlob(item.result!.blob, item.result!.filename)
                }
              >
                <Download className="size-3.5" aria-hidden="true" />
                Download
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
