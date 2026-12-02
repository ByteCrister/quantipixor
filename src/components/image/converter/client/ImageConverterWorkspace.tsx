"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRightLeft,
  Download,
  ImageIcon,
  Loader2,
  RefreshCw,
  Scissors,
  X,
} from "lucide-react";

import { FILE_INPUT_ACCEPT, SUPPORTED_MIME_TYPES } from "@/const/image-extensions.const";
import { formatBytes } from "@/utils/image/shared/formatBytes";
import { validateImage } from "@/utils/image/shared/validation";
import { withExtension } from "@/utils/image/shared/filename";
import { downloadBlob } from "@/utils/image/shared/imageDownload";
import { getImageDimensions } from "@/utils/image/shared/imageDimensions";
import { blobToDataUrl } from "@/utils/image/shared/imageMetadata";
import { normalizeErrorMessage } from "@/utils/image/shared/errorNormalization";
import { inspectImageBinary } from "@/utils/image/compressors/engine/inspectImageBinary";
import {
  convertImageFile,
  disposeConverterWorker,
} from "@/utils/image/converters/convertImage";
import type {
  ConverterOutputMime,
  MatteColorOption,
} from "@/utils/image/converters/converterPipeline";
import cropImageFromPreview from "@/components/global/image-cropper/cropImageFromPreview";
import { ImageDropZone } from "@/components/image/shared/ImageDropZone";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "@/store/toastStore";
import { cn } from "@/lib/utils";
import type { CropSettings } from "@/types/index.types";
import { Base64ViewerCard } from "./Base64ViewerCard";
import { ConverterCropDialog } from "./ConverterCropDialog";

const AUTO_BASE64_THRESHOLD_BYTES = 8 * 1024 * 1024; // 8 MB

const OUTPUT_FORMAT_DEFS: readonly {
  label: string;
  mime: ConverterOutputMime;
  extension: string;
  supportsQuality: boolean;
  supportsAlpha: boolean;
}[] = [
  { label: "JPEG (MozJPEG)", mime: "image/jpeg", extension: "jpg", supportsQuality: true, supportsAlpha: false },
  { label: "PNG (Lossless OxiPNG)", mime: "image/png", extension: "png", supportsQuality: false, supportsAlpha: true },
  { label: "WebP (libwebp)", mime: "image/webp", extension: "webp", supportsQuality: true, supportsAlpha: true },
  { label: "AVIF (Universal)", mime: "image/avif", extension: "avif", supportsQuality: true, supportsAlpha: true },
  { label: "BMP (24-bit)", mime: "image/bmp", extension: "bmp", supportsQuality: false, supportsAlpha: false },
] as const;

const ALLOWED_INPUT_MIMES = [
  ...SUPPORTED_MIME_TYPES,
  "image/jfif",
] as const;

const INPUT_FORMAT_LABELS: Record<string, string> = {
  "image/jpeg": "JPEG",
  "image/jpg": "JPEG",
  "image/pjpeg": "JPEG",
  "image/jfif": "JPEG",
  "image/png": "PNG",
  "image/apng": "APNG",
  "image/webp": "WebP",
  "image/gif": "GIF",
  "image/bmp": "BMP",
  "image/x-ms-bmp": "BMP",
  "image/avif": "AVIF",
  "image/tiff": "TIFF",
  "image/x-tiff": "TIFF",
  "image/x-icon": "ICO",
  "image/vnd.microsoft.icon": "ICO",
  "image/ico": "ICO",
  "image/svg+xml": "SVG",
  "image/heic": "HEIC",
  "image/heif": "HEIF",
};

function labelForMime(mime: string | null): string {
  if (!mime) return "—";
  const base = mime.split(";")[0]?.trim().toLowerCase() ?? mime;
  return INPUT_FORMAT_LABELS[base] ?? base.split("/")[1]?.toUpperCase() ?? base;
}

function getExcludedOutputMime(sourceMime: string | null): ConverterOutputMime | null {
  if (!sourceMime) return null;
  const base = sourceMime.split(";")[0]?.trim().toLowerCase() ?? sourceMime;
  if (["image/jpeg", "image/jpg", "image/pjpeg", "image/jfif"].includes(base)) {
    return "image/jpeg";
  }
  if (["image/png", "image/apng"].includes(base)) {
    return "image/png";
  }
  if (base === "image/webp") return "image/webp";
  if (base === "image/avif") return "image/avif";
  if (base === "image/bmp" || base === "image/x-ms-bmp") return "image/bmp";
  return null;
}

