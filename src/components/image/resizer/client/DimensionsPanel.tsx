"use client";

import { useState } from "react";
import {
  ArrowLeftRight,
  Link2,
  Link2Off,
  Maximize2,
  Percent,
  RotateCcw,
  Ruler,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  computeTargetGeometry,
  MAX_RESIZER_DIMENSION,
  MAX_RESIZER_PIXELS,
  MAX_SCALE_PERCENT,
  MIN_RESIZER_DIMENSION,
  MIN_SCALE_PERCENT,
  normalizeHexColor,
  type CropAnchor,
  type PadBackgroundMode,
  type ResizeConfig,
  type ResizerFitMode,
} from "@/utils/image/resizer/resizerPipeline";
import { cn } from "@/lib/utils";
import {
  RESIZER_PRESET_CATEGORIES,
  RESIZER_PRESETS,
  type ResizerPresetCategory,
} from "../../../../data/resizer-content";

export interface ReferenceImageInfo {
  width: number;
  height: number;
  name: string;
}

interface DimensionsPanelProps {
  config: ResizeConfig;
  referenceImage: ReferenceImageInfo | null;
  disabled?: boolean;
  onChange: (next: ResizeConfig) => void;
}

const FIT_MODES: ReadonlyArray<{
  id: ResizerFitMode;
  label: string;
  description: string;
}> = [
    {
      id: "contain",
      label: "Contain",
      description: "Fits inside bounds, keeps ratio",
    },
    {
      id: "cover",
      label: "Cover crop",
      description: "Fills exact frame, focal crop",
    },
    {
      id: "pad",
      label: "Pad studio",
      description: "Exact frame + studio margin",
    },
    {
      id: "stretch",
      label: "Stretch",
      description: "Exact pixel stretch",
    },
  ];

