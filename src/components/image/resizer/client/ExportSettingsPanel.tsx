"use client";

import {
  AlertTriangle,
  Archive,
  Download,
  FileDown,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  AlphaMatteMode,
  ResizeConfig,
  ResizerOutputFormat,
} from "@/utils/image/resizer/resizerPipeline";
import { cn } from "@/lib/utils";

export type ResizerDownloadMode = "zip" | "individual";

interface ExportSettingsPanelProps {
  config: ResizeConfig;
  totalCount: number;
  pendingCount: number;
  doneCount: number;
  staleCount: number;
  isBusy: boolean;
  isBatchRunning: boolean;
  isZipping: boolean;
  processedInBatch: number;
  totalInBatch: number;
  workerCount: number;
  downloadMode: ResizerDownloadMode;
  onDownloadModeChange: (mode: ResizerDownloadMode) => void;
  onChange: (next: ResizeConfig) => void;
  onResizePending: () => void;
  onResizeAll: () => void;
  onCancelBatch: () => void;
  onDownloadOutput: () => void;
  onRequestReset: () => void;
  onRequestClear: () => void;
}

const FORMAT_OPTIONS: ReadonlyArray<{
  id: ResizerOutputFormat;
  label: string;
  badge: string;
  hint: string;
}> = [
  {
    id: "auto",
    label: "Auto (Smart)",
    badge: "Default",
    hint: "PNG w/ alpha · MozJPEG",
  },
  {
    id: "original",
    label: "Keep Original",
    badge: "Same type",
    hint: "Preserves source codec",
  },
  {
    id: "webp",
    label: "WebP",
    badge: "libwebp",
    hint: "Sharp YUV + alpha",
  },
  {
    id: "jpeg",
    label: "JPEG",
    badge: "MozJPEG",
    hint: "Compact web photos",
  },
  {
    id: "png",
    label: "PNG",
    badge: "OxiPNG",
    hint: "Lossless transparency",
  },
  {
    id: "avif",
    label: "AVIF",
    badge: "AV1",
    hint: "Next-gen compact",
  },
];

const QUALITY_CHIPS = [
  { label: "Web 75%", value: 75 },
  { label: "Balanced 88%", value: 88 },
  { label: "High 95%", value: 95 },
  { label: "Max 100%", value: 100 },
] as const;

