"use client";

import type React from "react";
import { CloudUpload, FileWarning } from "lucide-react";
import {
  FILE_INPUT_ACCEPT,
  SUPPORTED_EXTENSIONS_LABEL_SHORT,
} from "@/const/image-extensions.const";
import {
  MAX_IMAGES_PER_UPLOAD,
  MAX_TOTAL_IMAGES,
} from "@/const/imageCompressorLimits.const";
import type { UploadStats } from "@/types/image.types";
import { cn } from "@/lib/utils";

export function UploadDropZone({
  queueIsFull,
  slotsRemaining,
  isDragging,
  uploadStats,
  onDragOver,
  onDragLeave,
  onDrop,
  onFileUpload,
}: {
  queueIsFull: boolean;
  slotsRemaining: number;
  isDragging: boolean;
  uploadStats: UploadStats | null;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <>
      <div
        onDragOver={queueIsFull ? undefined : onDragOver}
        onDragLeave={queueIsFull ? undefined : onDragLeave}
        onDrop={onDrop}
        className={cn(
          "relative mb-6 rounded-3xl border-2 border-dashed p-10 text-center transition-all",
          queueIsFull && "opacity-75",
          isDragging && !queueIsFull
            ? "border-[#1856FF] bg-[#1856FF]/8 shadow-[0_0_0_4px_rgba(24,86,255,0.12)]"
            : "border-[#3A344E]/20 bg-[color-mix(in_srgb,var(--surface)_85%,transparent)] backdrop-blur-md dark:border-white/10",
        )}
      >
        <input
          type="file"
          multiple
          accept={FILE_INPUT_ACCEPT}
          onChange={onFileUpload}
          className="sr-only"
          id="file-upload"
          disabled={queueIsFull}
          aria-describedby="file-upload-help"
        />
        <CloudUpload
          className="mx-auto size-12 text-[#1856FF] opacity-90"
          strokeWidth={1.25}
          aria-hidden
        />
        <label
          htmlFor="file-upload"
          className={cn(
            "mt-4 block",
            queueIsFull ? "cursor-not-allowed" : "cursor-pointer",
          )}
        >
          <span
            className={cn(
              "inline-flex items-center justify-center rounded-full px-6 py-2.5 text-sm font-semibold shadow-[0_10px_28px_-6px_rgba(24,86,255,0.55)] ring-1 ring-white/20 transition dark:ring-white/10",
              queueIsFull
                ? "bg-[#3A344E]/40 text-white/70 ring-white/10"
                : "bg-[#1856FF] text-white hover:bg-[#0E4ADB]",
            )}
          >
            {queueIsFull ? "Queue full" : "Select images"}
          </span>
        </label>
        <p
          id="file-upload-help"
          className="mt-3 text-sm text-[#141414]/65 dark:text-white/55"
        >
          {queueIsFull ? (
            <>
              Maximum {MAX_TOTAL_IMAGES} images — use{" "}
              <strong className="text-[#1856FF]">Reset</strong> to re-run the
              same set, or <strong className="text-[#EA2143]">Clear all</strong>{" "}
              to free slots.
            </>
          ) : (
            <>
              Up to {MAX_IMAGES_PER_UPLOAD} per add · {slotsRemaining} slot
              {slotsRemaining !== 1 ? "s" : ""} left ·{" "}
              {SUPPORTED_EXTENSIONS_LABEL_SHORT}
            </>
          )}
        </p>
      </div>

      {uploadStats && (
        <div
          className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-[#1856FF]/20 bg-[#1856FF]/6 px-4 py-3 text-sm dark:border-[#1856FF]/25"
          role="status"
        >
          <FileWarning
            className="size-4 shrink-0 text-[#E89558]"
            aria-hidden
          />
          <span className="text-[#141414]/80 dark:text-white/75">
            Last upload:{" "}
            <strong className="text-[#141414] dark:text-white">
              {uploadStats.addedCount}
            </strong>{" "}
            added, <strong>{uploadStats.duplicateCount}</strong> duplicates,{" "}
            <strong className={uploadStats.invalidCount ? "text-[#EA2143]" : ""}>
              {uploadStats.invalidCount}
            </strong>{" "}
            invalid
            {(uploadStats.truncatedCount ?? 0) > 0 && (
              <>
                ,{" "}
                <strong className="text-[#E89558]">
                  {uploadStats.truncatedCount}
                </strong>{" "}
                skipped (limit)
              </>
            )}
          </span>
        </div>
      )}
    </>
  );
}
