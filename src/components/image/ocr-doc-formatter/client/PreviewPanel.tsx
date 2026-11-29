"use client";

import { useEffect, useState } from "react";
import { Expand, FileImage, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/utils/image/shared/formatBytes";

interface PreviewPanelProps {
  file: File;
  previewUrl: string;
  dimensions: { width: number; height: number } | null;
  disabled?: boolean;
  onClear: () => void;
}

export default function PreviewPanel({
  file,
  previewUrl,
  dimensions,
  disabled = false,
  onClear,
}: PreviewPanelProps) {
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    if (!zoomOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zoomOpen]);

  return (
    <>
      <div className="rounded-2xl border border-black/8 bg-white/80 p-4 shadow-sm backdrop-blur-sm dark:border-white/12 dark:bg-white/5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#1856FF]/10 text-[#1856FF] dark:bg-[#1856FF]/20 dark:text-[#9cb9ff]">
              <FileImage className="size-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#141414] dark:text-white">
                {file.name}
              </p>
              <p className="font-mono text-[11px] text-[#141414]/60 dark:text-white/60">
                {formatBytes(file.size)}
                {dimensions
                  ? ` · ${dimensions.width} × ${dimensions.height} px`
                  : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setZoomOpen(true)}
              aria-label="Inspect uploaded image in full screen"
            >
              <Expand className="size-3.5" aria-hidden="true" />
              Zoom
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={onClear}
              aria-label="Remove uploaded document image"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Clear
            </Button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setZoomOpen(true)}
          className="group relative block w-full overflow-hidden rounded-xl border border-black/8 bg-neutral-100 dark:border-white/10 dark:bg-black/40"
          aria-label="Open full-size image lightbox"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt={`Uploaded document preview: ${file.name}`}
            className="mx-auto max-h-72 w-full object-contain transition-transform duration-200 group-hover:scale-[1.01]"
          />
          <span className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
            Click to zoom
          </span>
        </button>
      </div>

      {zoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Full-size preview of ${file.name}`}
          onClick={() => setZoomOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-5xl overflow-auto rounded-2xl border border-white/15 bg-neutral-950 p-3 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              aria-label="Close zoom preview"
              className="absolute right-3 top-3 z-10 inline-flex size-9 items-center justify-center rounded-full bg-black/75 text-white transition hover:bg-black"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={`Zoomed document preview: ${file.name}`}
              className="max-h-[82vh] w-auto rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
}
