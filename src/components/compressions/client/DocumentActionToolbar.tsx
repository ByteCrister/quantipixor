"use client";

import {
  Archive,
  Download,
  FileDown,
  Loader2,
  RotateCcw,
  Shrink,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type DocumentDownloadMode = "zip" | "individual";

interface DocumentActionToolbarProps {
  totalCount: number;
  pendingCount: number;
  completedCount: number;
  isCompressing: boolean;
  isDownloading: boolean;
  downloadMode: DocumentDownloadMode;
  onCompressAll: () => void;
  onCancelCompression: () => void;
  onDownloadModeChange: (mode: DocumentDownloadMode) => void;
  onDownloadAll: () => void;
  onRequestReset: () => void;
  onRequestClear: () => void;
}

export function DocumentActionToolbar({
  totalCount,
  pendingCount,
  completedCount,
  isCompressing,
  isDownloading,
  downloadMode,
  onCompressAll,
  onCancelCompression,
  onDownloadModeChange,
  onDownloadAll,
  onRequestReset,
  onRequestClear,
}: DocumentActionToolbarProps) {
  const showModeToggle = completedCount >= 2 && completedCount <= 10;

  const downloadLabel = (() => {
    if (isDownloading) {
      return showModeToggle && downloadMode === "individual"
        ? "Downloading…"
        : completedCount === 1
          ? "Downloading…"
          : "Zipping…";
    }
    if (completedCount === 1) return "Download file";
    if (showModeToggle && downloadMode === "individual") {
      return `Download ${completedCount} files`;
    }
    return `Download ZIP (${completedCount})`;
  })();

  return (
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <Button
        type="button"
        size="lg"
        disabled={isCompressing || pendingCount === 0}
        onClick={onCompressAll}
      >
        {isCompressing ? (
          <>
            <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            Compressing…
          </>
        ) : (
          <>
            <Shrink className="size-5" aria-hidden="true" />
            Compress all ({pendingCount})
          </>
        )}
      </Button>

      {isCompressing && (
        <Button
          type="button"
          size="lg"
          variant="outline"
          onClick={onCancelCompression}
        >
          <X className="size-5" aria-hidden="true" />
          Cancel
        </Button>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {showModeToggle && (
          <div
            className="flex items-center gap-0.5 rounded-xl border border-black/8 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] p-1 dark:border-white/10"
            role="group"
            aria-label="Batch download method"
          >
            <button
              type="button"
              onClick={() => onDownloadModeChange("zip")}
              aria-pressed={downloadMode === "zip"}
              className={cn(
                "flex min-h-8 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                downloadMode === "zip"
                  ? "bg-[#1856FF] text-white shadow-sm"
                  : "text-[#141414]/60 hover:text-[#141414] dark:text-white/55 dark:hover:text-white",
              )}
            >
              <Archive className="size-3.5" aria-hidden="true" />
              ZIP
            </button>
            <button
              type="button"
              onClick={() => onDownloadModeChange("individual")}
              aria-pressed={downloadMode === "individual"}
              className={cn(
                "flex min-h-8 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                downloadMode === "individual"
                  ? "bg-[#1856FF] text-white shadow-sm"
                  : "text-[#141414]/60 hover:text-[#141414] dark:text-white/55 dark:hover:text-white",
              )}
            >
              <FileDown className="size-3.5" aria-hidden="true" />
              Individual
            </button>
          </div>
        )}

        <Button
          type="button"
          size="lg"
          variant="secondary"
          disabled={isDownloading || completedCount === 0}
          onClick={onDownloadAll}
        >
          {isDownloading ? (
            <>
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
              {downloadLabel}
            </>
          ) : (
            <>
              <Download className="size-5" aria-hidden="true" />
              {downloadLabel}
            </>
          )}
        </Button>
      </div>

      <Button
        type="button"
        size="lg"
        variant="outline"
        disabled={totalCount === 0 || isCompressing || isDownloading}
        onClick={onRequestReset}
      >
        <RotateCcw className="size-4" aria-hidden="true" />
        Reset
      </Button>

      <Button
        type="button"
        size="lg"
        variant="destructive"
        disabled={totalCount === 0 || isCompressing || isDownloading}
        onClick={onRequestClear}
      >
        Clear all
      </Button>
    </div>
  );
}
