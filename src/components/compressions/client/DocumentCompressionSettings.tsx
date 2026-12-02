"use client";

import type React from "react";
import { useRef } from "react";
import {
  ChevronDown,
  Flame,
  Gauge,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Field, inputClass } from "@/components/image/batch-compressor/Field";
import {
  DOCUMENT_MODE_PRESETS,
  IMAGE_DIMENSION_OPTIONS,
} from "@/const/documentCompressor.const";
import type {
  DocumentCompressionMode,
  DocumentCompressionOptions,
  DocumentMaxImageDimension,
  DocumentOutputConfig,
} from "@/types/documentCompressor.types";
import { cn } from "@/lib/utils";

const MODE_ORDER: readonly DocumentCompressionMode[] = [
  "lossless",
  "balanced",
  "maximum",
];

const MODE_ICONS = {
  lossless: ShieldCheck,
  balanced: Gauge,
  maximum: Flame,
} as const;

interface DocumentCompressionSettingsProps {
  options: DocumentCompressionOptions;
  outputConfig: DocumentOutputConfig;
  disabled: boolean;
  onModeChange: (mode: DocumentCompressionMode) => void;
  onOptionsChange: (partial: Partial<DocumentCompressionOptions>) => void;
  onOutputConfigChange: (partial: Partial<DocumentOutputConfig>) => void;
}

