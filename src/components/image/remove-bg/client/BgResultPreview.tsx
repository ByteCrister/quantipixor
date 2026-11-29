"use client";

import { useState } from "react";
import { Download, Eye, Layers, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { downloadBlob } from "@/utils/image/shared/imageDownload";
import { formatBytes } from "@/utils/image/shared/formatBytes";
import { cn } from "@/lib/utils";

type BackdropMode = "checkerboard" | "white" | "black" | "brand" | "compare";

interface BgResultPreviewProps {
  originalUrl: string;
  resultUrl: string;
  resultBlob: Blob;
  sourceFileName: string;
  dimensions: { width: number; height: number } | null;
  engineLabel: string;
  processingTimeMs: number | null;
}

const BACKDROP_SWATCHES: Array<{
  id: BackdropMode;
  label: string;
  swatchClass: string;
}> = [
  {
    id: "checkerboard",
    label: "Transparent",
    swatchClass:
      "bg-[linear-gradient(45deg,#ccc_25%,transparent_25%,transparent_75%,#ccc_75%,#ccc),linear-gradient(45deg,#ccc_25%,transparent_25%,transparent_75%,#ccc_75%,#ccc)] bg-[length:10px_10px] bg-[position:0_0,5px_5px] bg-white",
  },
  { id: "white", label: "White", swatchClass: "bg-white border border-black/15" },
  { id: "black", label: "Black", swatchClass: "bg-[#101015]" },
  { id: "brand", label: "Brand blue", swatchClass: "bg-[#1856FF]" },
  { id: "compare", label: "Compare", swatchClass: "bg-linear-to-r from-[#3A344E] to-[#1856FF]" },
];

export default function BgResultPreview({
  originalUrl,
  resultUrl,
  resultBlob,
  sourceFileName,
  dimensions,
  engineLabel,
  processingTimeMs,
}: BgResultPreviewProps) {
  const [backdrop, setBackdrop] = useState<BackdropMode>("checkerboard");
  const [splitPercent, setSplitPercent] = useState(50);

  const outName = `${sourceFileName.replace(/\.[^/.]+$/, "") || "cutout"}-nobg.png`;

  const canvasClass =
    backdrop === "checkerboard" || backdrop === "compare"
      ? "bg-[repeating-conic-gradient(#d4d4d8_0%_25%,transparent_0%_50%)] bg-[length:20px_20px] dark:bg-[repeating-conic-gradient(#27272a_0%_25%,#18181b_0%_50%)]"
      : backdrop === "white"
        ? "bg-white"
        : backdrop === "black"
          ? "bg-[#0e0e14]"
          : "bg-linear-to-br from-[#1856FF] to-[#3A344E]";

  return (
    <Card className="border-black/8 bg-white/85 shadow-lg backdrop-blur-md dark:border-white/12 dark:bg-white/5">
      <CardHeader className="flex flex-col gap-3 border-b border-black/8 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
        <div className="space-y-1">
          <CardTitle className="flex flex-wrap items-center gap-2 text-base font-semibold">
            <Sparkles className="size-4 text-[#07CA6B]" aria-hidden="true" />
            Cutout result
            <Badge variant="success" className="font-mono text-[10px]">
              {engineLabel}
            </Badge>
            <Badge variant="secondary" className="font-mono text-[10px]">
              {formatBytes(resultBlob.size)}
            </Badge>
            {dimensions && (
              <Badge variant="outline" className="font-mono text-[10px]">
                {dimensions.width} × {dimensions.height} px
              </Badge>
            )}
            {processingTimeMs !== null && (
              <Badge variant="outline" className="font-mono text-[10px]">
                {(processingTimeMs / 1000).toFixed(2)}s
              </Badge>
            )}
          </CardTitle>
        </div>

        <Button
          type="button"
          onClick={() => downloadBlob(resultBlob, outName)}
        >
          <Download className="size-4" aria-hidden="true" />
          Download transparent PNG
        </Button>
      </CardHeader>

      <CardContent className="space-y-4 pt-5">
        {/* Swatch selector */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[#141414]/65 dark:text-white/65">
              <Layers className="size-3.5" aria-hidden="true" />
              Backdrop:
            </span>
            {BACKDROP_SWATCHES.map((sw) => (
              <button
                key={sw.id}
                type="button"
                onClick={() => setBackdrop(sw.id)}
                aria-pressed={backdrop === sw.id}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition",
                  backdrop === sw.id
                    ? "border-[#1856FF] bg-[#1856FF]/10 text-[#1856FF] dark:bg-[#1856FF]/20 dark:text-white"
                    : "border-black/10 text-[#141414]/75 hover:border-black/25 dark:border-white/15 dark:text-white/75",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn("size-3 rounded-full", sw.swatchClass)}
                />
                {sw.label}
              </button>
            ))}
          </div>

          {backdrop === "compare" && (
            <label
              htmlFor="rmbg-split-slider"
              className="flex items-center gap-2 text-xs text-[#141414]/75 dark:text-white/75"
            >
              <Eye className="size-3.5" aria-hidden="true" />
              <span>Split {splitPercent}%</span>
              <input
                id="rmbg-split-slider"
                type="range"
                min={5}
                max={95}
                value={splitPercent}
                onChange={(e) => setSplitPercent(Number(e.target.value))}
                className="w-28 accent-[#1856FF]"
              />
            </label>
          )}
        </div>

        {/* Visual cutout canvas */}
        <div
          className={cn(
            "relative flex min-h-[300px] items-center justify-center overflow-hidden rounded-2xl border border-black/10 p-4 dark:border-white/12",
            canvasClass,
          )}
        >
          {backdrop === "compare" ? (
            <div className="relative mx-auto flex max-h-[460px] w-full items-center justify-center overflow-hidden">
              {/* Base: transparent cutout */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resultUrl}
                alt="Background removed result"
                className="max-h-[440px] w-auto object-contain"
              />
              {/* Clipped original overlay */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={originalUrl}
                alt="Original input photo"
                style={{
                  clipPath: `inset(0 ${100 - splitPercent}% 0 0)`,
                }}
                className="pointer-events-none absolute inset-0 mx-auto max-h-[440px] w-auto object-contain"
              />
              <div
                aria-hidden="true"
                style={{ left: `${splitPercent}%` }}
                className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-[#1856FF] shadow-[0_0_8px_rgba(24,86,255,0.8)]"
              />
            </div>
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={resultUrl}
              alt="Transparent PNG cutout"
              className="max-h-[460px] w-auto object-contain"
            />
          )}
        </div>
      </CardContent>
    </Card>
  );
}