const DEFAULT_CROP: CropSettings = {
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  frameSize: 72,
};

export default function ImageConverterWorkspace() {
  const targetFormatId = useId();
  const qualityInputId = useId();

  const [file, setFile] = useState<File | null>(null);
  const [originalPreviewUrl, setOriginalPreviewUrl] = useState<string | null>(null);
  const [detectedSourceMime, setDetectedSourceMime] = useState<string | null>(null);
  const [sourceDimensions, setSourceDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);

  const [selectedTargetFormat, setSelectedTargetFormat] =
    useState<ConverterOutputMime>("image/png");
  const [quality, setQuality] = useState<number>(92);
  const [matteColor, setMatteColor] = useState<MatteColorOption>("white");

  const [sourceDataUrl, setSourceDataUrl] = useState<string | null>(null);
  const [sourceBase64Deferred, setSourceBase64Deferred] = useState(false);

  const [convertedBlob, setConvertedBlob] = useState<Blob | null>(null);
  const [convertedPreviewUrl, setConvertedPreviewUrl] = useState<string | null>(null);
  const [convertedDataUrl, setConvertedDataUrl] = useState<string | null>(null);
  const [convertedMeta, setConvertedMeta] = useState<{
    width: number;
    height: number;
    strategy: string;
    durationMs: number;
  } | null>(null);

  const [includePrefix, setIncludePrefix] = useState(true);
  const [isConverting, setIsConverting] = useState(false);
  const [isCropping, setIsCropping] = useState(false);
  const [cropDialogOpen, setCropDialogOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [crop, setCrop] = useState<CropSettings>(DEFAULT_CROP);

  const originalUrlRef = useRef<string | null>(null);
  const convertedUrlRef = useRef<string | null>(null);
  const loadGenRef = useRef(0);
  const fileReadAbortRef = useRef<AbortController | null>(null);
  const convertAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      fileReadAbortRef.current?.abort();
      convertAbortRef.current?.abort();
      if (originalUrlRef.current) URL.revokeObjectURL(originalUrlRef.current);
      if (convertedUrlRef.current) URL.revokeObjectURL(convertedUrlRef.current);
      disposeConverterWorker();
    };
  }, []);

  const excludedOutputMime = getExcludedOutputMime(detectedSourceMime);
  const targetOptions = OUTPUT_FORMAT_DEFS.filter(
    (fmt) => fmt.mime !== excludedOutputMime,
  );
  const activeFormatDef =
    targetOptions.find((f) => f.mime === selectedTargetFormat) ??
    targetOptions[0] ??
    OUTPUT_FORMAT_DEFS[0]!;

  const mayHaveAlpha =
    detectedSourceMime !== "image/jpeg" &&
    detectedSourceMime !== "image/bmp" &&
    detectedSourceMime !== "image/x-ms-bmp";

  const readBase64ForSource = useCallback(
    (targetFile: File, generation: number) => {
      fileReadAbortRef.current?.abort();
      const controller = new AbortController();
      fileReadAbortRef.current = controller;
      setSourceBase64Deferred(false);

      void blobToDataUrl(targetFile, controller.signal)
        .then((dataUrl) => {
          if (generation !== loadGenRef.current) return;
          setSourceDataUrl(dataUrl);
        })
        .catch((err: unknown) => {
          if (err instanceof Error && err.name === "AbortError") return;
        });
    },
    [],
  );

  const processFile = useCallback(
    (selectedFile: File, options?: { silentLoadedToast?: boolean }) => {
      const validation = validateImage(selectedFile, {
        allowedFormats: ALLOWED_INPUT_MIMES,
      });

      if (!validation.valid || !validation.effectiveMime) {
        const msg =
          validation.error ??
          "Use a supported image type (JPEG, PNG, WebP, GIF, BMP, AVIF, TIFF, ICO, SVG).";
        setError(msg);
        toast({ variant: "error", title: "Unsupported file", message: msg });
        return;
      }

      fileReadAbortRef.current?.abort();
      convertAbortRef.current?.abort();

      if (originalUrlRef.current) URL.revokeObjectURL(originalUrlRef.current);
      if (convertedUrlRef.current) URL.revokeObjectURL(convertedUrlRef.current);
      originalUrlRef.current = null;
      convertedUrlRef.current = null;

      const gen = ++loadGenRef.current;

      setConvertedBlob(null);
      setConvertedPreviewUrl(null);
      setConvertedDataUrl(null);
      setConvertedMeta(null);
      setSourceDimensions(null);
      setError(null);
      setCrop(DEFAULT_CROP);

      const preview = URL.createObjectURL(selectedFile);
      originalUrlRef.current = preview;
      setFile(selectedFile);
      setOriginalPreviewUrl(preview);
      setDetectedSourceMime(validation.effectiveMime);
      setSourceDataUrl(null);

      // Compute default non-matching target format synchronously in event flow
      const initialExcluded = getExcludedOutputMime(validation.effectiveMime);
      setSelectedTargetFormat((prev) => {
        if (prev !== initialExcluded) return prev;
        return (
          OUTPUT_FORMAT_DEFS.find((f) => f.mime !== initialExcluded)?.mime ??
          "image/png"
        );
      });

      // Inspect magic bytes + natural dimensions asynchronously
      void Promise.all([
        inspectImageBinary(selectedFile, validation.effectiveMime).catch(() => null),
        getImageDimensions(selectedFile).catch(() => null),
      ]).then(([binaryInfo, dims]) => {
        if (gen !== loadGenRef.current) return;
        if (binaryInfo?.canonicalMime) {
          setDetectedSourceMime(binaryInfo.canonicalMime);
          const realExcluded = getExcludedOutputMime(binaryInfo.canonicalMime);
          setSelectedTargetFormat((prev) => {
            if (prev !== realExcluded) return prev;
            return (
              OUTPUT_FORMAT_DEFS.find((f) => f.mime !== realExcluded)?.mime ??
              "image/png"
            );
          });
        }
        if (dims) {
          setSourceDimensions(dims);
        }
      });

      if (selectedFile.size <= AUTO_BASE64_THRESHOLD_BYTES) {
        readBase64ForSource(selectedFile, gen);
      } else {
        setSourceBase64Deferred(true);
      }

      if (!options?.silentLoadedToast) {
        toast({
          variant: "success",
          title: "Image loaded",
          message:
            selectedFile.size <= AUTO_BASE64_THRESHOLD_BYTES
              ? `${selectedFile.name} · ${formatBytes(selectedFile.size)} — ready to convert.`
              : `${selectedFile.name} · ${formatBytes(selectedFile.size)} loaded.`,
        });
      }
    },
    [readBase64ForSource],
  );

  const handleConvert = async () => {
    if (!file) {
      setError("Select an image first.");
      return;
    }

    const targetMime = activeFormatDef.mime;
    if (excludedOutputMime && targetMime === excludedOutputMime) {
      setError("Choose a target format different from your source type.");
      toast({
        variant: "warning",
        title: "Invalid target",
        message: "Pick a format other than the uploaded image type.",
      });
      return;
    }

    convertAbortRef.current?.abort();
    const controller = new AbortController();
    convertAbortRef.current = controller;

    setIsConverting(true);
    setError(null);

    try {
      const result = await convertImageFile({
        file,
        sourceMime: detectedSourceMime,
        targetMime,
        quality: quality / 100,
        matteColor,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      const durationMs = result.durationMs;
      setConvertedBlob(result.blob);
      setConvertedMeta({
        width: result.width,
        height: result.height,
        strategy: result.strategy,
        durationMs,
      });

      if (convertedUrlRef.current) URL.revokeObjectURL(convertedUrlRef.current);
      const newPreviewUrl = URL.createObjectURL(result.blob);
      convertedUrlRef.current = newPreviewUrl;
      setConvertedPreviewUrl(newPreviewUrl);

      if (result.blob.size <= AUTO_BASE64_THRESHOLD_BYTES) {
        const dataUrl = await blobToDataUrl(result.blob, controller.signal);
        if (!controller.signal.aborted) {
          setConvertedDataUrl(dataUrl);
        }
      } else {
        setConvertedDataUrl(null);
      }

      toast({
        variant: "success",
        title: "Converted",
        message: `Output is ${labelForMime(targetMime)} (${formatBytes(result.blob.size)}) in ${durationMs} ms.`,
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        toast({
          variant: "info",
          title: "Cancelled",
          message: "Image conversion cancelled.",
        });
        return;
      }
      const message = normalizeErrorMessage(err, "Conversion failed.");
      setError(message);
      setConvertedBlob(null);
      setConvertedPreviewUrl(null);
      setConvertedDataUrl(null);
      setConvertedMeta(null);
      toast({
        variant: "error",
        title: "Conversion failed",
        message,
      });
    } finally {
      if (convertAbortRef.current === controller) {
        convertAbortRef.current = null;
      }
      setIsConverting(false);
    }
  };

  const handleCancelConvert = () => {
    convertAbortRef.current?.abort();
  };

  const handleApplyCrop = async () => {
    if (!file || !originalPreviewUrl || isCropping) return;
    const previousFile = file;
    try {
      setIsCropping(true);
      const blob = await cropImageFromPreview(
        originalPreviewUrl,
        file.name,
        crop,
      );
      const ext = blob.type === "image/png" ? "png" : "jpg";
      const croppedFile = new File([blob], withExtension(file.name, ext), {
        type: blob.type,
      });
      processFile(croppedFile, { silentLoadedToast: true });
      setCropDialogOpen(false);
      toast({
        variant: "success",
        title: "Crop applied",
        message: "Image updated for conversion.",
        action: {
          label: "Undo",
          onClick: () => {
            processFile(previousFile, { silentLoadedToast: true });
            toast({
              variant: "info",
              title: "Crop reverted",
              message: "Restored the previous image.",
            });
          },
        },
      });
    } catch {
      toast({
        variant: "error",
        title: "Crop failed",
        message: "Could not crop this image. Try again.",
      });
    } finally {
      setIsCropping(false);
    }
  };

  const handleDownload = () => {
    if (!convertedBlob) {
      setError("Convert the image before downloading.");
      return;
    }
    const targetExt = activeFormatDef.extension;
    const base =
      file?.name?.replace(/\.[^/.]+$/, "") || "image";
    const filename = `${base}_converted.${targetExt}`;
    downloadBlob(convertedBlob, filename);
    toast({
      variant: "info",
      title: "Download",
      message: `${filename} saved to your downloads folder.`,
    });
  };

  const copyToClipboard = async (
    data: string | null,
    kind: "source" | "output",
  ) => {
    if (!data) {
      toast({
        variant: "warning",
        title: "Nothing to copy",
        message:
          kind === "source"
            ? "Load an image first."
            : "Convert the image first.",
      });
      return;
    }
    const textToCopy = includePrefix ? data : (data.split(",")[1] ?? "");
    if (!textToCopy) {
      setError("Invalid Base64 data.");
      return;
    }
    try {
      await navigator.clipboard.writeText(textToCopy);
      toast({
        variant: "success",
        title: "Copied",
        message:
          kind === "source"
            ? "Source Base64 copied to clipboard."
            : "Converted Base64 copied to clipboard.",
      });
    } catch {
      setError("Clipboard permission denied.");
      toast({
        variant: "error",
        title: "Copy failed",
        message: "Allow clipboard access or copy manually from the field.",
      });
    }
  };

  const handleReset = () => {
    loadGenRef.current += 1;
    fileReadAbortRef.current?.abort();
    convertAbortRef.current?.abort();
    if (originalUrlRef.current) URL.revokeObjectURL(originalUrlRef.current);
    if (convertedUrlRef.current) URL.revokeObjectURL(convertedUrlRef.current);
    originalUrlRef.current = null;
    convertedUrlRef.current = null;
    setFile(null);
    setOriginalPreviewUrl(null);
    setSourceDimensions(null);
    setConvertedBlob(null);
    setConvertedPreviewUrl(null);
    setConvertedMeta(null);
    setSourceDataUrl(null);
    setSourceBase64Deferred(false);
    setConvertedDataUrl(null);
    setDetectedSourceMime(null);
    setError(null);
  };

  const handleGenerateConvertedBase64 = () => {
    if (!convertedBlob) return;
    void blobToDataUrl(convertedBlob)
      .then((dataUrl) => setConvertedDataUrl(dataUrl))
      .catch(() => {
        toast({
          variant: "error",
          title: "Base64 failed",
          message: "Could not encode output to Base64.",
        });
      });
  };

  return (
    <>
      <ConverterCropDialog
        open={cropDialogOpen}
        onOpenChange={setCropDialogOpen}
        fileName={file?.name ?? "Crop image"}
        previewUrl={originalPreviewUrl}
        crop={crop}
        onCropChange={setCrop}
        isCropping={isCropping}
        onApplyCrop={() => void handleApplyCrop()}
      />

      <ImageDropZone
        inputId="converter-file-upload"
        accept={FILE_INPUT_ACCEPT}
        onFilesSelected={(files) => {
          if (files[0]) processFile(files[0]);
        }}
        buttonLabel="Choose image"
        helperText="Drag and drop or browse · JPG, PNG, WebP, GIF, BMP, AVIF, TIFF, ICO, SVG…"
      />

      {error && (
        <div
          className="mb-6 flex gap-3 rounded-2xl border border-[#EA2143]/30 bg-[color-mix(in_srgb,var(--surface)_92%,#EA2143)] px-4 py-3 dark:bg-[#EA2143]/12"
          role="alert"
        >
          <AlertCircle
            className="mt-0.5 size-5 shrink-0 text-[#EA2143]"
            aria-hidden="true"
          />
          <p className="text-sm text-[#141414]/90 dark:text-white/90">{error}</p>
        </div>
      )}

      {file && originalPreviewUrl && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          <div className="grid gap-6 lg:grid-cols-2">
            {/* ── Original Card ── */}
            <Card className="border-black/6 dark:border-white/10">
              <CardContent className="p-5">
                <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-[#141414] dark:text-white">
                  <ImageIcon className="size-5 text-[#1856FF]" aria-hidden="true" />
                  Original
                </h2>
                <div className="flex justify-center rounded-2xl bg-[#3A344E]/5 p-3 dark:bg-white/5">
                  {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
                  <img
                    src={originalPreviewUrl}
                    alt={`Original image preview: ${file.name}`}
                    className="max-h-64 max-w-full object-contain"
                  />
                </div>
                <div className="mt-3 flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCropDialogOpen(true)}
                  >
                    <Scissors className="size-4" aria-hidden="true" />
                    Crop image
                  </Button>
                </div>
                <dl className="mt-4 space-y-1 text-sm text-[#141414]/75 dark:text-white/70">
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#3A344E]/80 dark:text-white/45">Name</dt>
                    <dd className="max-w-[65%] truncate font-mono text-xs">
                      {file.name}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#3A344E]/80 dark:text-white/45">Size</dt>
                    <dd>{formatBytes(file.size)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#3A344E]/80 dark:text-white/45">Detected</dt>
                    <dd>{labelForMime(detectedSourceMime)}</dd>
                  </div>
                  {sourceDimensions && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#3A344E]/80 dark:text-white/45">Dimensions</dt>
                      <dd className="font-mono text-xs">
                        {sourceDimensions.width} × {sourceDimensions.height} px
                      </dd>
                    </div>
                  )}
                </dl>
              </CardContent>
            </Card>

            {/* ── Convert To Card ── */}
            <Card className="border-black/6 dark:border-white/10">
              <CardContent className="space-y-4 p-5">
                <h2 className="flex items-center gap-2 text-lg font-semibold text-[#141414] dark:text-white">
                  <ArrowRightLeft className="size-5 text-[#1856FF]" aria-hidden="true" />
                  Convert to
                </h2>
                <p className="text-xs text-[#141414]/55 dark:text-white/45">
                  Target formats exclude your source type so you always pick a real
                  conversion. Processing runs in a Web Worker.
                </p>

                <div>
                  <label
                    htmlFor={targetFormatId}
                    className="mb-2 block text-sm font-semibold text-[#141414] dark:text-white"
                  >
                    Target format
                  </label>
                  <select
                    id={targetFormatId}
                    className={cn(
                      "w-full rounded-xl border border-black/8 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] px-3 py-2.5 text-sm text-[#141414] outline-none",
                      "focus:border-[#1856FF]/50 focus:ring-2 focus:ring-[#1856FF]/25",
                      "dark:border-white/10 dark:bg-white/4 dark:text-white",
                    )}
                    value={activeFormatDef.mime}
                    onChange={(e) =>
                      setSelectedTargetFormat(e.target.value as ConverterOutputMime)
                    }
                  >
                    {targetOptions.map((fmt) => (
                      <option key={fmt.mime} value={fmt.mime}>
                        {fmt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {activeFormatDef.supportsQuality && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label
                        htmlFor={qualityInputId}
                        className="text-sm font-semibold text-[#141414] dark:text-white"
                      >
                        Quality
                      </label>
                      <span className="font-mono text-xs text-[#1856FF]">
                        {quality}%{activeFormatDef.mime === "image/webp" && quality >= 99 ? " (Lossless)" : ""}
                      </span>
                    </div>
                    <input
                      id={qualityInputId}
                      type="range"
                      min={10}
                      max={100}
                      step={1}
                      value={quality}
                      onChange={(e) => setQuality(Number(e.target.value))}
                      className="h-2 w-full cursor-pointer accent-[#1856FF]"
                    />
                  </div>
                )}

                {!activeFormatDef.supportsAlpha && mayHaveAlpha && (
                  <div className="space-y-2 rounded-xl border border-black/8 bg-black/2 p-3 dark:border-white/10 dark:bg-white/3">
                    <p className="text-xs font-semibold text-[#141414]/80 dark:text-white/80">
                      Transparency matte ({activeFormatDef.extension.toUpperCase()} has no alpha)
                    </p>
                    <div className="flex gap-2">
                      {(["white", "black"] as const).map((color) => (
                        <button
                          key={color}
                          type="button"
                          onClick={() => setMatteColor(color)}
                          aria-pressed={matteColor === color}
                          className={cn(
                            "flex-1 rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition",
                            matteColor === color
                              ? "border-[#1856FF] bg-[#1856FF]/12 text-[#1856FF]"
                              : "border-black/10 text-[#141414]/70 hover:border-[#1856FF]/40 dark:border-white/10 dark:text-white/70",
                          )}
                        >
                          {color} background
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="lg"
                    className="flex-1"
                    disabled={isConverting || !file}
                    onClick={() => void handleConvert()}
                  >
                    {isConverting ? (
                      <>
                        <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                        Converting…
                      </>
                    ) : (
                      <>
                        <RefreshCw className="size-5" aria-hidden="true" />
                        Convert
                      </>
                    )}
                  </Button>
                  {isConverting && (
                    <Button
                      type="button"
                      size="lg"
                      variant="outline"
                      onClick={handleCancelConvert}
                      aria-label="Cancel conversion"
                    >
                      <X className="size-5" aria-hidden="true" />
                    </Button>
                  )}
                </div>

                {convertedPreviewUrl && convertedBlob && (
                  <div className="border-t border-black/6 pt-4 dark:border-white/10">
                    <h3 className="mb-2 font-medium text-[#141414] dark:text-white">
                      Output preview
                    </h3>
                    <div className="flex justify-center rounded-2xl bg-[#3A344E]/5 p-3 dark:bg-white/5">
                      {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
                      <img
                        src={convertedPreviewUrl}
                        alt={`Converted ${activeFormatDef.extension.toUpperCase()} preview`}
                        className="max-h-48 max-w-full object-contain"
                      />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-[#141414]/70 dark:text-white/65">
                      <div className="space-y-0.5">
                        <p>Size: {formatBytes(convertedBlob.size)}</p>
                        {convertedMeta && (
                          <p className="font-mono text-[11px] text-[#141414]/50 dark:text-white/45">
                            {convertedMeta.width}×{convertedMeta.height} · {convertedMeta.strategy} · {convertedMeta.durationMs} ms
                          </p>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleDownload}
                      >
                        <Download className="size-4" aria-hidden="true" />
                        Download
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Base64ViewerCard
            title="Source Base64"
            dataUrl={sourceDataUrl}
            includePrefix={includePrefix}
            onIncludePrefixChange={setIncludePrefix}
            showPrefixToggle
            isLargeDeferred={sourceBase64Deferred}
            onGenerate={() => readBase64ForSource(file, loadGenRef.current)}
            onCopy={() => void copyToClipboard(sourceDataUrl, "source")}
            copyLabel="Copy source"
            highlighted
            description="Shown automatically for files up to 8 MB (or generated on demand for larger files). Full string is copyable."
          />

          {(convertedDataUrl || (convertedBlob && convertedBlob.size > AUTO_BASE64_THRESHOLD_BYTES)) && (
            <Base64ViewerCard
              title="Converted Base64"
              dataUrl={convertedDataUrl}
              includePrefix={includePrefix}
              isLargeDeferred={!convertedDataUrl}
              onGenerate={handleGenerateConvertedBase64}
              onCopy={() => void copyToClipboard(convertedDataUrl, "output")}
              copyLabel="Copy output"
            />
          )}
        </motion.div>
      )}

      {file && (
        <div className="mt-8 flex justify-center">
          <Button type="button" variant="ghost" size="sm" onClick={handleReset}>
            Upload a different image
          </Button>
        </div>
      )}
    </>
  );
}