export function DocumentCompressionSettings({
  options,
  outputConfig,
  disabled,
  onModeChange,
  onOptionsChange,
  onOutputConfigChange,
}: DocumentCompressionSettingsProps) {
  const isLossless = options.mode === "lossless";
  const radioRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleRadioKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    if (disabled) return;
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIdx = (idx + 1) % MODE_ORDER.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIdx = (idx - 1 + MODE_ORDER.length) % MODE_ORDER.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = MODE_ORDER.length - 1;
    }
    if (nextIdx === null) return;
    e.preventDefault();
    onModeChange(MODE_ORDER[nextIdx]!);
    radioRefs.current[nextIdx]?.focus();
  };

  return (
    <Card className="mb-6 border-black/6 dark:border-white/10">
      <CardContent className="space-y-5 p-6">
        {/* ── Primary mode selector ──────────────────────────────────────── */}
        <fieldset disabled={disabled} className="space-y-3">
          <legend className="text-sm font-semibold text-[#141414] dark:text-white">
            Compression mode
          </legend>
          <p
            id="doc-mode-hint"
            className="font-mono text-[11px] text-[#3A344E]/80 dark:text-white/65"
          >
            Format-aware · preserves editable text &amp; structure
          </p>

          <div
            role="radiogroup"
            aria-label="Document compression mode"
            aria-describedby="doc-mode-hint"
            className="grid gap-3 md:grid-cols-3"
          >
            {MODE_ORDER.map((modeId, idx) => {
              const preset = DOCUMENT_MODE_PRESETS[modeId];
              const Icon = MODE_ICONS[modeId];
              const selected = options.mode === modeId;
              return (
                <button
                  key={modeId}
                  ref={(el) => {
                    radioRefs.current[idx] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  tabIndex={selected ? 0 : -1}
                  disabled={disabled}
                  onClick={() => onModeChange(modeId)}
                  onKeyDown={(e) => handleRadioKeyDown(e, idx)}
                  className={cn(
                    "group flex min-h-24 flex-col items-start rounded-2xl border p-4 text-left transition-all",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0c0b10]",
                    selected
                      ? "border-[#1856FF] bg-[#1856FF]/8 shadow-[0_8px_24px_-12px_rgba(24,86,255,0.45)] dark:bg-[#1856FF]/16"
                      : "border-black/8 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] hover:border-[#1856FF]/35 dark:border-white/10 dark:bg-white/[0.03]",
                    disabled && "cursor-not-allowed opacity-60",
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-bold text-[#141414] dark:text-white">
                      <Icon
                        className={cn(
                          "size-4",
                          selected
                            ? "text-[#1856FF] dark:text-[#a5c4ff]"
                            : "text-[#3A344E]/75 dark:text-white/65",
                        )}
                        aria-hidden="true"
                      />
                      {preset.label}
                    </span>
                    <Badge
                      variant={
                        modeId === "lossless"
                          ? "success"
                          : selected
                            ? "default"
                            : "secondary"
                      }
                      className={cn(
                        "font-mono text-[10px]",
                        modeId === "lossless" &&
                          "text-[#046c39] dark:text-[#8ef0c0]",
                      )}
                    >
                      {preset.badge}
                    </Badge>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#141414]/70 dark:text-white/65">
                    {preset.summary}
                  </p>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* ── Quick Metadata Toggle & Format Behavior Note ───────────────── */}
        <div className="flex flex-col gap-4 rounded-2xl border border-black/6 bg-black/[0.02] p-4 dark:border-white/10 dark:bg-white/[0.03] sm:flex-row sm:items-center sm:justify-between">
          <label
            htmlFor="doc-strip-metadata"
            className={cn(
              "flex items-start gap-3 text-sm",
              disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
            )}
          >
            <input
              id="doc-strip-metadata"
              type="checkbox"
              checked={options.stripMetadata}
              disabled={disabled}
              onChange={(e) =>
                onOptionsChange({ stripMetadata: e.target.checked })
              }
              className="mt-0.5 size-4 shrink-0 rounded border-black/25 accent-[#1856FF]"
            />
            <span>
              <span className="block font-semibold text-[#141414] dark:text-white">
                Strip non-essential metadata &amp; preview thumbnails
              </span>
              <span className="block text-xs text-[#141414]/65 dark:text-white/60">
                Removes author, producer, XMP packets, and embedded page/file
                thumbnails where safe without affecting document content.
              </span>
            </span>
          </label>

          <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#07CA6B]/30 bg-[#07CA6B]/12 px-3 py-1 text-xs font-medium text-[#046c39] dark:text-[#8ef0c0]">
            <Lock className="size-3.5" aria-hidden="true" />
            Text, links &amp; formulas preserved
          </div>
        </div>

        {/* ── Progressive Disclosure: Advanced Format Controls ───────────── */}
        <details className="group rounded-2xl border border-black/8 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] px-4 py-3 dark:border-white/10 dark:bg-white/[0.02]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-[#141414] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:text-white [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="flex items-center gap-2">
                <SlidersHorizontal
                  className="size-4 shrink-0 text-[#1856FF]"
                  aria-hidden="true"
                />
                <span>Advanced format &amp; output controls</span>
              </span>
              <span className="font-mono text-[11px] font-normal text-[#141414]/65 dark:text-white/60">
                {isLossless
                  ? "Lossless structural + PNG/SVG only"
                  : `Quality ${options.imageQuality}% · ${
                      options.maxImageDimension === 0
                        ? "Original px"
                        : `Max ${options.maxImageDimension}px`
                    }`}
              </span>
            </span>
            <ChevronDown
              className="size-4 shrink-0 text-[#3A344E]/75 transition-transform duration-200 group-open:rotate-180 dark:text-white/65"
              aria-hidden="true"
            />
          </summary>

          <div className="mt-4 space-y-5 border-t border-black/6 pt-4 dark:border-white/10">
            <div className="grid gap-6 md:grid-cols-2">
              <Field
                label={`Embedded image quality — ${
                  isLossless ? "Lossless (disabled)" : `${options.imageQuality}%`
                }`}
                hint={
                  isLossless
                    ? "Disabled in Lossless mode so embedded JPEG pixels remain untouched."
                    : "Applies to JPEG photos and large raster streams inside PDF, DOCX, PPTX, XLSX, and ODF."
                }
                htmlFor="doc-image-quality"
                hintId="doc-image-quality-hint"
              >
                <div className="pt-2">
                  <input
                    id="doc-image-quality"
                    type="range"
                    min={40}
                    max={95}
                    step={1}
                    disabled={disabled || isLossless}
                    value={options.imageQuality}
                    aria-describedby="doc-image-quality-hint"
                    onChange={(e) =>
                      onOptionsChange({
                        imageQuality: Number(e.target.value),
                      })
                    }
                    className="h-2 w-full cursor-pointer accent-[#1856FF] disabled:cursor-not-allowed disabled:opacity-50"
                  />
                  <div className="mt-1.5 flex justify-between font-mono text-[10px] text-[#141414]/65 dark:text-white/60">
                    <span>40% smaller</span>
                    <span>76% balanced</span>
                    <span>95% near-lossless</span>
                  </div>
                </div>
              </Field>

              <Field
                label="Max embedded image dimension"
                hint={
                  isLossless
                    ? "Disabled in Lossless mode (original pixel dimensions preserved)."
                    : "Downsamples oversized photos while never upscaling smaller graphics or screenshots."
                }
                htmlFor="doc-max-dimension"
                hintId="doc-max-dimension-hint"
              >
                <select
                  id="doc-max-dimension"
                  disabled={disabled || isLossless}
                  value={options.maxImageDimension}
                  aria-describedby="doc-max-dimension-hint"
                  onChange={(e) =>
                    onOptionsChange({
                      maxImageDimension: Number(
                        e.target.value,
                      ) as DocumentMaxImageDimension,
                    })
                  }
                  className={cn(
                    inputClass,
                    "bg-white text-[#141414] dark:bg-[#15131f] dark:text-white",
                    (disabled || isLossless) && "cursor-not-allowed opacity-55",
                  )}
                >
                  {IMAGE_DIMENSION_OPTIONS.map((opt) => (
                    <option
                      key={opt.value}
                      value={opt.value}
                      className="bg-white text-[#141414] dark:bg-[#15131f] dark:text-white"
                    >
                      {opt.label} — {opt.hint}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            {/* PDF-specific lossless controls */}
            <div className="grid gap-4 rounded-xl border border-black/6 bg-black/[0.02] p-4 dark:border-white/10 dark:bg-white/[0.02] sm:grid-cols-2">
              <label
                htmlFor="doc-pdf-object-streams"
                className={cn(
                  "flex items-start gap-2.5 text-xs",
                  disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
                )}
              >
                <input
                  id="doc-pdf-object-streams"
                  type="checkbox"
                  checked={options.pdfUseObjectStreams}
                  disabled={disabled}
                  onChange={(e) =>
                    onOptionsChange({ pdfUseObjectStreams: e.target.checked })
                  }
                  className="mt-0.5 size-4 rounded border-black/25 accent-[#1856FF]"
                />
                <span>
                  <strong className="block font-semibold text-[#141414] dark:text-white">
                    PDF 1.5+ Object Streams
                  </strong>
                  <span className="text-[#141414]/65 dark:text-white/60">
                    Packs indirect PDF dictionaries &amp; xref tables into
                    compressed streams (automatically skipped for PDF/A-1).
                  </span>
                </span>
              </label>

              <label
                htmlFor="doc-pdf-flate9"
                className={cn(
                  "flex items-start gap-2.5 text-xs",
                  disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
                )}
              >
                <input
                  id="doc-pdf-flate9"
                  type="checkbox"
                  checked={options.pdfRecompressStreams}
                  disabled={disabled}
                  onChange={(e) =>
                    onOptionsChange({ pdfRecompressStreams: e.target.checked })
                  }
                  className="mt-0.5 size-4 rounded border-black/25 accent-[#1856FF]"
                />
                <span>
                  <strong className="block font-semibold text-[#141414] dark:text-white">
                    Level-9 Flate stream optimization
                  </strong>
                  <span className="text-[#141414]/65 dark:text-white/60">
                    Re-deflates uncompressed or low-compression PDF content &amp;
                    font streams losslessly.
                  </span>
                </span>
              </label>
            </div>

            {/* Output naming & ZIP structure */}
            <div className="grid gap-6 md:grid-cols-2">
              <Field
                label="Output filename suffix"
                hint="Appended before extension when file shrinks (e.g. report-compressed.pdf)"
                htmlFor="doc-output-suffix"
                hintId="doc-output-suffix-hint"
              >
                <input
                  id="doc-output-suffix"
                  type="text"
                  value={outputConfig.filenameSuffix}
                  disabled={disabled}
                  maxLength={32}
                  aria-describedby="doc-output-suffix-hint"
                  onChange={(e) =>
                    onOutputConfigChange({ filenameSuffix: e.target.value })
                  }
                  className={inputClass}
                />
              </Field>

              <div className="flex flex-col justify-center gap-3">
                <label
                  htmlFor="doc-zip-grouping"
                  className={cn(
                    "flex items-start gap-2.5 text-sm",
                    disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
                  )}
                >
                  <input
                    id="doc-zip-grouping"
                    type="checkbox"
                    checked={outputConfig.zipFolderGrouping}
                    disabled={disabled}
                    onChange={(e) =>
                      onOutputConfigChange({
                        zipFolderGrouping: e.target.checked,
                      })
                    }
                    className="mt-0.5 size-4 rounded border-black/25 accent-[#1856FF]"
                  />
                  <span>
                    <span className="block font-semibold text-[#141414] dark:text-white">
                      Split large ZIP into batch sub-folders
                    </span>
                    <span className="block text-xs text-[#141414]/65 dark:text-white/60">
                      Organizes multi-file ZIP exports into batch-1/, batch-2/
                      sub-folders.
                    </span>
                  </span>
                </label>

                {outputConfig.zipFolderGrouping && (
                  <div className="flex items-center gap-3 pl-6.5">
                    <label
                      htmlFor="doc-zip-batch-size"
                      className="text-xs font-medium text-[#141414]/75 dark:text-white/70"
                    >
                      Docs per folder
                    </label>
                    <input
                      id="doc-zip-batch-size"
                      type="number"
                      min={1}
                      max={100}
                      disabled={disabled}
                      value={outputConfig.batchSize}
                      onChange={(e) => {
                        const val = Number.parseInt(e.target.value, 10);
                        onOutputConfigChange({
                          batchSize: Number.isFinite(val)
                            ? Math.max(1, Math.min(100, val))
                            : 25,
                        });
                      }}
                      className={cn(inputClass, "w-24 py-1 text-xs")}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}
