"use client";

import { useState } from "react";
import { Globe, Moon, Sparkles, Sun } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface LivePreviewAssetItem {
  size: number;
  label: string;
  url: string;
  unsharpenedUrl?: string;
}

interface FaviconPreviewPanelProps {
  previews: LivePreviewAssetItem[];
  iosPreviewUrl: string | null;
  maskablePreviewUrl: string | null;
  appName: string;
  shortName: string;
  themeColor: string;
  isRendering?: boolean;
}

type StripBackdrop = "checkerboard" | "light" | "dark";

export function FaviconPreviewPanel({
  previews,
  iosPreviewUrl,
  maskablePreviewUrl,
  appName,
  shortName,
  themeColor,
  isRendering = false,
}: FaviconPreviewPanelProps) {
  const [stripBackdrop, setStripBackdrop] = useState<StripBackdrop>("checkerboard");
  const [compareSharpen, setCompareSharpen] = useState(false);

  const tabPreview = previews.find((p) => p.size === 16) ?? previews[0];
  const serpPreview = previews.find((p) => p.size === 32) ?? previews[0];
  const applePreview =
    iosPreviewUrl ?? previews.find((p) => p.size === 180)?.url ?? previews[0]?.url;

  const canCompareSharpen = previews.some((p) => Boolean(p.unsharpenedUrl));
  const displayTitle = appName.trim() || "My App";
  const iosLabel = shortName.trim() || displayTitle;

  const stripBackdropClass =
    stripBackdrop === "checkerboard"
      ? "bg-[repeating-conic-gradient(#e4e4e7_0%_25%,#ffffff_0%_50%)] bg-size-[10px_10px] dark:bg-[repeating-conic-gradient(#27272a_0%_25%,#18181b_0%_50%)]"
      : stripBackdrop === "light"
        ? "bg-white"
        : "bg-[#121218]";

  return (
    <Card className="border-black/8 dark:border-white/12">
      <CardContent className="space-y-5 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#141414] dark:text-white">
              Live context previews
            </h2>
            <p className="text-xs text-[#141414]/65 dark:text-white/60">
              Updates in real time across light/dark browser tabs, Search, and iOS.
            </p>
          </div>
          {isRendering && (
            <Badge variant="secondary" className="font-mono text-[10px]">
              Updating…
            </Badge>
          )}
        </div>

        {/* Light & Dark Browser Tab Previews */}
        {tabPreview && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-black/8 bg-[#eceef2] p-3">
              <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#141414]/65">
                <Sun className="size-3" aria-hidden="true" />
                Light browser tab (16×16)
              </p>
              <div className="flex items-center gap-2 rounded-t-xl border border-b-0 border-black/10 bg-white px-3 py-2 text-xs font-medium text-[#141414] shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
                <img
                  src={tabPreview.url}
                  alt="16x16 light mode tab preview"
                  width={16}
                  height={16}
                  className="size-4 shrink-0"
                />
                <span className="min-w-0 truncate">{displayTitle}</span>
              </div>
            </div>

            <div className="rounded-2xl border border-white/12 bg-[#16151d] p-3">
              <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-white/65">
                <Moon className="size-3" aria-hidden="true" />
                Dark browser tab (16×16)
              </p>
              <div className="flex items-center gap-2 rounded-t-xl border border-b-0 border-white/15 bg-[#272533] px-3 py-2 text-xs font-medium text-white shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
                <img
                  src={tabPreview.url}
                  alt="16x16 dark mode tab preview"
                  width={16}
                  height={16}
                  className="size-4 shrink-0"
                />
                <span className="min-w-0 truncate">{displayTitle}</span>
              </div>
            </div>
          </div>
        )}

        {/* Google Search + iOS Home Screen Mockups */}
        <div className="grid gap-3 sm:grid-cols-2">
          {serpPreview && (
            <div className="rounded-2xl border border-black/8 bg-white p-3.5 dark:border-white/10 dark:bg-[#1a1826]">
              <p className="mb-2.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#141414]/60 dark:text-white/55">
                <Globe className="size-3" aria-hidden="true" />
                Search snippet
              </p>
              <div className="flex items-center gap-2.5">
                <div className="flex size-7 shrink-0 items-center justify-center rounded-full border border-black/10 bg-[#f4f6fb] p-1 dark:border-white/15 dark:bg-white/10">
                  {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
                  <img
                    src={serpPreview.url}
                    alt="Search result favicon"
                    width={20}
                    height={20}
                    className="size-5 object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#141414] dark:text-white">
                    {displayTitle}
                  </p>
                  <p className="truncate text-[11px] text-[#141414]/60 dark:text-white/55">
                    https://example.com
                  </p>
                </div>
              </div>
              <p className="mt-2 truncate text-xs font-medium text-[#1a0dab] dark:text-[#8ab4f8]">
                {displayTitle} — Official Site
              </p>
            </div>
          )}

          {applePreview && (
            <div
              className="flex items-center gap-3.5 rounded-2xl border border-black/8 p-3.5 dark:border-white/10"
              style={{
                background: `linear-gradient(135deg, ${themeColor}22 0%, rgba(58,52,78,0.12) 100%)`,
              }}
            >
              <div className="flex flex-col items-center gap-1">
                <div className="size-14 overflow-hidden rounded-[22.5%] border border-black/10 shadow-md dark:border-white/15">
                  {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
                  <img
                    src={applePreview}
                    alt="iOS Home Screen app icon preview"
                    width={56}
                    height={56}
                    className="size-full object-cover"
                  />
                </div>
                <span className="max-w-16 truncate text-[10px] font-medium text-[#141414] dark:text-white">
                  {iosLabel}
                </span>
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#141414]/65 dark:text-white/60">
                  iOS Home Screen
                </p>
                <p className="text-xs leading-snug text-[#141414]/80 dark:text-white/80">
                  180×180 <code className="font-mono">apple-touch-icon</code> with iOS
                  squircle mask.
                </p>
                {maskablePreviewUrl && (
                  <div className="flex items-center gap-2 pt-1">
                    <div className="size-7 overflow-hidden rounded-full border border-black/15 shadow-xs">
                      {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
                      <img
                        src={maskablePreviewUrl}
                        alt="Android circular maskable preview"
                        width={28}
                        height={28}
                        className="size-full object-cover"
                      />
                    </div>
                    <span className="text-[11px] text-[#141414]/70 dark:text-white/65">
                      Adaptive circle mask
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Multi-size Crispness Strip */}
        <div className="space-y-3 border-t border-black/6 pt-4 dark:border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#141414] dark:text-white">
              Actual pixel size inspection
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {canCompareSharpen && (
                <button
                  type="button"
                  onClick={() => setCompareSharpen((v) => !v)}
                  aria-pressed={compareSharpen}
                  className={cn(
                    "inline-flex min-h-7 items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                    compareSharpen
                      ? "border-[#1856FF] bg-[#1856FF]/12 text-[#1856FF] dark:bg-[#1856FF]/22 dark:text-[#a5c4ff]"
                      : "border-black/10 text-[#141414]/70 hover:border-[#1856FF]/40 dark:border-white/15 dark:text-white/70",
                  )}
                >
                  <Sparkles className="size-3" aria-hidden="true" />
                  Compare sharpening
                </button>
              )}

              <div
                role="group"
                aria-label="Size preview backdrop"
                className="inline-flex rounded-lg border border-black/10 bg-black/[0.03] p-0.5 dark:border-white/12 dark:bg-white/[0.04]"
              >
                {(
                  [
                    { id: "checkerboard", label: "Grid" },
                    { id: "light", label: "Light" },
                    { id: "dark", label: "Dark" },
                  ] as const
                ).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setStripBackdrop(b.id)}
                    aria-pressed={stripBackdrop === b.id}
                    className={cn(
                      "rounded-md px-2 py-0.5 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                      stripBackdrop === b.id
                        ? "bg-white text-[#141414] shadow-xs dark:bg-[#1856FF] dark:text-white"
                        : "text-[#141414]/65 dark:text-white/60",
                    )}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {previews.map((item) => (
              <div
                key={item.size}
                className={cn(
                  "flex flex-col items-center justify-between gap-2 rounded-2xl border border-black/8 p-3 text-center dark:border-white/12",
                  stripBackdropClass,
                )}
              >
                <div className="flex min-h-14 items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
                  <img
                    src={item.url}
                    alt={`${item.size}x${item.size} ${item.label}`}
                    width={Math.min(item.size, 56)}
                    height={Math.min(item.size, 56)}
                    style={{
                      width: Math.min(item.size, 56),
                      height: Math.min(item.size, 56),
                    }}
                    className="object-contain"
                  />
                </div>
                <div className="rounded-lg bg-white/85 px-2 py-0.5 backdrop-blur-xs dark:bg-[#15131f]/85">
                  <p className="font-mono text-[11px] font-semibold text-[#141414] dark:text-white">
                    {item.size}×{item.size}
                  </p>
                  <p className="text-[10px] text-[#141414]/70 dark:text-white/65">
                    {item.label}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {compareSharpen && canCompareSharpen && (
            <div className="rounded-2xl border border-[#1856FF]/20 bg-[#1856FF]/5 p-3">
              <p className="mb-2.5 text-xs font-semibold text-[#141414] dark:text-white">
                Small-icon sharpening comparison (zoomed 3× pixelated inspect)
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {previews
                  .filter((p) => p.unsharpenedUrl)
                  .map((p) => (
                    <div
                      key={p.size}
                      className="flex items-center justify-around gap-2 rounded-xl border border-black/8 bg-white/80 p-2.5 dark:border-white/10 dark:bg-black/25"
                    >
                      <div className="text-center">
                        {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
                        <img
                          src={p.unsharpenedUrl}
                          alt={`Unsharpened ${p.size}x${p.size}`}
                          width={48}
                          height={48}
                          className="mx-auto size-12 rounded border border-black/10 [image-rendering:pixelated]"
                        />
                        <span className="mt-1 block font-mono text-[10px] text-[#141414]/65 dark:text-white/65">
                          {p.size}px Raw
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-[#1856FF]" aria-hidden="true">
                        →
                      </span>
                      <div className="text-center">
                        {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
                        <img
                          src={p.url}
                          alt={`Sharpened ${p.size}x${p.size}`}
                          width={48}
                          height={48}
                          className="mx-auto size-12 rounded border border-[#1856FF]/35 [image-rendering:pixelated]"
                        />
                        <span className="mt-1 block font-mono text-[10px] font-semibold text-[#1856FF] dark:text-[#a5c4ff]">
                          {p.size}px Crisp
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
