"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Cloud,
  Cpu,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Scissors,
  Sparkles,
  Upload,
  XCircle,
} from "lucide-react";
import CropImage from "@/components/global/image-cropper/CropImage";
import cropImageFromPreview from "@/components/global/image-cropper/cropImageFromPreview";
import { ImageDropZone } from "@/components/image/shared/ImageDropZone";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SUPPORTED_MIME_TYPES } from "@/const/image-extensions.const";
import { toast } from "@/store/toastStore";
import type { CropSettings } from "@/types/index.types";
import {
  BgRemovalCapacityError,
  checkCloudBgRemovalAvailable,
  removeBackground,
  type RemoveBgEngineMode,
} from "@/utils/image/rmbg/removeBgService";
import { normalizeErrorMessage } from "@/utils/image/shared/errorNormalization";
import { formatBytes } from "@/utils/image/shared/formatBytes";
import {
  getImageDimensions,
  type ImageDimensions,
} from "@/utils/image/shared/imageDimensions";
import { validateImage } from "@/utils/image/shared/validation";
import { cn } from "@/lib/utils";
import BgResultPreview from "./BgResultPreview";
import OutOfMemoryDialog from "./OutOfMemoryDialog";

const DEFAULT_CROP: CropSettings = {
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  frameSize: 92,
};

const ACCEPT_FORMATS = [
  ...SUPPORTED_MIME_TYPES,
  "image/jpg",
  "image/pjpeg",
] as const;

