"use client";

import { Link2, Link2Off, Maximize2, Percent, Ruler } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type {
  PadBackgroundMode,
  ResizeConfig,
  ResizerFitMode,
} from "@/utils/image/resizer/resizerPipeline";
import { cn } from "@/lib/utils";
import { RESIZER_PRESETS } from "../resizerContent";

interface DimensionsPanelProps {
  config: ResizeConfig;
  referenceRatio: number | null;
  disabled?: boolean;
  onChange: (next: ResizeConfig) => void;
}

const FIT_MODES: Array<{
  id: ResizerFitMode;
  label: string;
  description: string;
}> = [
  { id: "contain", label: "Contain", description: "Fits inside frame, keeps ratio" },
  { id: "cover", label: "Cover crop", description: "Fills exact frame, center crops" },
  { id: "pad", label: "Pad studio", description: "Fits inside exact frame + matte" },
  { id: "stretch", label: "Stretch", description: "Exact pixel fill" },
];

const PAD_BACKGROUNDS: Array<{ id: PadBackgroundMode; label: string }> = [
  { id: "transparent", label: "Transparent" },
  { id: "white", label: "White" },
  { id: "black", label: "Black" },
];

export default function DimensionsPanel({
  config,
  referenceRatio,
  disabled = false,
  onChange,
}: DimensionsPanelProps) {
  const updateWidth = (raw: string) => {
    const num = Math.max(1, Math.min(12000, Number.parseInt(raw, 10) || 1));
    if (
      config.maintainAspect &&
      config.fitMode === "contain" &&
      referenceRatio &&
      referenceRatio > 0
    ) {
      onChange({
        ...config,
        targetWidth: num,
        targetHeight: Math.max(1, Math.round(num / referenceRatio)),
      });
    } else {
      onChange({ ...config, targetWidth: num });
    }
  };

  const updateHeight = (raw: string) => {
    const num = Math.max(1, Math.min(12000, Number.parseInt(raw, 10) || 1));
    if (
      config.maintainAspect &&
      config.fitMode === "contain" &&
      referenceRatio &&
      referenceRatio > 0
    ) {
      onChange({
        ...config,
        targetWidth: Math.max(1, Math.round(num * referenceRatio)),
        targetHeight: num,
      });
    } else {
      onChange({ ...config, targetHeight: num });
    }
  };

  return (
    <Card className="border-black/8 bg-white/85 shadow-sm backdrop-blur-md dark:border-white/12 dark:bg-white/[0.04]">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <Maximize2 className="size-4 text-[#1856FF]" aria-hidden="true" />
          Target Dimensions
        </CardTitle>

        {/* Dimensions vs Percent toggle */}
        <div
          role="group"
          aria-label="Sizing mode"
          className="inline-flex rounded-xl border border-black/10 bg-black/[0.03] p-0.5 dark:border-white/15 dark:bg-white/[0.04]"
        >
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, sizingMode: "dimensions" })}
            aria-pressed={config.sizingMode === "dimensions"}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition",
              config.sizingMode === "dimensions"
                ? "bg-white text-[#141414] shadow-xs dark:bg-[#1856FF] dark:text-white"
                : "text-[#141414]/65 dark:text-white/65",
            )}
          >
            <Ruler className="size-3" aria-hidden="true" />
            Pixels
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, sizingMode: "percent" })}
            aria-pressed={config.sizingMode === "percent"}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition",
              config.sizingMode === "percent"
                ? "bg-white text-[#141414] shadow-xs dark:bg-[#1856FF] dark:text-white"
                : "text-[#141414]/65 dark:text-white/65",
            )}
          >
            <Percent className="size-3" aria-hidden="true" />
            Scale %
          </button>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {config.sizingMode === "percent" ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label
                htmlFor="resizer-scale-percent"
                className="text-xs font-medium text-[#141414]/80 dark:text-white/80"
              >
                Proportional scale factor
              </label>
              <Badge variant="outline" className="font-mono text-xs">
                {config.scalePercent}%
              </Badge>
            </div>
            <input
              id="resizer-scale-percent"
              type="range"
              min={10}
              max={300}
              step={5}
              disabled={disabled}
              value={config.scalePercent}
              onChange={(e) =>
                onChange({ ...config, scalePercent: Number(e.target.value) })
              }
              className="w-full accent-[#1856FF]"
            />
            <div className="flex flex-wrap gap-1.5">
              {[25, 50, 75, 100, 150, 200].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange({ ...config, scalePercent: pct })}
                  className={cn(
                    "rounded-full border px-2.5 py-1 font-mono text-[11px] transition",
                    config.scalePercent === pct
                      ? "border-[#1856FF] bg-[#1856FF] text-white"
                      : "border-black/10 text-[#141414]/75 hover:border-[#1856FF]/40 dark:border-white/15 dark:text-white/75",
                  )}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Numeric W / H Inputs */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <div className="space-y-1">
                <label
                  htmlFor="resizer-width-input"
                  className="block text-xs font-medium text-[#141414]/75 dark:text-white/75"
                >
                  Width (px)
                </label>
                <input
                  id="resizer-width-input"
                  type="number"
                  min={1}
                  max={12000}
                  disabled={disabled}
                  value={config.targetWidth}
                  onChange={(e) => updateWidth(e.target.value)}
                  className="w-full rounded-xl border border-black/12 bg-white px-3 py-2 font-mono text-sm text-[#141414] outline-none focus:border-[#1856FF] dark:border-white/15 dark:bg-black/30 dark:text-white"
                />
              </div>

              <button
                type="button"
                disabled={disabled}
                onClick={() =>
                  onChange({
                    ...config,
                    maintainAspect: !config.maintainAspect,
                  })
                }
                aria-pressed={config.maintainAspect}
                aria-label={
                  config.maintainAspect
                    ? "Unlock aspect ratio"
                    : "Lock aspect ratio"
                }
                title={
                  config.maintainAspect
                    ? "Aspect ratio locked"
                    : "Aspect ratio unlocked"
                }
                className={cn(
                  "flex size-9 items-center justify-center rounded-xl border transition",
                  config.maintainAspect
                    ? "border-[#1856FF] bg-[#1856FF]/10 text-[#1856FF] dark:bg-[#1856FF]/20 dark:text-[#9cb9ff]"
                    : "border-black/12 text-[#141414]/60 dark:border-white/15 dark:text-white/60",
                )}
              >
                {config.maintainAspect ? (
                  <Link2 className="size-4" aria-hidden="true" />
                ) : (
                  <Link2Off className="size-4" aria-hidden="true" />
                )}
              </button>

              <div className="space-y-1">
                <label
                  htmlFor="resizer-height-input"
                  className="block text-xs font-medium text-[#141414]/75 dark:text-white/75"
                >
                  Height (px)
                </label>
                <input
                  id="resizer-height-input"
                  type="number"
                  min={1}
                  max={12000}
                  disabled={disabled}
                  value={config.targetHeight}
                  onChange={(e) => updateHeight(e.target.value)}
                  className="w-full rounded-xl border border-black/12 bg-white px-3 py-2 font-mono text-sm text-[#141414] outline-none focus:border-[#1856FF] dark:border-white/15 dark:bg-black/30 dark:text-white"
                />
              </div>
            </div>

            {/* Social / Web Presets */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#141414]/65 dark:text-white/65">
                Quick presets
              </p>
              <div className="flex flex-wrap gap-1.5">
                {RESIZER_PRESETS.map((preset) => {
                  const active =
                    config.targetWidth === preset.width &&
                    config.targetHeight === preset.height;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        onChange({
                          ...config,
                          targetWidth: preset.width,
                          targetHeight: preset.height,
                        })
                      }
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
                        active
                          ? "border-[#1856FF] bg-[#1856FF] text-white"
                          : "border-black/10 text-[#141414]/75 hover:border-[#1856FF]/40 dark:border-white/15 dark:text-white/75",
                      )}
                    >
                      {preset.label}{" "}
                      <span className="font-mono opacity-75">
                        {preset.width}×{preset.height}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Fit mode */}
            <fieldset disabled={disabled} className="space-y-2">
              <legend className="text-xs font-medium text-[#141414]/65 dark:text-white/65">
                Fit & crop strategy
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {FIT_MODES.map((fm) => {
                  const active = config.fitMode === fm.id;
                  return (
                    <button
                      key={fm.id}
                      type="button"
                      onClick={() => onChange({ ...config, fitMode: fm.id })}
                      aria-pressed={active}
                      className={cn(
                        "rounded-xl border px-3 py-2 text-left transition",
                        active
                          ? "border-[#1856FF] bg-[#1856FF]/8 dark:bg-[#1856FF]/18"
                          : "border-black/10 hover:border-[#1856FF]/35 dark:border-white/12 dark:hover:border-white/25",
                      )}
                    >
                      <p className="text-xs font-semibold text-[#141414] dark:text-white">
                        {fm.label}
                      </p>
                      <p className="text-[11px] text-[#141414]/60 dark:text-white/60">
                        {fm.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Pad background options */}
            {config.fitMode === "pad" && (
              <fieldset disabled={disabled} className="space-y-1.5">
                <legend className="text-xs font-medium text-[#141414]/65 dark:text-white/65">
                  Pad letterbox backdrop
                </legend>
                <div className="flex flex-wrap gap-2">
                  {PAD_BACKGROUNDS.map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => onChange({ ...config, padBackground: bg.id })}
                      aria-pressed={config.padBackground === bg.id}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-medium transition",
                        config.padBackground === bg.id
                          ? "border-[#1856FF] bg-[#1856FF] text-white"
                          : "border-black/10 text-[#141414]/75 dark:border-white/15 dark:text-white/75",
                      )}
                    >
                      {bg.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
          </>
        )}

        {/* Prevent upscaling */}
        <label
          htmlFor="resizer-no-upscale"
          className="flex cursor-pointer items-center gap-2.5 text-xs text-[#141414]/80 dark:text-white/80"
        >
          <input
            id="resizer-no-upscale"
            type="checkbox"
            disabled={disabled}
            checked={config.preventUpscaling}
            onChange={(e) =>
              onChange({ ...config, preventUpscaling: e.target.checked })
            }
            className="size-4 rounded border-black/25 accent-[#1856FF]"
          />
          <span>
            Prevent upscaling smaller source images above original resolution
          </span>
        </label>
      </CardContent>
    </Card>
  );
}
