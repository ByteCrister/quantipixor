"use client";

import type React from "react";
import { useId, useRef, useState } from "react";
import { CloudUpload } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface ImageDropZoneProps {
  accept: string;
  onFilesSelected: (files: File[]) => void;
  multiple?: boolean;
  disabled?: boolean;
  buttonLabel?: string;
  helperText: string;
  className?: string;
  inputId?: string;
  wrapInCard?: boolean;
}

/**
 * Shared accessible drag-and-drop + browse zone used across single and batch
 * image tools. Preserves Quantipixor glassmorphic dashed dropzone styling.
 */
export function ImageDropZone({
  accept,
  onFilesSelected,
  multiple = false,
  disabled = false,
  buttonLabel = "Choose image",
  helperText,
  className,
  inputId,
  wrapInCard = true,
}: ImageDropZoneProps) {
  const fallbackId = useId();
  const controlId = inputId ?? `image-dropzone-${fallbackId}`;
  const helpId = `${controlId}-help`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled) return;
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      onFilesSelected(multiple ? files : [files[0]!]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0) {
      onFilesSelected(multiple ? files : [files[0]!]);
    }
    e.target.value = "";
  };

  const zone = (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        "relative rounded-3xl border-2 border-dashed p-8 text-center transition-all",
        disabled && "cursor-not-allowed opacity-65",
        isDragging && !disabled
          ? "border-[#1856FF] bg-[#1856FF]/8 shadow-[0_0_0_4px_rgba(24,86,255,0.12)]"
          : "border-[#3A344E]/20 bg-[color-mix(in_srgb,var(--surface)_85%,transparent)] backdrop-blur-md dark:border-white/10",
        !wrapInCard && className,
      )}
    >
      <input
        ref={inputRef}
        id={controlId}
        type="file"
        multiple={multiple}
        accept={accept}
        onChange={handleChange}
        disabled={disabled}
        aria-describedby={helpId}
        className="sr-only"
      />
      <CloudUpload
        className="mx-auto size-12 text-[#1856FF] opacity-90"
        strokeWidth={1.25}
        aria-hidden="true"
      />
      <label
        htmlFor={controlId}
        className={cn(
          "mt-4 block",
          disabled ? "cursor-not-allowed" : "cursor-pointer",
        )}
      >
        <span className="inline-flex min-h-10 items-center justify-center rounded-full bg-[#1856FF] px-6 py-2.5 text-sm font-semibold text-white shadow-[0_10px_28px_-6px_rgba(24,86,255,0.55)] ring-1 ring-white/20 transition hover:bg-[#0E4ADB] dark:ring-white/10">
          {buttonLabel}
        </span>
      </label>
      <p
        id={helpId}
        className="mt-3 text-sm text-[#141414]/65 dark:text-white/55"
      >
        {helperText}
      </p>
    </div>
  );

  if (!wrapInCard) return zone;

  return (
    <Card className={cn("mb-6 border-black/6 dark:border-white/10", className)}>
      <CardContent className="p-6">{zone}</CardContent>
    </Card>
  );
}
