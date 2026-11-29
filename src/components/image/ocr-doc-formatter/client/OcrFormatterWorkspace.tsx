"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Cloud,
  Cpu,
  Loader2,
  ScanText,
  SlidersHorizontal,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  SUPPORTED_MIME_TYPES,
} from "@/const/image-extensions.const";
import { buildLangString, type LanguageCode } from "@/const/languages.const";
import { toast } from "@/store/toastStore";
import { extractTextLocally } from "@/utils/image/ocr/ocr";
import type { LayoutReconstructionStats } from "@/utils/image/ocr/layout-reconstructor";
import { normalizeErrorMessage } from "@/utils/image/shared/errorNormalization";
import { getImageDimensions, type ImageDimensions } from "@/utils/image/shared/imageDimensions";
import { validateImage } from "@/utils/image/shared/validation";
import { cn } from "@/lib/utils";
import LanguageSelector from "./LanguageSelector";
import OutputPanel from "./OutputPanel";
import PreviewPanel from "./PreviewPanel";
import UploadZone from "./UploadZone";

type OcrEngine = "local" | "ocr-space" | "genai" | "cloudflare";

interface CapabilitiesState {
  local: boolean;
  ocrSpace: boolean;
  gemini: boolean;
  cloudflare: boolean;
}

interface OcrOutputState {
  html: string;
  plainText: string;
  confidence?: number;
  skewAngleDeg?: number;
  processingTimeMs?: number;
  stats?: LayoutReconstructionStats;
  engineLabel: string;
}

const OCR_ACCEPT_FORMATS = [
  ...SUPPORTED_MIME_TYPES,
  "image/jpg",
  "image/pjpeg",
] as const;

