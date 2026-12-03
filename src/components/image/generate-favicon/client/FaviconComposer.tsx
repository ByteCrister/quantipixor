"use client";

import type React from "react";
import { useCallback, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Crosshair,
  ImageIcon,
  Info,
  Maximize,
  Minimize,
  RefreshCw,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatBytes } from "@/utils/image/shared/formatBytes";
import {
  DEFAULT_FAVICON_DESIGN,
  normalizeHexColor,
  type FaviconBackgroundMode,
  type FaviconDesignSettings,
  type FaviconFitMode,
  type FaviconShape,
  type FaviconSharpenMode,
} from "@/utils/image/favicons/faviconPipeline";

export type StageBackdrop = "checkerboard" | "light" | "dark";

export interface LoadedSourceMeta {
  name: string;
  sizeBytes: number;
  width: number;
  height: number;
  canonicalMime: string;
  isSvg: boolean;
  isAnimated: boolean;
}

interface FaviconComposerProps {
  previewUrl: string;
  sourceMeta: LoadedSourceMeta;
  design: FaviconDesignSettings;
  onDesignChange: React.Dispatch<React.SetStateAction<FaviconDesignSettings>>;
  onReplaceFile: () => void;
  onClearFile: () => void;
  disabled?: boolean;
}

const SHAPE_OPTIONS: ReadonlyArray<{ id: FaviconShape; label: string }> = [
  { id: "square", label: "Square" },
  { id: "rounded", label: "Rounded" },
  { id: "squircle", label: "Squircle" },
  { id: "circle", label: "Circle" },
];

const SHARPEN_OPTIONS: ReadonlyArray<{ id: FaviconSharpenMode; label: string }> = [
  { id: "off", label: "Off" },
  { id: "subtle", label: "Subtle" },
  { id: "crisp", label: "Crisp" },
];

const BG_SWATCHES = ["#ffffff", "#0f172a", "#1856ff", "#f4f6fb", "#000000"] as const;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function getClipStyle(shape: FaviconShape): React.CSSProperties {
  switch (shape) {
    case "circle":
      return { borderRadius: "50%" };
    case "rounded":
      return { borderRadius: "18%" };
    case "squircle":
      return { borderRadius: "24%" };
    default:
      return { borderRadius: "0%" };
  }
}

function shortFormatLabel(mime: string, isSvg: boolean): string {
  if (isSvg) return "SVG";
  const part = mime.split(";")[0]?.split("/")[1]?.toUpperCase() ?? "IMAGE";
  return part === "X-ICON" ? "ICO" : part;
}

