"use client";

import {
  Archive,
  Loader2,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  ResizeConfig,
  ResizerOutputFormat,
} from "@/utils/image/resizer/resizerPipeline";
import { cn } from "@/lib/utils";

interface ExportSettingsPanelProps {
  config: ResizeConfig;
  totalCount: number;
  pendingCount: number;
  doneCount: number;
  isBatchRunning: boolean;
  isZipping: boolean;
  processedInBatch: number;
  totalInBatch: number;
  onChange: (next: ResizeConfig) => void;
  onResizePending: () => void;
  onResizeAll: () => void;
  onCancelBatch: () => void;
  onDownloadZip: () => void;
  onClearAll: () => void;
}

const FORMAT_OPTIONS: Array<{
  id: ResizerOutputFormat;
  label: string;
  hint: string;
}> = [
  { id: "auto", label: "Auto (Smart)", hint: "PNG for alpha · MozJPEG for photos" },
  { id: "original", label: "Keep Original", hint: "Preserve source format" },
  { id: "webp", label: "WebP (libwebp)", hint: "Sharp YUV + alpha" },
  { id: "jpeg", label: "JPEG (MozJPEG)", hint: "Compact web photo" },
  { id: "png", label: "PNG (OxiPNG)", hint: "Lossless transparency" },
  { id: "avif", label: "AVIF", hint: "Next-gen compact HDR/alpha" },
];

export default function ExportSettingsPanel({
  config,
  totalCount,
  pendingCount,
  doneCount,
  isBatchRunning,
  isZipping,
  processedInBatch,
  totalInBatch,
  onChange,
  onResizePending,
  onResizeAll,
  onCancelBatch,
  onDownloadZip,
  onClearAll,
}: ExportSettingsPanelProps) {
  const showQualitySlider =
    config.outputFormat !== "png";
  const progressPct =
    totalInBatch > 0 ? Math.round((processedInBatch / totalInBatch) * 100) : 0;

  return (
    <Card className="border-black/8 bg-white/85 shadow-sm backdrop-blur-md dark:border-white/12 dark:bg-white/[0.04]">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <SlidersHorizontal className="size-4 text-[#1856FF]" aria-hidden="true" />
          Codec & Batch Export
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Output Format */}
        <fieldset disabled={isBatchRunning} className="space-y-2">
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
                    "rounded-xl border px-3 py-2 text-left transition",
                    active
                      ? "border-[#1856FF] bg-[#1856FF]/8 dark:bg-[#1856FF]/18"
                      : "border-black/10 hover:border-[#1856FF]/35 dark:border-white/12 dark:hover:border-white/25",
                  )}
                >
                  <p className="text-xs font-semibold text-[#141414] dark:text-white">
                    {fmt.label}
                  </p>
                  <p className="truncate text-[10px] text-[#141414]/60 dark:text-white/60">
                    {fmt.hint}
                  </p>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Quality Slider */}
        {showQualitySlider && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="resizer-quality-slider"
                className="text-xs font-medium text-[#141414]/75 dark:text-white/75"
              >
                Encoder quality (lossy codecs)
              </label>
              <Badge variant="outline" className="font-mono text-xs">
                {config.quality}%
              </Badge>
            </div>
            <input
              id="resizer-quality-slider"
              type="range"
              min={15}
              max={100}
              step={1}
              disabled={isBatchRunning}
              value={config.quality}
              onChange={(e) =>
                onChange({ ...config, quality: Number(e.target.value) })
              }
              className="w-full accent-[#1856FF]"
            />
          </div>
        )}

        {/* Batch progress bar */}
        {isBatchRunning && (
          <div className="space-y-1.5 rounded-xl border border-[#1856FF]/20 bg-[#1856FF]/5 p-3">
            <div className="flex items-center justify-between text-xs font-medium text-[#141414] dark:text-white">
              <span>
                Processing {processedInBatch} of {totalInBatch} in Web Workers...
              </span>
              <span className="font-mono text-[11px]">{progressPct}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="Batch image resize progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPct}
              className="h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15"
            >
              <div
                className="h-full rounded-full bg-linear-to-r from-[#1856FF] to-[#07CA6B] transition-[width] duration-200"
                style={{ width: `${Math.max(5, progressPct)}%` }}
              />
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-2">
          {!isBatchRunning ? (
            <>
              <Button
                type="button"
                className="flex-1 min-w-[160px]"
                disabled={pendingCount === 0}
                onClick={onResizePending}
              >
                <Play className="size-4" aria-hidden="true" />
                Resize pending ({pendingCount})
              </Button>

              {doneCount > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={totalCount === 0}
                  onClick={onResizeAll}
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  Re-apply to all ({totalCount})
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

          <Button
            type="button"
            variant="outline"
            disabled={isBatchRunning || isZipping || doneCount === 0}
            onClick={onDownloadZip}
          >
            {isZipping ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Archive className="size-4" aria-hidden="true" />
            )}
            Download ZIP ({doneCount})
          </Button>

          <Button
            type="button"
            variant="ghost"
            disabled={isBatchRunning || totalCount === 0}
            onClick={onClearAll}
            aria-label="Clear entire queue"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Clear all
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
