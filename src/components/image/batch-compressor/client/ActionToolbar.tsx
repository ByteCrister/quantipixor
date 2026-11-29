"use client";

import {
  Archive,
  Download,
  FileDown,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type DownloadMode = "zip" | "individual";

export function ActionToolbar({
  totalCount,
  pendingCount,
  completedCount,
  isCompressing,
  isDownloading,
  showDownloadModeToggle,
  downloadMode,
  downloadLabel,
  onCompress,
  onCancelCompression,
  onDownloadModeChange,
  onDownload,
  onRequestReset,
  onRequestClear,
}: {
  totalCount: number;
  pendingCount: number;
  completedCount: number;
  isCompressing: boolean;
  isDownloading: boolean;
  showDownloadModeToggle: boolean;
  downloadMode: DownloadMode;
  downloadLabel: string;
  onCompress: () => void;
  onCancelCompression: () => void;
  onDownloadModeChange: (mode: DownloadMode) => void;
  onDownload: () => void;
  onRequestReset: () => void;
  onRequestClear: () => void;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <Button
        type="button"
        size="lg"
        disabled={isCompressing || pendingCount === 0}
        onClick={onCompress}
      >
        {isCompressing ? (
          <>
            <Loader2 className="size-5 animate-spin" aria-hidden />
            Compressing…
          </>
        ) : (
          <>
            <Sparkles className="size-5" aria-hidden />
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
          <X className="size-5" aria-hidden />
          Cancel
        </Button>
      )}

      <div className="flex items-center gap-2">
        {showDownloadModeToggle && (
          <div
            className="flex items-center gap-0.5 rounded-xl border border-black/8 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] p-1 dark:border-white/10"
            role="group"
            aria-label="Download format"
          >
            <button
              type="button"
              id="download-mode-individual"
              onClick={() => onDownloadModeChange("individual")}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                downloadMode === "individual"
                  ? "bg-[#1856FF] text-white shadow-sm"
                  : "text-[#141414]/55 hover:text-[#141414] dark:text-white/45 dark:hover:text-white",
              )}
              title="Download each image as a separate file"
              aria-pressed={downloadMode === "individual"}
            >
              <FileDown className="size-3.5" aria-hidden />
              Individual
            </button>
            <button
              type="button"
              id="download-mode-zip"
              onClick={() => onDownloadModeChange("zip")}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                downloadMode === "zip"
                  ? "bg-[#1856FF] text-white shadow-sm"
                  : "text-[#141414]/55 hover:text-[#141414] dark:text-white/45 dark:hover:text-white",
              )}
              title="Download all as a single ZIP archive"
              aria-pressed={downloadMode === "zip"}
            >
              <Archive className="size-3.5" aria-hidden />
              ZIP
            </button>
          </div>
        )}

        <Button
          type="button"
          size="lg"
          variant="secondary"
          disabled={isDownloading || completedCount === 0}
          onClick={onDownload}
        >
          {isDownloading ? (
            <>
              <Loader2 className="size-5 animate-spin" aria-hidden />
              {downloadLabel}
            </>
          ) : (
            <>
              <Download className="size-5" aria-hidden />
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
        <RotateCcw className="size-5" aria-hidden />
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