export function FaviconComposer({
  previewUrl,
  sourceMeta,
  design,
  onDesignChange,
  onReplaceFile,
  onClearFile,
  disabled = false,
}: FaviconComposerProps) {
  const zoomId = useId();
  const paddingId = useId();
  const bgColorId = useId();
  const bgHexId = useId();
  const iosBgCheckboxId = useId();
  const iosBgColorId = useId();

  const [stageBackdrop, setStageBackdrop] = useState<StageBackdrop>("checkerboard");
  const [isDraggingStage, setIsDraggingStage] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{
    x: number;
    y: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const pinchStartRef = useRef<{ distance: number; zoom: number } | null>(null);

  // Compute exact percentage positioning mirroring composeMasterIconImageData
  const imageLayout = useMemo(() => {
    const srcW = Math.max(1, sourceMeta.width);
    const srcH = Math.max(1, sourceMeta.height);
    const ratio = srcW / srcH;
    const innerPct = Math.max(1, 100 - 2 * design.paddingPercent);

    let baseW: number;
    let baseH: number;
    if (design.fitMode === "cover") {
      if (ratio >= 1) {
        baseW = innerPct * ratio;
        baseH = innerPct;
      } else {
        baseW = innerPct;
        baseH = innerPct / ratio;
      }
    } else {
      if (ratio >= 1) {
        baseW = innerPct;
        baseH = innerPct / ratio;
      } else {
        baseW = innerPct * ratio;
        baseH = innerPct;
      }
    }

    const renderW = baseW * design.zoom;
    const renderH = baseH * design.zoom;
    const left = 50 + design.offsetX - renderW / 2;
    const top = 50 + design.offsetY - renderH / 2;

    return {
      width: `${renderW}%`,
      height: `${renderH}%`,
      left: `${left}%`,
      top: `${top}%`,
    };
  }, [
    sourceMeta.width,
    sourceMeta.height,
    design.paddingPercent,
    design.fitMode,
    design.zoom,
    design.offsetX,
    design.offsetY,
  ]);

  const updateDesign = useCallback(
    (updater: (prev: FaviconDesignSettings) => FaviconDesignSettings) => {
      onDesignChange((prev) => updater(prev));
    },
    [onDesignChange],
  );

  const onWheel: React.WheelEventHandler<HTMLDivElement> = (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const delta = event.deltaY < 0 ? 0.12 : -0.12;
    updateDesign((prev) => ({
      ...prev,
      zoom: Number(clamp(prev.zoom + delta, 1, 4).toFixed(2)),
    }));
  };

  const onPointerDown: React.PointerEventHandler<HTMLDivElement> = (event) => {
    if (disabled) return;
    const stage = stageRef.current;
    if (!stage) return;
    stage.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size === 1) {
      setIsDraggingStage(true);
      dragStartRef.current = {
        x: event.clientX,
        y: event.clientY,
        offsetX: design.offsetX,
        offsetY: design.offsetY,
      };
      pinchStartRef.current = null;
      return;
    }

    if (pointersRef.current.size === 2) {
      const [first, second] = Array.from(pointersRef.current.values());
      pinchStartRef.current = {
        distance: distance(first!, second!),
        zoom: design.zoom,
      };
      dragStartRef.current = null;
    }
  };

  const onPointerMove: React.PointerEventHandler<HTMLDivElement> = (event) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    const stage = stageRef.current;
    if (!stage) return;

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const [first, second] = Array.from(pointersRef.current.values());
      const nextDistance = distance(first!, second!);
      const pinchStart = pinchStartRef.current;
      const ratio = nextDistance / Math.max(1, pinchStart.distance);
      updateDesign((prev) => ({
        ...prev,
        zoom: Number(clamp(pinchStart.zoom * ratio, 1, 4).toFixed(2)),
      }));
      return;
    }

    const dragStart = dragStartRef.current;
    if (!dragStart) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dxPct = ((event.clientX - dragStart.x) / rect.width) * 100;
    const dyPct = ((event.clientY - dragStart.y) / rect.height) * 100;

    updateDesign((prev) => ({
      ...prev,
      offsetX: Number(clamp(dragStart.offsetX + dxPct, -90, 90).toFixed(1)),
      offsetY: Number(clamp(dragStart.offsetY + dyPct, -90, 90).toFixed(1)),
    }));
  };

  const onPointerUp: React.PointerEventHandler<HTMLDivElement> = (event) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchStartRef.current = null;
    if (pointersRef.current.size === 1) {
      const [remaining] = Array.from(pointersRef.current.values());
      dragStartRef.current = {
        x: remaining!.x,
        y: remaining!.y,
        offsetX: design.offsetX,
        offsetY: design.offsetY,
      };
      return;
    }
    if (pointersRef.current.size === 0) {
      dragStartRef.current = null;
      setIsDraggingStage(false);
    }
  };

  const onStageKeyDown: React.KeyboardEventHandler<HTMLDivElement> = (event) => {
    const step = event.shiftKey ? 5 : 1.5;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      updateDesign((prev) => ({
        ...prev,
        offsetX: Number(clamp(prev.offsetX - step, -90, 90).toFixed(1)),
      }));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      updateDesign((prev) => ({
        ...prev,
        offsetX: Number(clamp(prev.offsetX + step, -90, 90).toFixed(1)),
      }));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      updateDesign((prev) => ({
        ...prev,
        offsetY: Number(clamp(prev.offsetY - step, -90, 90).toFixed(1)),
      }));
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      updateDesign((prev) => ({
        ...prev,
        offsetY: Number(clamp(prev.offsetY + step, -90, 90).toFixed(1)),
      }));
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      updateDesign((prev) => ({
        ...prev,
        zoom: Number(clamp(prev.zoom + 0.1, 1, 4).toFixed(2)),
      }));
    } else if (event.key === "-") {
      event.preventDefault();
      updateDesign((prev) => ({
        ...prev,
        zoom: Number(clamp(prev.zoom - 0.1, 1, 4).toFixed(2)),
      }));
    }
  };

  const backdropClass =
    stageBackdrop === "checkerboard"
      ? "bg-[repeating-conic-gradient(#e4e4e7_0%_25%,#ffffff_0%_50%)] bg-size-[16px_16px] dark:bg-[repeating-conic-gradient(#27272a_0%_25%,#18181b_0%_50%)]"
      : stageBackdrop === "light"
        ? "bg-white"
        : "bg-[#121218]";

  const isSmallSource = Math.min(sourceMeta.width, sourceMeta.height) < 180;
  const isModerateSource =
    !isSmallSource && Math.min(sourceMeta.width, sourceMeta.height) < 512;
  const isNonSquare =
    Math.abs(sourceMeta.width - sourceMeta.height) >
    Math.max(sourceMeta.width, sourceMeta.height) * 0.05;

  const showIosBackgroundControls =
    design.backgroundMode === "transparent" || design.shape !== "square";

  return (
    <Card className="border-black/8 dark:border-white/12">
      <CardContent className="space-y-5 p-4 sm:p-6">
        {/* Source summary + replace/clear bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1856FF]/15 bg-[#1856FF]/5 px-3.5 py-2.5 dark:border-[#1856FF]/25">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#1856FF]/12 text-[#1856FF]">
              <ImageIcon className="size-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate font-mono text-xs font-semibold text-[#141414] dark:text-white">
                {sourceMeta.name}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#3A344E]/80 dark:text-white/65">
                <Badge variant="secondary" className="px-1.5 py-0 font-mono text-[10px]">
                  {shortFormatLabel(sourceMeta.canonicalMime, sourceMeta.isSvg)}
                </Badge>
                <span className="font-mono">
                  {sourceMeta.width}×{sourceMeta.height} px
                </span>
                <span>·</span>
                <span>{formatBytes(sourceMeta.sizeBytes)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={onReplaceFile}
            >
              <Upload className="size-3.5" aria-hidden="true" />
              Replace
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={onClearFile}
              aria-label="Clear uploaded image"
              className="text-[#EA2143] hover:bg-[#EA2143]/10 hover:text-[#EA2143]"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Clear
            </Button>
          </div>
        </div>

        {/* Source diagnostics */}
        {sourceMeta.isAnimated && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-[#1856FF]/20 bg-[#1856FF]/6 px-3 py-2 text-xs text-[#141414]/80 dark:text-white/80"
          >
            <Info className="mt-0.5 size-4 shrink-0 text-[#1856FF]" aria-hidden="true" />
            <span>
              Animated image detected — favicons are static icons, so frame 1 is used.
            </span>
          </div>
        )}

        {!sourceMeta.isSvg && (isSmallSource || isModerateSource) && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-[#E89558]/35 bg-[#E89558]/10 px-3 py-2 text-xs text-[#141414]/85 dark:text-white/85"
          >
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0 text-[#b45309] dark:text-[#fcd9a6]"
              aria-hidden="true"
            />
            <span>
              {isSmallSource
                ? `Source is ${sourceMeta.width}×${sourceMeta.height} px. Icons larger than ${Math.min(sourceMeta.width, sourceMeta.height)} px (such as 180px Apple Touch & 512px PWA) will be upscaled and may look soft — upload ≥512 px or SVG for sharpest results.`
                : `Source is ${sourceMeta.width}×${sourceMeta.height} px. Small browser icons (16–128 px) will be razor-sharp; 512px PWA splash icons will upscale slightly.`}
            </span>
          </div>
        )}

        {isNonSquare && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-black/8 bg-black/[0.025] px-3 py-2 text-xs text-[#141414]/80 dark:border-white/10 dark:bg-white/[0.03] dark:text-white/75">
            <span>
              Non-square image ({sourceMeta.width}×{sourceMeta.height}). Using{" "}
              <strong className="font-semibold">
                {design.fitMode === "contain" ? "Contain (full logo)" : "Cover (fill square)"}
              </strong>
              .
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                updateDesign((prev) => ({
                  ...prev,
                  fitMode: prev.fitMode === "contain" ? "cover" : "contain",
                  offsetX: 0,
                  offsetY: 0,
                  zoom: 1,
                }))
              }
              className="shrink-0 font-semibold text-[#1856FF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]"
            >
              Switch to {design.fitMode === "contain" ? "Cover" : "Contain"}
            </button>
          </div>
        )}

        {/* Interactive Square Composer Stage */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#141414] dark:text-white">
              Icon framing &amp; canvas
            </h2>
            <div
              role="group"
              aria-label="Editor backdrop"
              className="inline-flex rounded-xl border border-black/10 bg-black/[0.03] p-0.5 dark:border-white/15 dark:bg-white/[0.04]"
            >
              {(
                [
                  { id: "checkerboard", label: "Grid" },
                  { id: "light", label: "Light" },
                  { id: "dark", label: "Dark" },
                ] as const
              ).map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => setStageBackdrop(bg.id)}
                  aria-pressed={stageBackdrop === bg.id}
                  className={cn(
                    "min-h-7 rounded-lg px-2.5 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                    stageBackdrop === bg.id
                      ? "bg-white text-[#141414] shadow-xs dark:bg-[#1856FF] dark:text-white"
                      : "text-[#141414]/65 hover:text-[#141414] dark:text-white/65 dark:hover:text-white",
                  )}
                >
                  {bg.label}
                </button>
              ))}
            </div>
          </div>

          <div
            ref={stageRef}
            tabIndex={0}
            role="group"
            aria-label="Interactive square favicon framing area"
            aria-describedby={`${zoomId}-stage-help`}
            onWheel={onWheel}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={onStageKeyDown}
            className={cn(
              "relative mx-auto aspect-square w-full max-w-[330px] sm:max-w-[370px] overflow-hidden rounded-2xl border border-black/12 shadow-[0_14px_40px_-24px_rgba(24,86,255,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] focus-visible:ring-offset-2 touch-none dark:border-white/15 dark:focus-visible:ring-offset-[#15131f]",
              isDraggingStage ? "cursor-grabbing" : "cursor-grab",
              backdropClass,
            )}
          >
            {/* Actual shape & background preview matching exported PNGs */}
            <div
              className="relative h-full w-full overflow-hidden"
              style={{
                ...getClipStyle(design.shape),
                backgroundColor:
                  design.backgroundMode === "solid"
                    ? normalizeHexColor(design.backgroundColor, "#ffffff")
                    : "transparent",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
              <img
                src={previewUrl}
                alt={sourceMeta.name}
                draggable={false}
                className="pointer-events-none absolute max-w-none select-none"
                style={{
                  left: imageLayout.left,
                  top: imageLayout.top,
                  width: imageLayout.width,
                  height: imageLayout.height,
                }}
              />
            </div>

            {/* Safe padding guide when padding > 0 */}
            {design.paddingPercent > 0 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute border border-dashed border-[#1856FF]/60"
                style={{
                  inset: `${design.paddingPercent}%`,
                }}
              />
            )}

            {/* Subtle alignment crosshairs while dragging */}
            {isDraggingStage && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                <div className="absolute inset-y-0 left-1/2 w-px bg-[#1856FF]/45" />
                <div className="absolute inset-x-0 top-1/2 h-px bg-[#1856FF]/45" />
              </div>
            )}
          </div>

          <p
            id={`${zoomId}-stage-help`}
            className="text-center text-xs text-[#141414]/65 dark:text-white/60"
          >
            Drag or arrow-keys to pan · Pinch or{" "}
            <kbd className="rounded bg-black/8 px-1 py-0.5 font-mono text-[10px] dark:bg-white/10">
              Ctrl
            </kbd>{" "}
            + wheel to zoom
          </p>
        </div>

        {/* Fit Mode + Quick Zoom/Center */}
        <div className="grid gap-3 border-t border-black/6 pt-4 dark:border-white/10 sm:grid-cols-2">
          <fieldset disabled={disabled} className="space-y-1.5">
            <legend className="text-xs font-semibold text-[#141414] dark:text-white">
              Fit mode
            </legend>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: "contain" as FaviconFitMode, label: "Contain", Icon: Minimize },
                  { id: "cover" as FaviconFitMode, label: "Cover", Icon: Maximize },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = design.fitMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() =>
                      updateDesign((prev) => ({
                        ...prev,
                        fitMode: id,
                        offsetX: 0,
                        offsetY: 0,
                      }))
                    }
                    aria-pressed={active}
                    className={cn(
                      "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                      active
                        ? "border-[#1856FF] bg-[#1856FF]/12 text-[#1856FF] dark:bg-[#1856FF]/22 dark:text-[#a5c4ff]"
                        : "border-black/10 text-[#141414]/75 hover:border-[#1856FF]/40 dark:border-white/12 dark:text-white/75",
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                    {label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[#141414] dark:text-white">
              Quick framing
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled || design.zoom <= 1}
                onClick={() =>
                  updateDesign((prev) => ({
                    ...prev,
                    zoom: Number(clamp(prev.zoom - 0.15, 1, 4).toFixed(2)),
                  }))
                }
                aria-label="Zoom out"
                className="min-h-9 px-2.5"
              >
                <ZoomOut className="size-3.5" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled || design.zoom >= 4}
                onClick={() =>
                  updateDesign((prev) => ({
                    ...prev,
                    zoom: Number(clamp(prev.zoom + 0.15, 1, 4).toFixed(2)),
                  }))
                }
                aria-label="Zoom in"
                className="min-h-9 px-2.5"
              >
                <ZoomIn className="size-3.5" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() =>
                  updateDesign((prev) => ({
                    ...prev,
                    zoom: 1,
                    offsetX: 0,
                    offsetY: 0,
                  }))
                }
                className="min-h-9 px-2.5 text-xs"
              >
                <Crosshair className="size-3.5" aria-hidden="true" />
                Center
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => onDesignChange(DEFAULT_FAVICON_DESIGN)}
                className="min-h-9 px-2.5 text-xs"
                title="Reset all framing and icon styles"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Reset style
              </Button>
            </div>
          </div>
        </div>

        {/* Zoom & Padding Sliders */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor={zoomId}
                className="text-xs font-semibold text-[#141414] dark:text-white"
              >
                Zoom
              </label>
              <span className="font-mono text-xs text-[#1856FF] dark:text-[#a5c4ff]">
                {design.zoom.toFixed(2)}×
              </span>
            </div>
            <input
              id={zoomId}
              type="range"
              min={1}
              max={4}
              step={0.05}
              disabled={disabled}
              value={design.zoom}
              aria-valuetext={`${design.zoom.toFixed(2)} times zoom`}
              onChange={(e) =>
                updateDesign((prev) => ({
                  ...prev,
                  zoom: Number(e.target.value),
                }))
              }
              className="h-2 w-full cursor-pointer accent-[#1856FF]"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor={paddingId}
                className="text-xs font-semibold text-[#141414] dark:text-white"
              >
                Safe padding
              </label>
              <span className="font-mono text-xs text-[#1856FF] dark:text-[#a5c4ff]">
                {design.paddingPercent}%
              </span>
            </div>
            <input
              id={paddingId}
              type="range"
              min={0}
              max={35}
              step={1}
              disabled={disabled}
              value={design.paddingPercent}
              aria-valuetext={`${design.paddingPercent} percent padding`}
              onChange={(e) =>
                updateDesign((prev) => ({
                  ...prev,
                  paddingPercent: Number(e.target.value),
                }))
              }
              className="h-2 w-full cursor-pointer accent-[#1856FF]"
            />
          </div>
        </div>

        {/* Corner Shape & Small-Icon Sharpening */}
        <div className="grid gap-4 border-t border-black/6 pt-4 dark:border-white/10 sm:grid-cols-2">
          <fieldset disabled={disabled} className="space-y-1.5">
            <legend className="text-xs font-semibold text-[#141414] dark:text-white">
              Corner shape
            </legend>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {SHAPE_OPTIONS.map((opt) => {
                const active = design.shape === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      updateDesign((prev) => ({ ...prev, shape: opt.id }))
                    }
                    aria-pressed={active}
                    className={cn(
                      "min-h-8 rounded-xl border px-2 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                      active
                        ? "border-[#1856FF] bg-[#1856FF]/12 text-[#1856FF] dark:bg-[#1856FF]/22 dark:text-[#a5c4ff]"
                        : "border-black/10 text-[#141414]/75 hover:border-[#1856FF]/40 dark:border-white/12 dark:text-white/75",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset disabled={disabled} className="space-y-1.5">
            <legend className="text-xs font-semibold text-[#141414] dark:text-white">
              Edge sharpening (≤48px)
            </legend>
            <div className="grid grid-cols-3 gap-1.5">
              {SHARPEN_OPTIONS.map((opt) => {
                const active = design.sharpen === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      updateDesign((prev) => ({ ...prev, sharpen: opt.id }))
                    }
                    aria-pressed={active}
                    className={cn(
                      "min-h-8 rounded-xl border px-2 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                      active
                        ? "border-[#1856FF] bg-[#1856FF]/12 text-[#1856FF] dark:bg-[#1856FF]/22 dark:text-[#a5c4ff]"
                        : "border-black/10 text-[#141414]/75 hover:border-[#1856FF]/40 dark:border-white/12 dark:text-white/75",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </div>

        {/* Background Fill + iOS Apple Touch Opaque Option */}
        <div className="space-y-3 border-t border-black/6 pt-4 dark:border-white/10">
          <fieldset disabled={disabled} className="space-y-2">
            <legend className="text-xs font-semibold text-[#141414] dark:text-white">
              Icon background
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "transparent" as FaviconBackgroundMode, label: "Transparent" },
                  { id: "solid" as FaviconBackgroundMode, label: "Solid color" },
                ] as const
              ).map((bg) => {
                const active = design.backgroundMode === bg.id;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() =>
                      updateDesign((prev) => ({ ...prev, backgroundMode: bg.id }))
                    }
                    aria-pressed={active}
                    className={cn(
                      "flex min-h-9 items-center justify-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                      active
                        ? "border-[#1856FF] bg-[#1856FF]/12 text-[#1856FF] dark:bg-[#1856FF]/22 dark:text-[#a5c4ff]"
                        : "border-black/10 text-[#141414]/75 hover:border-[#1856FF]/40 dark:border-white/12 dark:text-white/75",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-3.5 rounded-full border border-black/20 dark:border-white/25",
                        bg.id === "transparent"
                          ? "bg-[repeating-conic-gradient(#d4d4d8_0%_25%,#ffffff_0%_50%)] bg-size-[8px_8px]"
                          : "",
                      )}
                      style={
                        bg.id === "solid"
                          ? {
                              backgroundColor: normalizeHexColor(
                                design.backgroundColor,
                                "#ffffff",
                              ),
                            }
                          : undefined
                      }
                    />
                    {bg.label}
                  </button>
                );
              })}
            </div>

            {design.backgroundMode === "solid" && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <label htmlFor={bgColorId} className="sr-only">
                  Pick icon background color
                </label>
                <input
                  id={bgColorId}
                  type="color"
                  value={normalizeHexColor(design.backgroundColor, "#ffffff")}
                  onChange={(e) =>
                    updateDesign((prev) => ({
                      ...prev,
                      backgroundColor: e.target.value,
                    }))
                  }
                  className="h-9 w-11 cursor-pointer rounded-lg border border-black/15 bg-transparent p-0.5 dark:border-white/20"
                />
                <label htmlFor={bgHexId} className="sr-only">
                  Background hex color
                </label>
                <input
                  id={bgHexId}
                  type="text"
                  value={design.backgroundColor}
                  maxLength={7}
                  spellCheck={false}
                  autoCapitalize="none"
                  onChange={(e) =>
                    updateDesign((prev) => ({
                      ...prev,
                      backgroundColor: e.target.value,
                    }))
                  }
                  onBlur={() =>
                    updateDesign((prev) => ({
                      ...prev,
                      backgroundColor: normalizeHexColor(
                        prev.backgroundColor,
                        "#ffffff",
                      ),
                    }))
                  }
                  className="w-24 rounded-xl border border-black/12 bg-white px-2.5 py-1.5 font-mono text-base sm:text-xs text-[#141414] outline-none focus:border-[#1856FF] focus:ring-2 focus:ring-[#1856FF]/25 dark:border-white/15 dark:bg-white/5 dark:text-white"
                />
                <div className="flex items-center gap-1.5">
                  {BG_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() =>
                        updateDesign((prev) => ({ ...prev, backgroundColor: hex }))
                      }
                      aria-label={`Set background color ${hex}`}
                      className={cn(
                        "size-7 rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                        normalizeHexColor(design.backgroundColor) === hex
                          ? "border-[#1856FF] ring-2 ring-[#1856FF]/35"
                          : "border-black/20 dark:border-white/25",
                      )}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            )}
          </fieldset>

          {showIosBackgroundControls && (
            <div className="rounded-xl border border-black/8 bg-black/[0.025] p-3 dark:border-white/10 dark:bg-white/[0.03]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor={iosBgCheckboxId}
                  className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#141414] dark:text-white"
                >
                  <input
                    id={iosBgCheckboxId}
                    type="checkbox"
                    disabled={disabled}
                    checked={design.iosOpaqueBackground}
                    onChange={(e) =>
                      updateDesign((prev) => ({
                        ...prev,
                        iosOpaqueBackground: e.target.checked,
                      }))
                    }
                    className="size-4 rounded accent-[#1856FF]"
                  />
                  Opaque backdrop for Apple Touch Icon (180×180)
                </label>

                {design.iosOpaqueBackground && (
                  <div className="flex items-center gap-1.5">
                    <label htmlFor={iosBgColorId} className="sr-only">
                      iOS background color
                    </label>
                    <input
                      id={iosBgColorId}
                      type="color"
                      disabled={disabled}
                      value={normalizeHexColor(
                        design.iosBackgroundColor,
                        "#ffffff",
                      )}
                      onChange={(e) =>
                        updateDesign((prev) => ({
                          ...prev,
                          iosBackgroundColor: e.target.value,
                        }))
                      }
                      className="h-7 w-9 cursor-pointer rounded border border-black/15 bg-transparent p-0.5 dark:border-white/20"
                    />
                    <span className="font-mono text-[11px] text-[#141414]/70 dark:text-white/70">
                      {normalizeHexColor(design.iosBackgroundColor, "#ffffff")}
                    </span>
                  </div>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#141414]/65 dark:text-white/60">
                iOS automatically rounds Home Screen icons and fills any transparent
                areas with black. An opaque full-bleed backdrop prevents dark edges.
              </p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