export default function ExportSettingsPanel({
  config,
  totalCount,
  pendingCount,
  doneCount,
  staleCount,
  isBusy,
  isBatchRunning,
  isZipping,
  processedInBatch,
  totalInBatch,
  workerCount,
  downloadMode,
  onDownloadModeChange,
  onChange,
  onResizePending,
  onResizeAll,
  onCancelBatch,
  onDownloadOutput,
  onRequestReset,
  onRequestClear,
}: ExportSettingsPanelProps) {
  const showQualitySlider = config.outputFormat !== "png";
  const showMatteSelector =
    config.outputFormat === "jpeg" &&
    !(config.fitMode === "pad" && config.padBackground !== "transparent");
  const jpegTransparentPadConflict =
    config.outputFormat === "jpeg" &&
    config.sizingMode === "dimensions" &&
    config.fitMode === "pad" &&
    config.padBackground === "transparent";

  const progressPct =
    totalInBatch > 0 ? Math.round((processedInBatch / totalInBatch) * 100) : 0;

  const qualityFillPct = ((config.quality - 15) / (100 - 15)) * 100;
  const showDownloadModeToggle = doneCount >= 2 && doneCount <= 9;

  const downloadLabel = (() => {
    if (isZipping) {
      return showDownloadModeToggle && downloadMode === "individual"
        ? "Downloading…"
        : doneCount === 1
          ? "Downloading…"
          : "Zipping…";
    }
    if (doneCount === 1) return "Download image";
    if (showDownloadModeToggle && downloadMode === "individual") {
      return `Download ${doneCount} files`;
    }
    return `Download ZIP (${doneCount})`;
  })();

  const shouldHighlightReapply = pendingCount === 0 && staleCount > 0;

  return (
    <Card className="border-black/8 bg-white/88 shadow-sm backdrop-blur-md dark:border-white/12 dark:bg-white/[0.04]">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <SlidersHorizontal className="size-4 text-[#1856FF]" aria-hidden="true" />
          Codec &amp; Export
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Output Format */}
        <fieldset disabled={isBusy} className="space-y-2">
          <legend className="text-xs font-medium text-[#141414]/65 dark:text-white/65">
            Output codec format
          </legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {FORMAT_OPTIONS.map((fmt) => {
              const active = config.outputFormat === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => onChange({ ...config, outputFormat: fmt.id })}
                  aria-pressed={active}
                  className={cn(
                    "min-h-12 rounded-xl border px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50",
                    active
                      ? "border-[#1856FF] bg-[#1856FF]/8 dark:bg-[#1856FF]/18"
                      : "border-black/10 hover:border-[#1856FF]/35 dark:border-white/12 dark:hover:border-white/25",
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-[#141414] dark:text-white">
                      {fmt.label}
                    </span>
                    <span className="font-mono text-[9px] uppercase tracking-wider text-[#1856FF] dark:text-[#9cb9ff]">
                      {fmt.badge}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] leading-snug text-[#141414]/60 dark:text-white/60">
                    {fmt.hint}
                  </p>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Quality Slider */}
        {showQualitySlider ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="resizer-quality-slider"
                className="text-xs font-medium text-[#141414]/75 dark:text-white/75"
              >
                Encoder quality (lossy formats)
              </label>
              <Badge variant="outline" className="font-mono text-xs">
                {config.quality}%
                {config.outputFormat === "webp" && config.quality >= 99
                  ? " · Lossless"
                  : ""}
              </Badge>
            </div>
            <div className="py-1">
              <input
                id="resizer-quality-slider"
                type="range"
                min={15}
                max={100}
                step={1}
                disabled={isBusy}
                value={config.quality}
                aria-valuetext={`${config.quality} percent quality`}
                onChange={(e) =>
                  onChange({ ...config, quality: Number(e.target.value) })
                }
                style={{
                  background: `linear-gradient(to right, #1856FF ${qualityFillPct}%, rgba(128,128,140,0.22) ${qualityFillPct}%)`,
                }}
                className="h-2 w-full cursor-pointer appearance-none rounded-full accent-[#1856FF] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1856FF] disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUALITY_CHIPS.map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  disabled={isBusy}
                  onClick={() => onChange({ ...config, quality: chip.value })}
                  aria-pressed={config.quality === chip.value}
                  className={cn(
                    "min-h-7 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50",
                    config.quality === chip.value
                      ? "border-[#1856FF] bg-[#1856FF]/12 text-[#1856FF] dark:bg-[#1856FF]/25 dark:text-[#9cb9ff]"
                      : "border-black/10 text-[#141414]/70 hover:border-[#1856FF]/40 dark:border-white/15 dark:text-white/70",
                  )}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="rounded-xl border border-black/8 bg-black/[0.02] px-3 py-2 text-xs text-[#141414]/65 dark:border-white/10 dark:bg-white/[0.02] dark:text-white/65">
            OxiPNG always outputs 100% lossless pixels with full alpha transparency.
          </p>
        )}

        {/* JPEG Transparency Matte selector */}
        {showMatteSelector && (
          <fieldset
            disabled={isBusy}
            className="space-y-2 rounded-xl border border-black/8 bg-black/[0.02] p-3 dark:border-white/10 dark:bg-white/[0.02]"
          >
            <legend className="text-xs font-semibold text-[#141414]/80 dark:text-white/80">
              Transparency matte (JPEG has no alpha)
            </legend>
            {jpegTransparentPadConflict && (
              <p className="flex items-start gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Pad fill is Transparent, which JPEG flattens using this matte color.
                  Pick PNG/WebP/AVIF to preserve transparent margins.
                </span>
              </p>
            )}
            <div className="flex gap-2">
              {(["white", "black"] as readonly AlphaMatteMode[]).map((matte) => (
                <button
                  key={matte}
                  type="button"
                  onClick={() => onChange({ ...config, alphaMatte: matte })}
                  aria-pressed={config.alphaMatte === matte}
                  className={cn(
                    "flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50",
                    config.alphaMatte === matte
                      ? "border-[#1856FF] bg-[#1856FF]/12 text-[#1856FF] dark:bg-[#1856FF]/22 dark:text-[#9cb9ff]"
                      : "border-black/10 text-[#141414]/70 hover:border-[#1856FF]/40 dark:border-white/12 dark:text-white/70",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-3 rounded-full border",
                      matte === "white"
                        ? "border-black/25 bg-white"
                        : "border-white/30 bg-[#101015]",
                    )}
                  />
                  {matte} matte
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {/* Settings Changed / Stale Notice */}
        {!isBatchRunning && staleCount > 0 && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-2 rounded-xl border border-[#1856FF]/25 bg-[#1856FF]/7 px-3 py-2.5 text-xs text-[#141414]/85 dark:border-[#1856FF]/35 dark:text-white/85"
          >
            <RefreshCw
              className="mt-0.5 size-3.5 shrink-0 text-[#1856FF]"
              aria-hidden="true"
            />
            <span>
              Settings updated —{" "}
              <strong>
                {staleCount} resized image{staleCount === 1 ? "" : "s"}
              </strong>{" "}
              use previous dimensions or codec options.
            </span>
          </div>
        )}

        {/* Batch progress bar */}
        {isBatchRunning && (
          <div
            role="status"
            aria-live="polite"
            className="space-y-2 rounded-xl border border-[#1856FF]/25 bg-[#1856FF]/6 p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#141414] dark:text-white">
              <span className="flex items-center gap-1.5">
                <Loader2
                  className="size-3.5 animate-spin text-[#1856FF]"
                  aria-hidden="true"
                />
                Processing {processedInBatch} of {totalInBatch}
                <span className="font-mono text-[10px] text-[#3A344E]/70 dark:text-white/60">
                  (pool ×{workerCount})
                </span>
              </span>
              <span className="font-mono text-[11px] font-semibold text-[#1856FF] dark:text-[#9cb9ff]">
                {progressPct}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Batch image resize progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPct}
              className="h-2.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15"
            >
              <div
                className="h-full rounded-full bg-linear-to-r from-[#1856FF] to-[#07CA6B] transition-[width] duration-200"
                style={{ width: `${Math.max(4, progressPct)}%` }}
              />
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-2">
            {!isBatchRunning ? (
              <>
                {shouldHighlightReapply ? (
                  <Button
                    type="button"
                    className="min-w-[160px] flex-1"
                    disabled={isBusy || totalCount === 0}
                    onClick={onResizeAll}
                  >
                    <RefreshCw className="size-4" aria-hidden="true" />
                    Re-apply settings ({totalCount})
                  </Button>
                ) : (
                  <Button
                    type="button"
                    className="min-w-[160px] flex-1"
                    disabled={isBusy || pendingCount === 0}
                    onClick={onResizePending}
                  >
                    <Play className="size-4" aria-hidden="true" />
                    {totalCount === 1 && pendingCount === 1
                      ? "Resize image"
                      : `Resize pending (${pendingCount})`}
                  </Button>
                )}

                {doneCount > 0 && !shouldHighlightReapply && (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={isBusy || totalCount === 0}
                    onClick={onResizeAll}
                  >
                    <RefreshCw className="size-4" aria-hidden="true" />
                    Re-apply all ({totalCount})
                  </Button>
                )}
              </>
            ) : (
              <Button
                type="button"
                variant="destructive"
                className="flex-1"
                onClick={onCancelBatch}
              >
                <XCircle className="size-4" aria-hidden="true" />
                Cancel batch
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {showDownloadModeToggle && (
              <div
                className="flex items-center gap-0.5 rounded-xl border border-black/10 bg-black/[0.03] p-1 dark:border-white/12 dark:bg-white/[0.04]"
                role="group"
                aria-label="Download format"
              >
                <button
                  type="button"
                  disabled={isBusy || isZipping}
                  onClick={() => onDownloadModeChange("individual")}
                  aria-pressed={downloadMode === "individual"}
                  className={cn(
                    "flex min-h-8 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50",
                    downloadMode === "individual"
                      ? "bg-[#1856FF] text-white shadow-xs"
                      : "text-[#141414]/65 hover:text-[#141414] dark:text-white/60 dark:hover:text-white",
                  )}
                >
                  <FileDown className="size-3.5" aria-hidden="true" />
                  Files
                </button>
                <button
                  type="button"
                  disabled={isBusy || isZipping}
                  onClick={() => onDownloadModeChange("zip")}
                  aria-pressed={downloadMode === "zip"}
                  className={cn(
                    "flex min-h-8 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50",
                    downloadMode === "zip"
                      ? "bg-[#1856FF] text-white shadow-xs"
                      : "text-[#141414]/65 hover:text-[#141414] dark:text-white/60 dark:hover:text-white",
                  )}
                >
                  <Archive className="size-3.5" aria-hidden="true" />
                  ZIP
                </button>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              className="flex-1 min-w-[140px]"
              disabled={isBusy || isZipping || doneCount === 0}
              onClick={onDownloadOutput}
            >
              {isZipping ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : doneCount === 1 ||
                (showDownloadModeToggle && downloadMode === "individual") ? (
                <Download className="size-4" aria-hidden="true" />
              ) : (
                <Archive className="size-4" aria-hidden="true" />
              )}
              {downloadLabel}
            </Button>

            {doneCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy || isZipping}
                onClick={onRequestReset}
                title="Clear resized results while keeping uploaded files"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Reset
              </Button>
            )}

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isBusy || isZipping || totalCount === 0}
              onClick={onRequestClear}
              aria-label="Clear entire queue"
              className="text-[#EA2143] hover:bg-[#EA2143]/10 hover:text-[#EA2143]"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Clear all
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