export default function RemoveBgWorkspace() {
  const prefersReducedMotion = useReducedMotion();

  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [workingFile, setWorkingFile] = useState<File | null>(null);
  const [workingUrl, setWorkingUrl] = useState<string>("");
  const [dimensions, setDimensions] = useState<ImageDimensions | null>(null);
  const [crop, setCrop] = useState<CropSettings>(DEFAULT_CROP);
  const [isCropping, setIsCropping] = useState(false);

  const [mode, setMode] = useState<RemoveBgEngineMode>("local");
  const [cloudAvailable, setCloudAvailable] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultUrl, setResultUrl] = useState<string>("");
  const [engineLabel, setEngineLabel] = useState("");
  const [processingTimeMs, setProcessingTimeMs] = useState<number | null>(null);

  const [oomDialogOpen, setOomDialogOpen] = useState(false);
  const [oomMessage, setOomMessage] = useState<string | undefined>(undefined);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    void checkCloudBgRemovalAvailable().then(setCloudAvailable);
  }, []);

  useEffect(() => {
    return () => {
      if (workingUrl) URL.revokeObjectURL(workingUrl);
    };
  }, [workingUrl]);

  useEffect(() => {
    return () => {
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    };
  }, [resultUrl]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const loadWorkingFile = async (nextFile: File) => {
    if (workingUrl) URL.revokeObjectURL(workingUrl);
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    const nextUrl = URL.createObjectURL(nextFile);
    setWorkingFile(nextFile);
    setWorkingUrl(nextUrl);
    setResultBlob(null);
    setResultUrl("");
    setCrop(DEFAULT_CROP);
    setError(null);
    setProcessingTimeMs(null);

    try {
      const dims = await getImageDimensions(nextFile);
      setDimensions(dims);
    } catch {
      setDimensions(null);
    }
  };

  const handleFilesSelected = async (files: File[]) => {
    const file = files[0];
    if (!file) return;

    const validation = validateImage(file, {
      allowedFormats: ACCEPT_FORMATS,
      maxFileSizeMB: mode === "local" ? 12 : 5,
    });

    if (!validation.valid) {
      toast({ message: validation.error ?? "Invalid image file.", variant: "error" });
      setError(validation.error ?? "Invalid image file.");
      return;
    }

    abortRef.current?.abort();
    setOriginalFile(file);
    await loadWorkingFile(file);
  };

  const handleApplyCrop = async () => {
    if (!workingUrl || !workingFile || isCropping || isProcessing) return;
    setIsCropping(true);
    try {
      const croppedBlob = await cropImageFromPreview(
        workingUrl,
        workingFile.name,
        crop,
        { mimeType: "auto", quality: 0.94 },
      );
      const croppedFile = new File([croppedBlob], workingFile.name, {
        type: croppedBlob.type || workingFile.type || "image/png",
      });
      await loadWorkingFile(croppedFile);
      toast({ message: "Crop applied to working image.", variant: "success" });
    } catch (err) {
      toast({
        message: normalizeErrorMessage(err, "Failed to apply crop."),
        variant: "error",
      });
    } finally {
      setIsCropping(false);
    }
  };

  const handleResetCrop = async () => {
    if (!originalFile || isProcessing) return;
    await loadWorkingFile(originalFile);
    toast({ message: "Restored original uncropped image.", variant: "info" });
  };

  const handleClear = () => {
    abortRef.current?.abort();
    if (workingUrl) URL.revokeObjectURL(workingUrl);
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setOriginalFile(null);
    setWorkingFile(null);
    setWorkingUrl("");
    setDimensions(null);
    setResultBlob(null);
    setResultUrl("");
    setCrop(DEFAULT_CROP);
    setError(null);
    setProgress(0);
    setStatusText("");
  };

  const runRemoval = async (targetMode: RemoveBgEngineMode) => {
    if (!workingFile || isProcessing) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setResultBlob(null);
    setResultUrl("");
    setError(null);
    setIsProcessing(true);
    setProgress(5);
    setStatusText(
      targetMode === "local"
        ? "Initializing local segmentation worker..."
        : "Uploading to Cloud BRIA 2.0...",
    );

    try {
      const outcome = await removeBackground(workingFile, workingFile.name, {
        mode: targetMode,
        signal: controller.signal,
        onProgress: (pct, msg) => {
          setProgress(pct);
          setStatusText(msg);
        },
      });

      const outUrl = URL.createObjectURL(outcome.blob);
      setResultBlob(outcome.blob);
      setResultUrl(outUrl);
      setEngineLabel(outcome.engineLabel);
      setProcessingTimeMs(outcome.processingTimeMs);
      toast({ message: `Background removed via ${outcome.engineLabel}.`, variant: "success" });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (err instanceof BgRemovalCapacityError) {
        setOomMessage(err.message);
        setOomDialogOpen(true);
        setError(err.message);
        return;
      }
      const message = normalizeErrorMessage(
        err,
        "Background removal failed for this image.",
      );
      setError(message);
      toast({ message, variant: "error" });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsProcessing(false);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setIsProcessing(false);
    setStatusText("Cancelled");
    toast({ message: "Background removal cancelled.", variant: "info" });
  };

  return (
    <div className="space-y-6">
      {!workingFile ? (
        <ImageDropZone
          inputId="remove-bg-file-input"
          accept="image/*"
          multiple={false}
          disabled={isProcessing}
          buttonLabel="Choose image"
          helperText="PNG, JPEG, WebP, or AVIF · up to 12 MB locally (zero server uploads) · portraits, products & illustrations"
          onFilesSelected={handleFilesSelected}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          {/* Left: Crop / Preview Card */}
          <Card className="border-black/8 bg-white/85 shadow-sm backdrop-blur-md dark:border-white/12 dark:bg-white/5">
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
              <CardTitle className="flex items-center gap-2 text-base font-semibold">
                <ImageIcon className="size-4 text-[#1856FF]" aria-hidden="true" />
                Frame subject (optional)
              </CardTitle>
              <Badge variant="outline" className="font-mono text-[10px]">
                {dimensions
                  ? `${dimensions.width} × ${dimensions.height} px`
                  : formatBytes(workingFile.size)}
              </Badge>
            </CardHeader>

            <CardContent className="space-y-3">
              <CropImage
                imageUrl={workingUrl}
                imageAlt={`Upload for background removal: ${workingFile.name}`}
                crop={crop}
                onCropChange={setCrop}
                minFrameSize={40}
                maxFrameSize={100}
              />

              <p className="truncate font-mono text-xs text-[#141414]/60 dark:text-white/60">
                {workingFile.name} · {formatBytes(workingFile.size)}
              </p>
            </CardContent>
          </Card>

          {/* Right: Mode, Crop & Process Sidebar */}
          <Card className="h-fit border-black/8 bg-white/85 shadow-sm backdrop-blur-md dark:border-white/12 dark:bg-white/5">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold">
                AI Processing Controls
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Engine Selector */}
              <fieldset disabled={isProcessing} className="space-y-2">
                <legend className="text-xs font-semibold uppercase tracking-[0.12em] text-[#141414]/65 dark:text-white/65">
                  Segmentation Engine
                </legend>

                <button
                  type="button"
                  onClick={() => setMode("local")}
                  aria-pressed={mode === "local"}
                  className={cn(
                    "flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-all",
                    mode === "local"
                      ? "border-[#1856FF] bg-[#1856FF]/8 dark:bg-[#1856FF]/18"
                      : "border-black/10 hover:border-[#1856FF]/35 dark:border-white/12 dark:hover:border-white/25",
                  )}
                >
                  <div className="min-w-0 pr-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-[#141414] dark:text-white">
                      <Cpu className="size-3.5 text-[#07CA6B]" aria-hidden="true" />
                      Local Browser AI
                    </p>
                    <p className="truncate text-[11px] text-[#141414]/60 dark:text-white/60">
                      RMBG-1.4 · WebGPU / WASM · Private
                    </p>
                  </div>
                  <Badge
                    variant={mode === "local" ? "default" : "secondary"}
                    className="font-mono text-[10px]"
                  >
                    Default
                  </Badge>
                </button>

                {cloudAvailable && (
                  <button
                    type="button"
                    onClick={() => setMode("cloud")}
                    aria-pressed={mode === "cloud"}
                    className={cn(
                      "flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-all",
                      mode === "cloud"
                        ? "border-[#1856FF] bg-[#1856FF]/8 dark:bg-[#1856FF]/18"
                        : "border-black/10 hover:border-[#1856FF]/35 dark:border-white/12 dark:hover:border-white/25",
                    )}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-[#141414] dark:text-white">
                        <Cloud className="size-3.5 text-[#1856FF]" aria-hidden="true" />
                        Cloud BRIA 2.0 HD
                      </p>
                      <p className="truncate text-[11px] text-[#141414]/60 dark:text-white/60">
                        Remote GPU space · max 5 MB
                      </p>
                    </div>
                    <Badge
                      variant={mode === "cloud" ? "default" : "secondary"}
                      className="font-mono text-[10px]"
                    >
                      Cloud
                    </Badge>
                  </button>
                )}
              </fieldset>

              {/* Crop tools */}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isProcessing || isCropping}
                  onClick={handleResetCrop}
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Reset crop
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isProcessing || isCropping}
                  onClick={handleApplyCrop}
                >
                  {isCropping ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Scissors className="size-3.5" aria-hidden="true" />
                  )}
                  Apply crop
                </Button>
              </div>

              {/* Progress indicator */}
              {isProcessing && (
                <div className="space-y-1.5 rounded-xl border border-[#1856FF]/20 bg-[#1856FF]/5 p-3">
                  <div className="flex items-center justify-between text-xs font-medium text-[#141414] dark:text-white">
                    <span className="truncate">{statusText}</span>
                    <span className="font-mono text-[11px]">{progress}%</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Background removal progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress}
                    className="h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15"
                  >
                    <div
                      className="h-full rounded-full bg-linear-to-r from-[#1856FF] to-[#07CA6B] transition-[width] duration-200"
                      style={{ width: `${Math.max(4, progress)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Primary action */}
              <div className="space-y-2">
                <Button
                  type="button"
                  className="w-full"
                  disabled={isProcessing || isCropping}
                  onClick={() => runRemoval(mode)}
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      Segmenting subject...
                    </>
                  ) : (
                    <>
                      <Sparkles className="size-4" aria-hidden="true" />
                      Remove background
                    </>
                  )}
                </Button>

                {isProcessing && (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={handleCancel}
                  >
                    <XCircle className="size-4" aria-hidden="true" />
                    Cancel
                  </Button>
                )}

                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  disabled={isProcessing}
                  onClick={handleClear}
                >
                  <Upload className="size-4" aria-hidden="true" />
                  Select new image
                </Button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Result Preview */}
      <AnimatePresence mode="wait">
        {resultBlob && resultUrl && workingFile && (
          <motion.div
            key={`${workingFile.name}-${resultBlob.size}-${engineLabel}`}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          >
            <BgResultPreview
              originalUrl={workingUrl}
              resultUrl={resultUrl}
              resultBlob={resultBlob}
              sourceFileName={workingFile.name}
              dimensions={dimensions}
              engineLabel={engineLabel}
              processingTimeMs={processingTimeMs}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <OutOfMemoryDialog
        open={oomDialogOpen}
        message={oomMessage}
        canSwitchToLocal={mode === "cloud"}
        onSwitchToLocal={() => {
          setMode("local");
          void runRemoval("local");
        }}
        onClose={() => setOomDialogOpen(false)}
      />
    </div>
  );
}