export default function OcrFormatterWorkspace() {
  const prefersReducedMotion = useReducedMotion();

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [dimensions, setDimensions] = useState<ImageDimensions | null>(null);

  const [selectedLangs, setSelectedLangs] = useState<LanguageCode[]>(["eng"]);
  const [engine, setEngine] = useState<OcrEngine>("local");
  const [enhanceScan, setEnhanceScan] = useState(true);
  const [autoDeskew, setAutoDeskew] = useState(true);

  const [capabilities, setCapabilities] = useState<CapabilitiesState>({
    local: true,
    ocrSpace: false,
    gemini: false,
    cloudflare: false,
  });

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<OcrOutputState | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  // Discover configured optional cloud engines gracefully
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/v1/ocr/capabilities", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CapabilitiesState | null) => {
        if (data) setCapabilities(data);
      })
      .catch(() => {
        // Default local-only mode remains active
      });
    return () => controller.abort();
  }, []);

  // Revoke object URL whenever replaced or unmounted
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Cancel active recognition if component unmounts
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleFileSelected = async (nextFile: File) => {
    const validation = validateImage(nextFile, {
      allowedFormats: OCR_ACCEPT_FORMATS,
      maxFileSizeMB: engine === "local" ? 15 : 5,
    });

    if (!validation.valid) {
      toast({ message: validation.error ?? "Invalid image file.", variant: "error" });
      setError(validation.error ?? "Invalid image file.");
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const nextUrl = URL.createObjectURL(nextFile);
    setFile(nextFile);
    setPreviewUrl(nextUrl);
    setOutput(null);
    setError(null);
    setDimensions(null);

    try {
      const dims = await getImageDimensions(nextFile);
      setDimensions(dims);
    } catch {
      // Non-fatal if preview image dimensions cannot be eagerly decoded
    }
  };

  const handleClear = () => {
    abortControllerRef.current?.abort();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl("");
    setDimensions(null);
    setOutput(null);
    setError(null);
    setProgress(0);
    setStatusLabel("");
  };

  const handleCancel = () => {
    abortControllerRef.current?.abort();
    setIsProcessing(false);
    setStatusLabel("Cancelled");
    toast({ message: "OCR processing cancelled.", variant: "info" });
  };

  const handleExtract = async () => {
    if (!file || isProcessing) return;

    const langsToUse: LanguageCode[] =
      selectedLangs.length > 0 ? selectedLangs : ["eng"];

    if (engine !== "local" && file.size > 5 * 1024 * 1024) {
      const msg = "Cloud OCR endpoints accept up to 5 MB files. Switch to Local OCR for files up to 15 MB.";
      setError(msg);
      toast({ message: msg, variant: "error" });
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsProcessing(true);
    setError(null);
    setProgress(engine === "local" ? 5 : 25);
    setStatusLabel(
      engine === "local"
        ? "Initializing local OCR pipeline..."
        : "Uploading image to selected cloud engine...",
    );

    try {
      if (engine === "local") {
        const result = await extractTextLocally(file, {
          langs: langsToUse,
          enhanceScan,
          autoDeskew,
          signal: controller.signal,
          onProgress: (pct, msg) => {
            setProgress(pct);
            setStatusLabel(msg);
          },
        });

        setOutput({
          html: result.html,
          plainText: result.plainText,
          confidence: result.confidence,
          skewAngleDeg: result.skewAngleDeg,
          processingTimeMs: result.processingTimeMs,
          stats: result.stats,
          engineLabel: "Local Tesseract v7",
        });
        toast({ message: "Text extracted locally in your browser.", variant: "success" });
      } else {
        const endpointMap: Record<Exclude<OcrEngine, "local">, string> = {
          "ocr-space": "/api/v1/ocr/ocr-space",
          genai: "/api/v1/ocr/genai",
          cloudflare: "/api/v1/ocr/cloudflare",
        };
        const labelMap: Record<Exclude<OcrEngine, "local">, string> = {
          "ocr-space": "OCR.Space Engine 2",
          genai: "Gemini Vision",
          cloudflare: "Cloudflare AI",
        };

        const body = new FormData();
        body.append("file", file);
        body.append("langs", buildLangString(langsToUse));

        const startedAt = performance.now();
        const res = await fetch(endpointMap[engine], {
          method: "POST",
          body,
          signal: controller.signal,
        });
        setProgress(85);
        setStatusLabel("Formatting extracted layout...");

        const payload = (await res.json()) as {
          success: boolean;
          html?: string;
          plainText?: string;
          error?: string;
          processingTimeMs?: number;
        };

        if (!res.ok || !payload.success) {
          throw new Error(payload.error || `Request failed (${res.status})`);
        }

        setProgress(100);
        setOutput({
          html: payload.html ?? "",
          plainText: payload.plainText ?? "",
          processingTimeMs:
            payload.processingTimeMs ?? Math.round(performance.now() - startedAt),
          engineLabel: labelMap[engine],
        });
        toast({ message: `Extracted via ${labelMap[engine]}.`, variant: "success" });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      const message = normalizeErrorMessage(
        err,
        "Could not extract text from this image.",
      );
      setError(message);
      toast({ message, variant: "error" });
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsProcessing(false);
    }
  };

  const availableEngines: Array<{
    id: OcrEngine;
    label: string;
    subtitle: string;
    enabled: boolean;
    badge: string;
  }> = [
    {
      id: "local",
      label: "Local Browser OCR",
      subtitle: "Private WASM · Multi-column & table layout",
      enabled: capabilities.local,
      badge: "Default",
    },
    ...(capabilities.ocrSpace
      ? [
          {
            id: "ocr-space" as const,
            label: "OCR.Space Cloud",
            subtitle: "Overlay boxes · Mixed language boost",
            enabled: true,
            badge: "Cloud",
          },
        ]
      : []),
    ...(capabilities.gemini
      ? [
          {
            id: "genai" as const,
            label: "Gemini Vision OCR",
            subtitle: "Semantic AI formatting · Handwriting",
            enabled: true,
            badge: "Cloud AI",
          },
        ]
      : []),
    ...(capabilities.cloudflare
      ? [
          {
            id: "cloudflare" as const,
            label: "Cloudflare Vision",
            subtitle: "Edge vision model",
            enabled: true,
            badge: "Cloud AI",
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Upload + Preview */}
        <div className="space-y-4 lg:col-span-7">
          {!file ? (
            <UploadZone onFileSelected={handleFileSelected} disabled={isProcessing} />
          ) : (
            <PreviewPanel
              file={file}
              previewUrl={previewUrl}
              dimensions={dimensions}
              disabled={isProcessing}
              onClear={handleClear}
            />
          )}
        </div>

        {/* Right: Configuration & Run */}
        <Card className="border-black/8 bg-white/85 shadow-lg backdrop-blur-md dark:border-white/12 dark:bg-white/5 lg:col-span-5">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center justify-between text-base font-semibold">
              <span className="flex items-center gap-2">
                <SlidersHorizontal
                  className="size-4 text-[#1856FF]"
                  aria-hidden="true"
                />
                OCR Configuration
              </span>
              <Badge variant="outline" className="font-mono text-[10px]">
                {engine === "local" ? "On-device" : "Cloud"}
              </Badge>
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-5">
            {/* Engine Selector */}
            <fieldset disabled={isProcessing} className="space-y-2">
              <legend className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#141414]/65 dark:text-white/65">
                {engine === "local" ? (
                  <Cpu className="size-3.5 text-[#07CA6B]" aria-hidden="true" />
                ) : (
                  <Cloud className="size-3.5 text-[#1856FF]" aria-hidden="true" />
                )}
                Recognition engine
              </legend>

              <div className="grid gap-2">
                {availableEngines.map((item) => {
                  const selected = engine === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setEngine(item.id)}
                      aria-pressed={selected}
                      className={cn(
                        "flex items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-all",
                        selected
                          ? "border-[#1856FF] bg-[#1856FF]/8 shadow-xs dark:bg-[#1856FF]/18"
                          : "border-black/10 bg-white/60 hover:border-[#1856FF]/35 dark:border-white/12 dark:bg-white/[0.03] dark:hover:border-white/25",
                      )}
                    >
                      <div className="min-w-0 pr-2">
                        <p className="text-xs font-semibold text-[#141414] dark:text-white">
                          {item.label}
                        </p>
                        <p className="truncate text-[11px] text-[#141414]/60 dark:text-white/60">
                          {item.subtitle}
                        </p>
                      </div>
                      <Badge
                        variant={selected ? "default" : "secondary"}
                        className="shrink-0 font-mono text-[10px]"
                      >
                        {item.badge}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Languages */}
            <LanguageSelector
              selectedLangs={selectedLangs}
              onChange={setSelectedLangs}
              disabled={isProcessing}
            />

            {/* Local preprocessing toggles */}
            {engine === "local" && (
              <div className="space-y-2 rounded-xl border border-black/8 bg-black/[0.025] p-3.5 dark:border-white/10 dark:bg-white/[0.03]">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#141414] dark:text-white">
                  <Sparkles className="size-3.5 text-[#07CA6B]" aria-hidden="true" />
                  Scan cleanup (recommended)
                </p>

                <label
                  htmlFor="ocr-enhance-scan"
                  className="flex cursor-pointer items-start gap-2.5 text-xs text-[#141414]/80 dark:text-white/80"
                >
                  <input
                    id="ocr-enhance-scan"
                    type="checkbox"
                    checked={enhanceScan}
                    onChange={(e) => setEnhanceScan(e.target.checked)}
                    disabled={isProcessing}
                    className="mt-0.5 size-4 rounded border-black/25 accent-[#1856FF]"
                  />
                  <span>
                    <strong className="font-medium">Enhance contrast & sharpness</strong>{" "}
                    (grayscale stretch + 3×3 crispness boost for shadows and small text)
                  </span>
                </label>

                <label
                  htmlFor="ocr-auto-deskew"
                  className="flex cursor-pointer items-start gap-2.5 text-xs text-[#141414]/80 dark:text-white/80"
                >
                  <input
                    id="ocr-auto-deskew"
                    type="checkbox"
                    checked={autoDeskew}
                    onChange={(e) => setAutoDeskew(e.target.checked)}
                    disabled={isProcessing || !enhanceScan}
                    className="mt-0.5 size-4 rounded border-black/25 accent-[#1856FF]"
                  />
                  <span>
                    <strong className="font-medium">Auto-deskew (±8° tilt)</strong>{" "}
                    aligns slanted mobile photos before reading
                  </span>
                </label>
              </div>
            )}

            {/* Progress bar */}
            {isProcessing && (
              <div className="space-y-1.5 rounded-xl border border-[#1856FF]/20 bg-[#1856FF]/5 p-3">
                <div className="flex items-center justify-between text-xs font-medium text-[#141414] dark:text-white">
                  <span className="truncate">{statusLabel}</span>
                  <span className="font-mono text-[11px]">{progress}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-label="OCR extraction progress"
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

            {/* Action buttons */}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                type="button"
                className="flex-1"
                disabled={!file || isProcessing}
                onClick={handleExtract}
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Extracting...
                  </>
                ) : (
                  <>
                    <ScanText className="size-4" aria-hidden="true" />
                    Extract & format text
                  </>
                )}
              </Button>

              {isProcessing && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCancel}
                >
                  <XCircle className="size-4" aria-hidden="true" />
                  Cancel
                </Button>
              )}
            </div>

            {/* Inline error banner */}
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

      {/* Extracted output */}
      <AnimatePresence mode="wait">
        {output && file && (
          <motion.div
            key={`${file.name}-${output.engineLabel}-${output.plainText.length}`}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          >
            <OutputPanel
              html={output.html}
              plainText={output.plainText}
              confidence={output.confidence}
              skewAngleDeg={output.skewAngleDeg}
              processingTimeMs={output.processingTimeMs}
              stats={output.stats}
              engineLabel={output.engineLabel}
              sourceFileName={file.name}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
