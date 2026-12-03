"use client";

import type React from "react";
import { useId, useRef, useState } from "react";
import { AlertCircle, CloudUpload, ShieldCheck } from "lucide-react";
import {
  DOCUMENT_FILE_INPUT_ACCEPT,
  MAX_DOCUMENTS_PER_UPLOAD,
  MAX_DOCUMENT_SIZE_MB,
  MAX_TOTAL_DOCUMENTS,
} from "@/const/documentCompressor.const";
import type { DocumentUploadStats } from "@/types/document-compressor.types";
import { cn } from "@/lib/utils";

interface DocumentDropZoneProps {
  queueIsFull: boolean;
  slotsRemaining: number;
  disabled: boolean;
  uploadStats: DocumentUploadStats | null;
  onFilesSelected: (files: File[]) => void;
  onLockedDrop?: () => void;
}

export function DocumentDropZone({
  queueIsFull,
  slotsRemaining,
  disabled,
  uploadStats,
  onFilesSelected,
  onLockedDrop,
}: DocumentDropZoneProps) {
  const controlId = useId();
  const helpId = `${controlId}-help`;
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const [isDragging, setIsDragging] = useState(false);

  const isLocked = queueIsFull || disabled;

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    if (!isLocked) setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isLocked && !isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;
    if (isLocked) {
      onLockedDrop?.();
      return;
    }
    onFilesSelected(files);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0) {
      onFilesSelected(files);
    }
    e.target.value = "";
  };

  return (
    <div className="mb-6 space-y-3">
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "relative rounded-3xl border-2 border-dashed p-8 text-center transition-all sm:p-10",
          isLocked && "opacity-70",
          isDragging && !isLocked
            ? "border-[#1856FF] bg-[#1856FF]/8 shadow-[0_0_0_4px_rgba(24,86,255,0.12)]"
            : "border-[#3A344E]/20 bg-[color-mix(in_srgb,var(--surface)_86%,transparent)] backdrop-blur-md dark:border-white/10",
        )}
      >
        <input
          ref={inputRef}
          id={controlId}
          type="file"
          multiple
          accept={DOCUMENT_FILE_INPUT_ACCEPT}
          onChange={handleChange}
          disabled={isLocked}
          aria-describedby={helpId}
          className="sr-only"
        />

        <CloudUpload
          className="mx-auto size-12 text-[#1856FF] opacity-90"
          strokeWidth={1.3}
          aria-hidden="true"
        />

        <label
          htmlFor={controlId}
          className={cn(
            "mt-4 block",
            isLocked ? "cursor-not-allowed" : "cursor-pointer",
          )}
        >
          <span
            className={cn(
              "inline-flex min-h-11 items-center justify-center rounded-full px-7 py-2.5 text-sm font-semibold shadow-[0_10px_28px_-6px_rgba(24,86,255,0.55)] ring-1 ring-white/20 transition dark:ring-white/10",
              isLocked
                ? "bg-[#3A344E]/40 text-white/75"
                : "bg-[#1856FF] text-white hover:bg-[#0E4ADB]",
            )}
          >
            {queueIsFull
              ? "Queue full"
              : disabled
                ? "Processing…"
                : "Select or drop documents"}
          </span>
        </label>

        <p
          id={helpId}
          className="mt-3 text-sm text-[#141414]/70 dark:text-white/60"
        >
          {queueIsFull ? (
            <>
              Maximum {MAX_TOTAL_DOCUMENTS} documents reached — use{" "}
              <strong className="text-[#1856FF]">Reset</strong> or{" "}
              <strong className="text-[#EA2143]">Clear all</strong>.
            </>
          ) : (
            <>
              PDF, DOCX, PPTX, XLSX, ODT, ODS, ODP · up to{" "}
              {MAX_DOCUMENT_SIZE_MB} MB each · {MAX_DOCUMENTS_PER_UPLOAD}/add (
              {slotsRemaining} slot{slotsRemaining === 1 ? "" : "s"} left)
            </>
          )}
        </p>

        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#046c39] dark:text-[#8ef0c0]">
          <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
          Processed locally in browser Web Workers — files never leave your
          device
        </p>
      </div>

      {uploadStats && (
        <div
          role="status"
          aria-live="polite"
          className="space-y-2 rounded-2xl border border-[#1856FF]/20 bg-[#1856FF]/6 px-4 py-3 text-sm dark:border-[#1856FF]/25"
        >
          <div className="flex flex-wrap items-center gap-2 text-[#141414]/85 dark:text-white/80">
            <span>
              Last upload:{" "}
              <strong className="text-[#141414] dark:text-white">
                {uploadStats.addedCount}
              </strong>{" "}
              added, <strong>{uploadStats.duplicateCount}</strong> duplicates,{" "}
              <strong
                className={
                  uploadStats.invalidCount
                    ? "text-[#c81635] dark:text-[#fda4af]"
                    : ""
                }
              >
                {uploadStats.invalidCount}
              </strong>{" "}
              rejected
              {(uploadStats.truncatedCount ?? 0) > 0 && (
                <>
                  ,{" "}
                  <strong className="text-[#b45309] dark:text-[#fcd9a6]">
                    {uploadStats.truncatedCount}
                  </strong>{" "}
                  skipped (queue cap)
                </>
              )}
            </span>
          </div>

          {uploadStats.rejectedReasons.length > 0 && (
            <ul className="space-y-1 border-t border-black/8 pt-2 text-xs text-[#c81635] dark:border-white/10 dark:text-[#fda4af]">
              {uploadStats.rejectedReasons.map((reason, idx) => (
                <li key={`${idx}-${reason}`} className="flex items-start gap-1.5">
                  <AlertCircle
                    className="mt-0.5 size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