const PAD_BACKGROUNDS: ReadonlyArray<{
  id: PadBackgroundMode;
  label: string;
  swatchClass: string;
}> = [
    {
      id: "transparent",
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
    {
      id: "custom",
      label: "Custom",
      swatchClass: "",
    },
  ];

const CROP_ANCHORS: ReadonlyArray<{ id: CropAnchor; label: string }> = [
  { id: "top-left", label: "Top left" },
  { id: "top", label: "Top center" },
  { id: "top-right", label: "Top right" },
  { id: "left", label: "Middle left" },
  { id: "center", label: "Center" },
  { id: "right", label: "Middle right" },
  { id: "bottom-left", label: "Bottom left" },
  { id: "bottom", label: "Bottom center" },
  { id: "bottom-right", label: "Bottom right" },
];

const SCALE_CHIPS = [25, 50, 75, 100, 150, 200] as const;

function FitModeDiagram({ mode, active }: { mode: ResizerFitMode; active: boolean }) {
  const stroke = active ? "stroke-[#1856FF]" : "stroke-current";
  const fill = active ? "fill-[#1856FF]/20" : "fill-current/12";

  return (
    <svg
      viewBox="0 0 28 20"
      className={cn(
        "h-4 w-6 shrink-0",
        active ? "text-[#1856FF]" : "text-[#3A344E]/60 dark:text-white/50",
      )}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="26"
        height="18"
        rx="2.5"
        fill="none"
        strokeWidth="1.4"
        strokeDasharray={mode === "contain" ? "2.5 1.5" : undefined}
        className={stroke}
      />
      {mode === "contain" && (
        <rect x="5" y="2.5" width="18" height="15" rx="1.5" className={fill} />
      )}
      {mode === "cover" && (
        <>
          <rect x="2" y="2" width="24" height="16" rx="1.5" className={fill} />
          <path d="M5 1L5 19M23 1L23 19" strokeWidth="1" className={stroke} opacity={0.5} />
        </>
      )}
      {mode === "pad" && (
        <rect x="7" y="4" width="14" height="12" rx="1.5" className={fill} />
      )}
      {mode === "stretch" && (
        <rect x="2" y="2" width="24" height="16" rx="1.5" className={fill} />
      )}
    </svg>
  );
}

function formatRatioLabel(width: number, height: number): string {
  if (width <= 0 || height <= 0) return "—";
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(Math.round(width), Math.round(height));
  const rw = Math.round(width / d);
  const rh = Math.round(height / d);
  if (rw <= 32 && rh <= 32) return `${rw}:${rh}`;
  return `${(width / height).toFixed(2)}:1`;
}

export default function DimensionsPanel({
  config,
  referenceImage,
  disabled = false,
  onChange,
}: DimensionsPanelProps) {
  const [editingField, setEditingField] = useState<
    "width" | "height" | "percent" | null
  >(null);
  const [draftValue, setDraftValue] = useState("");
  const [presetCategory, setPresetCategory] =
    useState<ResizerPresetCategory>("All");
  const [lockedFallbackRatio, setLockedFallbackRatio] = useState<number>(() =>
    config.targetHeight > 0 ? config.targetWidth / config.targetHeight : 1,
  );

  const referenceRatio =
    referenceImage && referenceImage.height > 0
      ? referenceImage.width / referenceImage.height
      : null;

  const activeRatio = referenceRatio ?? lockedFallbackRatio;

  const widthDisplay =
    editingField === "width" ? draftValue : String(config.targetWidth);
  const heightDisplay =
    editingField === "height" ? draftValue : String(config.targetHeight);
  const percentDisplay =
    editingField === "percent" ? draftValue : String(config.scalePercent);

  const widthParsed = Number.parseInt(widthDisplay, 10);
  const heightParsed = Number.parseInt(heightDisplay, 10);
  const percentParsed = Number.parseInt(percentDisplay, 10);

  const widthInvalid =
    editingField === "width" &&
    (widthDisplay.trim() === "" ||
      !Number.isFinite(widthParsed) ||
      widthParsed < MIN_RESIZER_DIMENSION ||
      widthParsed > MAX_RESIZER_DIMENSION);

  const heightInvalid =
    editingField === "height" &&
    (heightDisplay.trim() === "" ||
      !Number.isFinite(heightParsed) ||
      heightParsed < MIN_RESIZER_DIMENSION ||
      heightParsed > MAX_RESIZER_DIMENSION);

  const percentInvalid =
    editingField === "percent" &&
    (percentDisplay.trim() === "" ||
      !Number.isFinite(percentParsed) ||
      percentParsed < MIN_SCALE_PERCENT ||
      percentParsed > MAX_SCALE_PERCENT);

  const clampDim = (n: number) =>
    Math.max(MIN_RESIZER_DIMENSION, Math.min(MAX_RESIZER_DIMENSION, n));

  const handleWidthInput = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, "");
    setDraftValue(cleaned);
    const num = Number.parseInt(cleaned, 10);
    if (!Number.isFinite(num) || num < MIN_RESIZER_DIMENSION) return;
    const clampedW = clampDim(num);
    if (config.maintainAspect && config.fitMode === "contain" && activeRatio > 0) {
      onChange({
        ...config,
        targetWidth: clampedW,
        targetHeight: clampDim(Math.round(clampedW / activeRatio)),
      });
    } else {
      onChange({ ...config, targetWidth: clampedW });
    }
  };

  const handleHeightInput = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, "");
    setDraftValue(cleaned);
    const num = Number.parseInt(cleaned, 10);
    if (!Number.isFinite(num) || num < MIN_RESIZER_DIMENSION) return;
    const clampedH = clampDim(num);
    if (config.maintainAspect && config.fitMode === "contain" && activeRatio > 0) {
      onChange({
        ...config,
        targetWidth: clampDim(Math.round(clampedH * activeRatio)),
        targetHeight: clampedH,
      });
    } else {
      onChange({ ...config, targetHeight: clampedH });
    }
  };

  const handlePercentInput = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, "");
    setDraftValue(cleaned);
    const num = Number.parseInt(cleaned, 10);
    if (!Number.isFinite(num)) return;
    if (num >= MIN_SCALE_PERCENT && num <= MAX_SCALE_PERCENT) {
      onChange({ ...config, scalePercent: num });
    }
  };

  const commitFieldBlur = (field: "width" | "height" | "percent") => {
    if (field === "percent") {
      const parsed = Number.parseInt(draftValue, 10);
      if (Number.isFinite(parsed)) {
        const clamped = Math.max(
          MIN_SCALE_PERCENT,
          Math.min(MAX_SCALE_PERCENT, parsed),
        );
        onChange({ ...config, scalePercent: clamped });
      }
      setEditingField(null);
      return;
    }

    const parsed = Number.parseInt(draftValue, 10);
    if (Number.isFinite(parsed) && parsed >= MIN_RESIZER_DIMENSION) {
      const clamped = clampDim(parsed);
      if (field === "width") {
        if (config.maintainAspect && config.fitMode === "contain" && activeRatio > 0) {
          onChange({
            ...config,
            targetWidth: clamped,
            targetHeight: clampDim(Math.round(clamped / activeRatio)),
          });
        } else {
          onChange({ ...config, targetWidth: clamped });
        }
      } else {
        if (config.maintainAspect && config.fitMode === "contain" && activeRatio > 0) {
          onChange({
            ...config,
            targetWidth: clampDim(Math.round(clamped * activeRatio)),
            targetHeight: clamped,
          });
        } else {
          onChange({ ...config, targetHeight: clamped });
        }
      }
    }
    setEditingField(null);
  };

  const toggleAspectLock = () => {
    const nextLocked = !config.maintainAspect;
    if (nextLocked) {
      if (!referenceRatio && config.targetHeight > 0) {
        setLockedFallbackRatio(config.targetWidth / config.targetHeight);
      }
      if (referenceRatio && config.fitMode === "contain") {
        onChange({
          ...config,
          maintainAspect: true,
          targetHeight: clampDim(Math.round(config.targetWidth / referenceRatio)),
        });
        return;
      }
    }
    onChange({ ...config, maintainAspect: nextLocked });
  };

  const handleSwapDimensions = () => {
    setEditingField(null);
    const nextW = config.targetHeight;
    const nextH = config.targetWidth;
    if (!referenceRatio && nextH > 0) {
      setLockedFallbackRatio(nextW / nextH);
    }
    onChange({
      ...config,
      targetWidth: nextW,
      targetHeight: nextH,
    });
  };

  const handleMatchSource = () => {
    if (!referenceImage) return;
    setEditingField(null);
    onChange({
      ...config,
      sizingMode: "dimensions",
      targetWidth: clampDim(referenceImage.width),
      targetHeight: clampDim(referenceImage.height),
    });
  };

  const predictedGeometry = referenceImage
    ? computeTargetGeometry(referenceImage.width, referenceImage.height, config)
    : null;

  const targetPixelCount = config.targetWidth * config.targetHeight;
  const exceedsPixelBudget =
    config.sizingMode === "dimensions" &&
    config.fitMode !== "contain" &&
    targetPixelCount > MAX_RESIZER_PIXELS;

  const containTargetMismatch =
    config.sizingMode === "dimensions" &&
    config.fitMode === "contain" &&
    referenceImage !== null &&
    predictedGeometry !== null &&
    (predictedGeometry.canvasW !== config.targetWidth ||
      predictedGeometry.canvasH !== config.targetHeight) &&
    !config.preventUpscaling;

  const filteredPresets =
    presetCategory === "All"
      ? RESIZER_PRESETS
      : RESIZER_PRESETS.filter((p) => p.category === presetCategory);

  const scaleFillPct =
    ((config.scalePercent - MIN_SCALE_PERCENT) /
      (MAX_SCALE_PERCENT - MIN_SCALE_PERCENT)) *
    100;

  return (
    <Card className="border-black/8 bg-white/88 shadow-sm backdrop-blur-md dark:border-white/12 dark:bg-white/[0.04]">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3 pb-3">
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
              "inline-flex min-h-8 items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/60",
              config.sizingMode === "dimensions"
                ? "bg-white text-[#141414] shadow-xs dark:bg-[#1856FF] dark:text-white"
                : "text-[#141414]/65 hover:text-[#141414] dark:text-white/65 dark:hover:text-white",
            )}
          >
            <Ruler className="size-3.5" aria-hidden="true" />
            Pixels
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange({ ...config, sizingMode: "percent" })}
            aria-pressed={config.sizingMode === "percent"}
            className={cn(
              "inline-flex min-h-8 items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/60",
              config.sizingMode === "percent"
                ? "bg-white text-[#141414] shadow-xs dark:bg-[#1856FF] dark:text-white"
                : "text-[#141414]/65 hover:text-[#141414] dark:text-white/65 dark:hover:text-white",
            )}
          >
            <Percent className="size-3.5" aria-hidden="true" />
            Scale %
          </button>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {config.sizingMode === "percent" ? (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="resizer-scale-percent"
                className="text-xs font-medium text-[#141414]/80 dark:text-white/80"
              >
                Proportional scale factor ({MIN_SCALE_PERCENT}%–{MAX_SCALE_PERCENT}%)
              </label>

              <div className="flex items-center gap-1.5">
                <input
                  id="resizer-scale-percent-num"
                  type="text"
                  inputMode="numeric"
                  aria-label="Scale percentage value"
                  aria-invalid={percentInvalid}
                  disabled={disabled}
                  value={percentDisplay}
                  onFocus={() => {
                    setEditingField("percent");
                    setDraftValue(String(config.scalePercent));
                  }}
                  onChange={(e) => handlePercentInput(e.target.value)}
                  onBlur={() => commitFieldBlur("percent")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.currentTarget.blur();
                    }
                  }}
                  className={cn(
                    "w-16 rounded-lg border bg-white px-2 py-1 text-right font-mono text-base sm:text-xs font-semibold text-[#141414] outline-none transition focus-visible:ring-2 focus-visible:ring-[#1856FF]/40 dark:bg-black/30 dark:text-white",
                    percentInvalid
                      ? "border-[#EA2143]"
                      : "border-black/15 focus:border-[#1856FF] dark:border-white/15",
                  )}
                />
                <span className="font-mono text-xs text-[#141414]/60 dark:text-white/60">
                  %
                </span>
              </div>
            </div>

            <div className="py-1">
              <input
                id="resizer-scale-percent"
                type="range"
                min={MIN_SCALE_PERCENT}
                max={MAX_SCALE_PERCENT}
                step={5}
                disabled={disabled}
                value={config.scalePercent}
                aria-valuetext={`${config.scalePercent} percent`}
                onChange={(e) =>
                  onChange({ ...config, scalePercent: Number(e.target.value) })
                }
                style={{
                  background: `linear-gradient(to right, #1856FF ${scaleFillPct}%, rgba(128,128,140,0.22) ${scaleFillPct}%)`,
                }}
                className="h-2 w-full cursor-pointer appearance-none rounded-full accent-[#1856FF] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1856FF] disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>

            {percentInvalid && (
              <p className="text-xs text-[#EA2143]" role="alert">
                Enter a percentage between {MIN_SCALE_PERCENT}% and {MAX_SCALE_PERCENT}%.
              </p>
            )}

            <div className="flex flex-wrap gap-1.5">
              {SCALE_CHIPS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setEditingField(null);
                    onChange({ ...config, scalePercent: pct });
                  }}
                  aria-pressed={config.scalePercent === pct}
                  className={cn(
                    "min-h-8 rounded-full border px-3 py-1 font-mono text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50",
                    config.scalePercent === pct
                      ? "border-[#1856FF] bg-[#1856FF] text-white"
                      : "border-black/12 text-[#141414]/75 hover:border-[#1856FF]/45 dark:border-white/15 dark:text-white/75",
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
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#141414]/65 dark:text-white/65">
                  Dimensions (1–{MAX_RESIZER_DIMENSION.toLocaleString()} px)
                </span>
                <div className="flex items-center gap-1.5">
                  <Badge variant="outline" className="font-mono text-[10px]">
                    Ratio {formatRatioLabel(config.targetWidth, config.targetHeight)}
                  </Badge>
                  {referenceImage && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={handleMatchSource}
                      className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-black/10 px-2 py-0.5 text-[11px] font-medium text-[#141414]/75 transition hover:border-[#1856FF]/40 hover:text-[#1856FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50 disabled:opacity-50 dark:border-white/15 dark:text-white/75"
                    >
                      <RotateCcw className="size-3" aria-hidden="true" />
                      Match source
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
                <div className="min-w-0 space-y-1">
                  <label
                    htmlFor="resizer-width-input"
                    className="block text-xs font-medium text-[#141414]/75 dark:text-white/75"
                  >
                    Width (px)
                  </label>
                  <input
                    id="resizer-width-input"
                    type="text"
                    inputMode="numeric"
                    aria-invalid={widthInvalid}
                    aria-describedby={
                      widthInvalid ? "resizer-dim-error" : undefined
                    }
                    disabled={disabled}
                    value={widthDisplay}
                    onFocus={() => {
                      setEditingField("width");
                      setDraftValue(String(config.targetWidth));
                    }}
                    onChange={(e) => handleWidthInput(e.target.value)}
                    onBlur={() => commitFieldBlur("width")}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    className={cn(
                      "min-h-10 w-full rounded-xl border bg-white px-3 py-2 font-mono text-base sm:text-sm text-[#141414] outline-none transition focus-visible:ring-2 focus-visible:ring-[#1856FF]/35 dark:bg-black/30 dark:text-white",
                      widthInvalid
                        ? "border-[#EA2143]"
                        : "border-black/15 focus:border-[#1856FF] dark:border-white/15",
                    )}
                  />
                </div>

                <div className="flex items-center gap-1 pb-0.5">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={toggleAspectLock}
                    aria-pressed={config.maintainAspect}
                    aria-label={
                      config.maintainAspect
                        ? "Unlock aspect ratio coupling"
                        : "Lock aspect ratio coupling"
                    }
                    title={
                      config.maintainAspect
                        ? "Aspect ratio coupled in Contain mode"
                        : "Independent width and height"
                    }
                    className={cn(
                      "flex size-10 items-center justify-center rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50",
                      config.maintainAspect
                        ? "border-[#1856FF] bg-[#1856FF]/10 text-[#1856FF] dark:bg-[#1856FF]/20 dark:text-[#9cb9ff]"
                        : "border-black/12 text-[#141414]/60 hover:border-[#1856FF]/35 dark:border-white/15 dark:text-white/60",
                    )}
                  >
                    {config.maintainAspect ? (
                      <Link2 className="size-4" aria-hidden="true" />
                    ) : (
                      <Link2Off className="size-4" aria-hidden="true" />
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={handleSwapDimensions}
                    aria-label="Swap width and height"
                    title="Swap width and height"
                    className="flex size-10 items-center justify-center rounded-xl border border-black/12 text-[#141414]/65 transition hover:border-[#1856FF]/40 hover:text-[#1856FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50 disabled:opacity-50 dark:border-white/15 dark:text-white/65"
                  >
                    <ArrowLeftRight className="size-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="min-w-0 space-y-1">
                  <label
                    htmlFor="resizer-height-input"
                    className="block text-xs font-medium text-[#141414]/75 dark:text-white/75"
                  >
                    Height (px)
                  </label>
                  <input
                    id="resizer-height-input"
                    type="text"
                    inputMode="numeric"
                    aria-invalid={heightInvalid}
                    aria-describedby={
                      heightInvalid ? "resizer-dim-error" : undefined
                    }
                    disabled={disabled}
                    value={heightDisplay}
                    onFocus={() => {
                      setEditingField("height");
                      setDraftValue(String(config.targetHeight));
                    }}
                    onChange={(e) => handleHeightInput(e.target.value)}
                    onBlur={() => commitFieldBlur("height")}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    className={cn(
                      "min-h-10 w-full rounded-xl border bg-white px-3 py-2 font-mono text-base sm:text-sm text-[#141414] outline-none transition focus-visible:ring-2 focus-visible:ring-[#1856FF]/35 dark:bg-black/30 dark:text-white",
                      heightInvalid
                        ? "border-[#EA2143]"
                        : "border-black/15 focus:border-[#1856FF] dark:border-white/15",
                    )}
                  />
                </div>
              </div>

              {(widthInvalid || heightInvalid) && (
                <p id="resizer-dim-error" className="text-xs text-[#EA2143]" role="alert">
                  Dimensions must be between {MIN_RESIZER_DIMENSION} and{" "}
                  {MAX_RESIZER_DIMENSION.toLocaleString()} pixels.
                </p>
              )}

              {exceedsPixelBudget && (
                <p className="text-xs text-amber-600 dark:text-amber-400" role="alert">
                  {config.targetWidth}×{config.targetHeight} exceeds the{" "}
                  {Math.round(MAX_RESIZER_PIXELS / 1_000_000)} MP browser memory
                  limit — lower dimensions or switch to Contain.
                </p>
              )}
            </div>

            {/* Social / Web Presets with category pills */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#141414]/65 dark:text-white/65">
                  Quick presets
                </p>
                <div
                  role="group"
                  aria-label="Filter presets by category"
                  className="flex flex-wrap gap-1"
                >
                  {RESIZER_PRESET_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      disabled={disabled}
                      aria-pressed={presetCategory === cat}
                      onClick={() => setPresetCategory(cat)}
                      className={cn(
                        "min-h-7 rounded-lg px-2 py-0.5 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50",
                        presetCategory === cat
                          ? "bg-[#1856FF]/12 text-[#1856FF] dark:bg-[#1856FF]/25 dark:text-[#9cb9ff]"
                          : "text-[#141414]/60 hover:text-[#141414] dark:text-white/55 dark:hover:text-white",
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {filteredPresets.map((preset) => {
                  const active =
                    config.targetWidth === preset.width &&
                    config.targetHeight === preset.height;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={disabled}
                      aria-pressed={active}
                      onClick={() => {
                        setEditingField(null);
                        onChange({
                          ...config,
                          targetWidth: preset.width,
                          targetHeight: preset.height,
                        });
                      }}
                      className={cn(
                        "min-h-8 rounded-full border px-3 py-1 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50",
                        active
                          ? "border-[#1856FF] bg-[#1856FF] text-white"
                          : "border-black/12 text-[#141414]/75 hover:border-[#1856FF]/45 dark:border-white/15 dark:text-white/75",
                      )}
                    >
                      {preset.label}{" "}
                      <span className="font-mono opacity-80">
                        {preset.width}×{preset.height}
                      </span>
                    </button>
                  );
                })}
              </div>

              {containTargetMismatch && predictedGeometry && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1856FF]/20 bg-[#1856FF]/6 px-3 py-2 text-[11px] text-[#141414]/80 dark:border-[#1856FF]/30 dark:text-white/80">
                  <span>
                    <Sparkles
                      className="mr-1 inline size-3 text-[#1856FF]"
                      aria-hidden="true"
                    />
                    Contain outputs{" "}
                    <strong className="font-mono">
                      {predictedGeometry.canvasW}×{predictedGeometry.canvasH}
                    </strong>{" "}
                    to keep aspect. Need exact{" "}
                    <strong className="font-mono">
                      {config.targetWidth}×{config.targetHeight}
                    </strong>
                    ?
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onChange({ ...config, fitMode: "cover" })}
                      className="rounded-md bg-white px-2 py-0.5 font-semibold text-[#1856FF] shadow-xs hover:bg-[#1856FF] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:bg-white/10 dark:text-[#9cb9ff]"
                    >
                      Cover
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onChange({ ...config, fitMode: "pad" })}
                      className="rounded-md bg-white px-2 py-0.5 font-semibold text-[#1856FF] shadow-xs hover:bg-[#1856FF] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:bg-white/10 dark:text-[#9cb9ff]"
                    >
                      Pad
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Fit mode */}
            <fieldset disabled={disabled} className="space-y-2">
              <legend className="text-xs font-medium text-[#141414]/65 dark:text-white/65">
                Fit &amp; crop strategy
              </legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {FIT_MODES.map((fm) => {
                  const active = config.fitMode === fm.id;
                  return (
                    <button
                      key={fm.id}
                      type="button"
                      onClick={() => onChange({ ...config, fitMode: fm.id })}
                      aria-pressed={active}
                      className={cn(
                        "flex min-h-12 items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50",
                        active
                          ? "border-[#1856FF] bg-[#1856FF]/8 dark:bg-[#1856FF]/18"
                          : "border-black/10 hover:border-[#1856FF]/35 dark:border-white/12 dark:hover:border-white/25",
                      )}
                    >
                      <div className="mt-0.5">
                        <FitModeDiagram mode={fm.id} active={active} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#141414] dark:text-white">
                          {fm.label}
                        </p>
                        <p className="text-[11px] text-[#141414]/60 dark:text-white/60">
                          {fm.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* 9-point Crop Anchor for Cover crop */}
            {config.fitMode === "cover" && (
              <fieldset
                disabled={disabled}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/8 bg-black/[0.02] px-3 py-2.5 dark:border-white/10 dark:bg-white/[0.02]"
              >
                <div>
                  <legend className="text-xs font-semibold text-[#141414]/80 dark:text-white/80">
                    Focal crop anchor
                  </legend>
                  <p className="text-[11px] text-[#141414]/55 dark:text-white/55">
                    Choose which area stays framed when edges crop
                  </p>
                </div>
                <div
                  className="grid grid-cols-3 gap-1 rounded-lg border border-black/10 bg-white p-1 dark:border-white/15 dark:bg-black/30"
                  role="group"
                  aria-label="Focal crop position"
                >
                  {CROP_ANCHORS.map((anchor) => {
                    const selected = config.cropAnchor === anchor.id;
                    return (
                      <button
                        key={anchor.id}
                        type="button"
                        onClick={() =>
                          onChange({ ...config, cropAnchor: anchor.id })
                        }
                        aria-label={`Anchor crop ${anchor.label}`}
                        aria-pressed={selected}
                        title={anchor.label}
                        className={cn(
                          "flex size-6 items-center justify-center rounded transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                          selected
                            ? "bg-[#1856FF] text-white"
                            : "bg-black/5 hover:bg-[#1856FF]/20 dark:bg-white/10",
                        )}
                      >
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            selected
                              ? "bg-white"
                              : "bg-[#3A344E]/60 dark:bg-white/60",
                          )}
                        />
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {/* Pad studio background options */}
            {config.fitMode === "pad" && (
              <fieldset
                disabled={disabled}
                className="space-y-2.5 rounded-xl border border-black/8 bg-black/[0.02] p-3 dark:border-white/10 dark:bg-white/[0.02]"
              >
                <legend className="text-xs font-semibold text-[#141414]/80 dark:text-white/80">
                  Pad studio backdrop
                </legend>
                <div className="flex flex-wrap gap-2">
                  {PAD_BACKGROUNDS.map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() =>
                        onChange({ ...config, padBackground: bg.id })
                      }
                      aria-pressed={config.padBackground === bg.id}
                      className={cn(
                        "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50",
                        config.padBackground === bg.id
                          ? "border-[#1856FF] bg-[#1856FF] text-white"
                          : "border-black/12 text-[#141414]/75 hover:border-[#1856FF]/40 dark:border-white/15 dark:text-white/75",
                      )}
                    >
                      {bg.id === "custom" ? (
                        <span
                          aria-hidden="true"
                          style={{
                            backgroundColor: normalizeHexColor(
                              config.padCustomColor,
                            ),
                          }}
                          className="size-3 rounded-full border border-black/20"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className={cn("size-3 rounded-full", bg.swatchClass)}
                        />
                      )}
                      {bg.label}
                    </button>
                  ))}
                </div>

                {config.padBackground === "custom" && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <label
                      htmlFor="resizer-pad-custom-color"
                      className="text-xs text-[#141414]/75 dark:text-white/75"
                    >
                      Pick backdrop color:
                    </label>
                    <input
                      id="resizer-pad-custom-color"
                      type="color"
                      disabled={disabled}
                      value={normalizeHexColor(config.padCustomColor)}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          padCustomColor: e.target.value,
                        })
                      }
                      className="h-8 w-11 cursor-pointer rounded-lg border border-black/15 bg-transparent p-0.5 dark:border-white/15"
                    />
                    <span className="font-mono text-xs text-[#141414]/70 dark:text-white/70">
                      {normalizeHexColor(config.padCustomColor)}
                    </span>
                  </div>
                )}
              </fieldset>
            )}
          </>
        )}

        {/* Live Predicted Output Readout */}
        {referenceImage && predictedGeometry && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/8 bg-black/[0.025] px-3 py-2 text-xs dark:border-white/10 dark:bg-white/[0.03]">
            <span className="truncate text-[#141414]/70 dark:text-white/70">
              Preview target ({referenceImage.name}):
            </span>
            <span className="font-mono font-semibold text-[#141414] dark:text-white">
              {referenceImage.width}×{referenceImage.height} →{" "}
              <span className="text-[#1856FF] dark:text-[#9cb9ff]">
                {predictedGeometry.canvasW}×{predictedGeometry.canvasH} px
              </span>
            </span>
          </div>
        )}

        {/* Prevent upscaling */}
        <label
          htmlFor="resizer-no-upscale"
          className="flex min-h-8 cursor-pointer items-center gap-2.5 text-xs text-[#141414]/80 dark:text-white/80"
        >
          <input
            id="resizer-no-upscale"
            type="checkbox"
            disabled={disabled}
            checked={config.preventUpscaling}
            onChange={(e) =>
              onChange({ ...config, preventUpscaling: e.target.checked })
            }
            className="size-4 shrink-0 rounded border-black/25 accent-[#1856FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1856FF]"
          />
          <span>
            Prevent upscaling images above their original resolution
          </span>
        </label>
      </CardContent>
    </Card>
  );
}
