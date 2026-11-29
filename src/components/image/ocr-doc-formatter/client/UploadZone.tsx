"use client";

import { ImageDropZone } from "@/components/image/shared/ImageDropZone";

interface UploadZoneProps {
  onFileSelected: (file: File) => void;
  disabled?: boolean;
  helperText?: string;
}

export default function UploadZone({
  onFileSelected,
  disabled = false,
  helperText = "PNG, JPEG, WebP, or BMP · up to 15 MB local OCR (5 MB cloud) · multi-column & table friendly",
}: UploadZoneProps) {
  return (
    <ImageDropZone
      inputId="ocr-doc-file-input"
      accept="image/png,image/jpeg,image/jpg,image/webp,image/bmp,image/gif"
      multiple={false}
      disabled={disabled}
      buttonLabel="Select document image"
      helperText={helperText}
      onFilesSelected={(files) => {
        if (files[0]) onFileSelected(files[0]);
      }}
    />
  );
}
