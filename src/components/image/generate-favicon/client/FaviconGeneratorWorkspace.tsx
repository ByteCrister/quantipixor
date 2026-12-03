"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { AlertCircle, CloudUpload, Layers, ShieldCheck, Sparkles } from "lucide-react";

import { ImageDropZone } from "@/components/image/shared/ImageDropZone";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "@/store/toastStore";
import { inspectImageBinary } from "@/utils/image/compressors/engine/inspectImageBinary";
import {
  decodeFaviconSource,
  DEFAULT_FAVICON_DESIGN,
  DEFAULT_FAVICON_PACKAGE_CONFIG,
  renderLiveFaviconPreviews,
  type DecodedFaviconSource,
  type FaviconDesignSettings,
  type FaviconPackageConfig,
  type FaviconPackageResult,
} from "@/utils/image/favicons/faviconPipeline";
import { generateFaviconPackage } from "@/utils/image/favicons/faviconWorkerClient";
import { createHighResSvgBlob, parseSvgInfo } from "@/utils/image/favicons/svgHelpers";
import {
  createCanvasSurface,
  releaseCanvasSurface,
} from "@/utils/image/shared/canvasHelpers";
import { normalizeErrorMessage } from "@/utils/image/shared/errorNormalization";
import { downloadBlob } from "@/utils/image/shared/imageDownload";
import { validateImage } from "@/utils/image/shared/validation";
import { FaviconComposer, type LoadedSourceMeta } from "./FaviconComposer";
import { FaviconConfigPanel } from "./FaviconConfigPanel";
import { FaviconExportPanel } from "./FaviconExportPanel";
import {
  FaviconPreviewPanel,
  type LivePreviewAssetItem,
} from "./FaviconPreviewPanel";

const FAVICON_VALIDATION = {
  allowedFormats: [
    "image/png",
    "image/apng",
    "image/jpeg",
    "image/jpg",
    "image/pjpeg",
    "image/jfif",
    "image/webp",
    "image/svg+xml",
    "image/avif",
    "image/gif",
    "image/bmp",
    "image/x-ms-bmp",
    "image/x-icon",
    "image/vnd.microsoft.icon",
    "image/ico",
  ],
  maxFileSizeMB: 10,
} as const;

const FILE_ACCEPT =
  "image/png,image/jpeg,image/webp,image/svg+xml,image/avif,image/gif,image/bmp,image/x-icon,.png,.jpg,.jpeg,.webp,.svg,.avif,.gif,.bmp,.ico";

const MAX_SOURCE_PIXELS = 100_000_000; // 100 MP decompression bomb guard
const MAX_WORKING_SIDE = 2048;

interface LivePreviewState {
  previews: LivePreviewAssetItem[];
  iosPreviewUrl: string | null;
  maskablePreviewUrl: string | null;
}

/**
 * Downscales massive >2048px raster sources once on upload so live previews
 * stay instant without hurting 1024px export sharpness or 4x crop fidelity.
 */
async function createWorkingDrawable(
  decoded: DecodedFaviconSource,
): Promise<{
  drawable: ImageBitmap | HTMLImageElement;
  close: () => void;
}> {
  const maxSide = Math.max(decoded.width, decoded.height);
  if (maxSide <= MAX_WORKING_SIDE) {
    return { drawable: decoded.drawable, close: decoded.close };
  }

  const scale = MAX_WORKING_SIDE / maxSide;
  const targetW = Math.max(1, Math.round(decoded.width * scale));
  const targetH = Math.max(1, Math.round(decoded.height * scale));
  const { canvas, ctx } = createCanvasSurface(targetW, targetH);

  try {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(decoded.drawable, 0, 0, targetW, targetH);
    decoded.close();

    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(canvas);
      releaseCanvasSurface(canvas);
      return {
        drawable: bitmap,
        close: () => bitmap.close(),
      };
    }

    // Fallback: keep canvas if createImageBitmap unavailable (not expected in modern browsers)
    return {
      drawable: canvas as unknown as HTMLImageElement,
      close: () => releaseCanvasSurface(canvas),
    };
  } catch (err) {
    releaseCanvasSurface(canvas);
    decoded.close();
    throw err;
  }
}

function getSettingsSignature(
  file: File | null,
  design: FaviconDesignSettings,
  packageConfig: FaviconPackageConfig,
): string {
  if (!file) return "";
  return JSON.stringify([
    file.name,
    file.size,
    file.lastModified,
    design,
    packageConfig,
  ]);
}

export default function FaviconGeneratorWorkspace() {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceMeta, setSourceMeta] = useState<LoadedSourceMeta | null>(null);
  const [composerPreviewUrl, setComposerPreviewUrl] = useState<string | null>(null);

  const [design, setDesign] = useState<FaviconDesignSettings>(DEFAULT_FAVICON_DESIGN);
  const [packageConfig, setPackageConfig] = useState<FaviconPackageConfig>(
    DEFAULT_FAVICON_PACKAGE_CONFIG,
  );

  const [livePreviewState, setLivePreviewState] = useState<LivePreviewState>({
    previews: [],
    iosPreviewUrl: null,
    maskablePreviewUrl: null,
  });
  const [isRenderingPreviews, setIsRenderingPreviews] = useState(false);

  const [isValidatingFile, setIsValidatingFile] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedPack, setGeneratedPack] = useState<FaviconPackageResult | null>(
    null,
  );
  const [builtSignature, setBuiltSignature] = useState<string>("");
  const [isWorkspaceDragging, setIsWorkspaceDragging] = useState(false);

  const replaceInputRef = useRef<HTMLInputElement>(null);
  const composerUrlRef = useRef<string | null>(null);
  const liveUrlsRef = useRef<string[]>([]);
  const workingSourceRef = useRef<{
    drawable: ImageBitmap | HTMLImageElement;
    width: number;
    height: number;
    close: () => void;
  } | null>(null);

  const loadEpochRef = useRef(0);
  const previewSeqRef = useRef(0);
  const generateAbortRef = useRef<AbortController | null>(null);
  const dragDepthRef = useRef(0);

  const revokeLiveUrls = useCallback(() => {
    for (const url of liveUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    liveUrlsRef.current = [];
  }, []);

  const disposeWorkingSource = useCallback(() => {
    if (workingSourceRef.current) {
      try {
        workingSourceRef.current.close();
      } catch {
        // ignore
      }
      workingSourceRef.current = null;
    }
  }, []);

  const cleanupAllResources = useCallback(() => {
    loadEpochRef.current += 1;
    previewSeqRef.current += 1;
    generateAbortRef.current?.abort();
    generateAbortRef.current = null;

    if (composerUrlRef.current) {
      URL.revokeObjectURL(composerUrlRef.current);
      composerUrlRef.current = null;
    }
    revokeLiveUrls();
    disposeWorkingSource();
  }, [disposeWorkingSource, revokeLiveUrls]);

  useEffect(() => {
    return () => {
      cleanupAllResources();
    };
  }, [cleanupAllResources]);

  const applyFile = useCallback(
    async (file: File) => {
      const validation = validateImage(file, FAVICON_VALIDATION);
      if (!validation.valid) {
        const msg = validation.error ?? "Invalid file.";
        setError(msg);
        toast({ variant: "error", title: "Unsupported file", message: msg });
        return;
      }

      const epoch = ++loadEpochRef.current;
      generateAbortRef.current?.abort();
      generateAbortRef.current = null;
      setIsGenerating(false);
      setIsValidatingFile(true);
      setError(null);

      try {
        const binaryInfo = await inspectImageBinary(
          file,
          validation.effectiveMime,
        ).catch(() => null);
        if (epoch !== loadEpochRef.current) return;

        const canonicalMime =
          binaryInfo?.canonicalMime ?? validation.effectiveMime ?? file.type;
        const isSvg =
          canonicalMime === "image/svg+xml" ||
          file.name.toLowerCase().endsWith(".svg");

        let svgPreviewBlob: Blob | null = null;
        if (isSvg) {
          const svgText = await file.text();
          if (epoch !== loadEpochRef.current) return;
          if (!parseSvgInfo(svgText)) {
            throw new Error(
              `“${file.name}” does not contain a valid <svg> element.`,
            );
          }
          svgPreviewBlob = createHighResSvgBlob(svgText, 1024)?.blob ?? null;
        }

        const decoded = await decodeFaviconSource(file, isSvg);
        if (epoch !== loadEpochRef.current) {
          decoded.close();
          return;
        }

        if (decoded.width <= 0 || decoded.height <= 0) {
          decoded.close();
          throw new Error(`“${file.name}” has invalid image dimensions.`);
        }
        if (decoded.width * decoded.height > MAX_SOURCE_PIXELS) {
          decoded.close();
          throw new Error(
            `Image resolution (${decoded.width}×${decoded.height}) exceeds the 100 MP browser safety limit.`,
          );
        }

        const naturalWidth = decoded.width;
        const naturalHeight = decoded.height;
        const working = await createWorkingDrawable(decoded);
        if (epoch !== loadEpochRef.current) {
          working.close();
          return;
        }

        const workingWidth =
          working.drawable instanceof HTMLImageElement
            ? working.drawable.naturalWidth || naturalWidth
            : working.drawable.width || naturalWidth;
        const workingHeight =
          working.drawable instanceof HTMLImageElement
            ? working.drawable.naturalHeight || naturalHeight
            : working.drawable.height || naturalHeight;

        // Swap in verified resources only after decode fully succeeds
        if (composerUrlRef.current) {
          URL.revokeObjectURL(composerUrlRef.current);
        }
        revokeLiveUrls();
        disposeWorkingSource();

        const nextComposerUrl = URL.createObjectURL(svgPreviewBlob ?? file);
        composerUrlRef.current = nextComposerUrl;
        workingSourceRef.current = {
          drawable: working.drawable,
          width: workingWidth,
          height: workingHeight,
          close: working.close,
        };

        setSourceFile(file);
        setComposerPreviewUrl(nextComposerUrl);
        setSourceMeta({
          name: file.name,
          sizeBytes: file.size,
          width: naturalWidth,
          height: naturalHeight,
          canonicalMime,
          isSvg,
          isAnimated: Boolean(binaryInfo?.isAnimated),
        });
        setDesign(DEFAULT_FAVICON_DESIGN);
        setGeneratedPack(null);
        setBuiltSignature("");
      } catch (err: unknown) {
        if (epoch !== loadEpochRef.current) return;
        const msg = normalizeErrorMessage(
          err,
          `Could not read “${file.name}”. The file may be corrupted or unsupported in this browser.`,
        );
        setError(msg);
        toast({
          variant: "error",
          title: "Cannot load image",
          message: msg,
        });
      } finally {
        if (epoch === loadEpochRef.current) {
          setIsValidatingFile(false);
        }
      }
    },
    [disposeWorkingSource, revokeLiveUrls],
  );

  // Real-time debounced preview updates from cached decoded drawable
  const {
    preset: pkgPreset,
    includeMaskableIcon: pkgIncludeMaskable,
    manifestBackgroundColor: pkgManifestBg,
  } = packageConfig;
  const packageConfigRef = useRef(packageConfig);
  useEffect(() => {
    packageConfigRef.current = packageConfig;
  }, [packageConfig]);

  useEffect(() => {
    const working = workingSourceRef.current;
    if (!sourceMeta || !working) return;

    const seq = ++previewSeqRef.current;
    setIsRenderingPreviews(true);

    const timer = window.setTimeout(() => {
      void renderLiveFaviconPreviews({
        drawable: working.drawable,
        srcWidth: working.width,
        srcHeight: working.height,
        design,
        packageConfig: {
          ...packageConfigRef.current,
          preset: pkgPreset,
          includeMaskableIcon: pkgIncludeMaskable,
          manifestBackgroundColor: pkgManifestBg,
        },
        hasSvgSource: sourceMeta.isSvg,
      })
        .then((res) => {
          if (seq !== previewSeqRef.current) return;

          const newUrls: string[] = [];
          const mappedPreviews: LivePreviewAssetItem[] = res.previews.map((p) => {
            const url = URL.createObjectURL(p.blob);
            newUrls.push(url);
            let unsharpenedUrl: string | undefined;
            if (p.unsharpenedBlob) {
              unsharpenedUrl = URL.createObjectURL(p.unsharpenedBlob);
              newUrls.push(unsharpenedUrl);
            }
            return {
              size: p.size,
              label: p.label,
              url,
              unsharpenedUrl,
            };
          });

          const iosUrl = URL.createObjectURL(res.iosPreviewBlob);
          newUrls.push(iosUrl);

          let maskableUrl: string | null = null;
          if (res.maskablePreviewBlob) {
            maskableUrl = URL.createObjectURL(res.maskablePreviewBlob);
            newUrls.push(maskableUrl);
          }

          revokeLiveUrls();
          liveUrlsRef.current = newUrls;
          setLivePreviewState({
            previews: mappedPreviews,
            iosPreviewUrl: iosUrl,
            maskablePreviewUrl: maskableUrl,
          });
        })
        .catch(() => {
          // Keep previous previews if a rapid intermediate frame is aborted
        })
        .finally(() => {
          if (seq === previewSeqRef.current) {
            setIsRenderingPreviews(false);
          }
        });
    }, 75);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    sourceMeta,
    design,
    pkgPreset,
    pkgIncludeMaskable,
    pkgManifestBg,
    revokeLiveUrls,
  ]);

  // Clipboard Ctrl+V paste support
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isGenerating || isValidatingFile) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      const items = e.clipboardData?.items;
      let pastedFile: File | null = null;
      if (items) {
        for (const item of Array.from(items)) {
          if (item.kind === "file" && item.type.startsWith("image/")) {
            pastedFile = item.getAsFile();
            if (pastedFile) break;
          }
        }
      }
      if (!pastedFile && e.clipboardData?.files.length) {
        pastedFile = e.clipboardData.files[0] ?? null;
      }

      if (pastedFile) {
        e.preventDefault();
        void applyFile(pastedFile);
      }
    };

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [applyFile, isGenerating, isValidatingFile]);

  const activeSignature = useMemo(
    () => getSettingsSignature(sourceFile, design, packageConfig),
    [sourceFile, design, packageConfig],
  );
  const isStale = Boolean(generatedPack && builtSignature !== activeSignature);

  const buildPackage = async (triggerZipDownload: boolean) => {
    if (!sourceFile || !sourceMeta) {
      setError("Upload an image first.");
      return;
    }

    if (
      triggerZipDownload &&
      generatedPack &&
      builtSignature === activeSignature
    ) {
      downloadBlob(generatedPack.zipBlob, "favicons.zip");
      toast({
        variant: "info",
        title: "Downloaded favicons.zip",
        message: `Saved ${generatedPack.fileCount} files to your downloads folder.`,
      });
      return;
    }

    generateAbortRef.current?.abort();
    const controller = new AbortController();
    generateAbortRef.current = controller;
    const targetSig = activeSignature;

    setIsGenerating(true);
    setError(null);

    try {
      const pack = await generateFaviconPackage({
        sourceFile,
        isSvgSource: sourceMeta.isSvg,
        design,
        packageConfig,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      setGeneratedPack(pack);
      setBuiltSignature(targetSig);

      if (triggerZipDownload) {
        downloadBlob(pack.zipBlob, "favicons.zip");
        toast({
          variant: "success",
          title: "Favicon pack ready",
          message: `favicons.zip (${pack.fileCount} files) generated in ${pack.durationMs} ms.`,
        });
      } else {
        toast({
          variant: "success",
          title: "Files ready",
          message: `Built ${pack.fileCount} favicon assets locally in ${pack.durationMs} ms.`,
        });
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") {
        toast({
          variant: "info",
          title: "Cancelled",
          message: "Favicon generation cancelled.",
        });
        return;
      }
      const msg = normalizeErrorMessage(err, "Favicon generation failed.");
      setError(msg);
      toast({
        variant: "error",
        title: "Generation failed",
        message: msg,
      });
    } finally {
      if (generateAbortRef.current === controller) {
        generateAbortRef.current = null;
        setIsGenerating(false);
      }
    }
  };

  const handleClear = () => {
    cleanupAllResources();
    setSourceFile(null);
    setSourceMeta(null);
    setComposerPreviewUrl(null);
    setLivePreviewState({
      previews: [],
      iosPreviewUrl: null,
      maskablePreviewUrl: null,
    });
    setGeneratedPack(null);
    setBuiltSignature("");
    setError(null);
    setDesign(DEFAULT_FAVICON_DESIGN);
  };

  // Workspace drag & drop when image is already loaded
  const handleWorkspaceDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (isGenerating || isValidatingFile) return;
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsWorkspaceDragging(true);
  };

  const handleWorkspaceDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (isGenerating || isValidatingFile) return;
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const handleWorkspaceDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsWorkspaceDragging(false);
    }
  };

  const handleWorkspaceDrop = (e: React.DragEvent<HTMLDivElement>) => {
    dragDepthRef.current = 0;
    setIsWorkspaceDragging(false);
    if (isGenerating || isValidatingFile) return;
    const dropped = e.dataTransfer.files?.[0];
    if (!dropped) return;
    e.preventDefault();
    void applyFile(dropped);
  };

  return (
    <div
      onDragEnter={handleWorkspaceDragEnter}
      onDragOver={handleWorkspaceDragOver}
      onDragLeave={handleWorkspaceDragLeave}
      onDrop={handleWorkspaceDrop}
      className="relative space-y-6"
    >
      {/* Hidden input for Replace action */}
      <input
        ref={replaceInputRef}
        type="file"
        accept={FILE_ACCEPT}
        className="sr-only"
        aria-label="Replace favicon source image"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) void applyFile(picked);
          e.target.value = "";
        }}
      />

      {/* Workspace-wide drop overlay */}
      {sourceMeta && isWorkspaceDragging && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[#1856FF]/12 backdrop-blur-xs"
        >
          <div className="flex flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-[#1856FF] bg-white/95 px-8 py-6 shadow-2xl dark:bg-[#15131f]/95">
            <CloudUpload className="size-10 text-[#1856FF]" />
            <p className="text-sm font-semibold text-[#141414] dark:text-white">
              Drop an image to replace your favicon source
            </p>
          </div>
        </div>
      )}

      {!sourceMeta && (
        <div className="space-y-4">
          <ImageDropZone
            inputId="favicon-file-upload"
            accept={FILE_ACCEPT}
            disabled={isValidatingFile}
            onFilesSelected={(files) => {
              if (files[0]) void applyFile(files[0]);
            }}
            buttonLabel={isValidatingFile ? "Loading image…" : "Choose logo or icon"}
            helperText="PNG, JPEG, WebP, SVG, AVIF, GIF, BMP, or ICO · max 10 MB · drag & drop or paste (Ctrl+V)"
            className="mb-0"
          />

          {/* Helpful empty-state overview */}
          <div className="grid gap-3 sm:grid-cols-3">
            <Card className="border-black/6 dark:border-white/10">
              <CardContent className="flex items-start gap-3 p-4">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#1856FF]/10 text-[#1856FF]">
                  <Sparkles className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#141414] dark:text-white">
                    Non-square &amp; SVG friendly
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#141414]/65 dark:text-white/60">
                    Center wide wordmarks with padding or crop tightly, with true vector{" "}
                    <code className="font-mono">favicon.svg</code> export.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border-black/6 dark:border-white/10">
              <CardContent className="flex items-start gap-3 p-4">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#1856FF]/10 text-[#1856FF]">
                  <Layers className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#141414] dark:text-white">
                    Every platform size
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#141414]/65 dark:text-white/60">
                    Multi-frame <code className="font-mono">.ico</code>, Apple Touch
                    180, PWA 192/512, maskable, custom sizes &amp; manifest.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border-black/6 dark:border-white/10">
              <CardContent className="flex items-start gap-3 p-4">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#07CA6B]/12 text-[#05914d] dark:text-[#8ef0c0]">
                  <ShieldCheck className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#141414] dark:text-white">
                    100% browser-local
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#141414]/65 dark:text-white/60">
                    Processed in a Web Worker with OxiPNG WASM — zero server uploads.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {error && (
        <div
          className="flex gap-3 rounded-2xl border border-[#EA2143]/30 bg-[color-mix(in_srgb,var(--surface)_92%,#EA2143)] px-4 py-3 dark:bg-[#EA2143]/12"
          role="alert"
        >
          <AlertCircle
            className="mt-0.5 size-5 shrink-0 text-[#EA2143]"
            aria-hidden="true"
          />
          <p className="text-sm text-[#141414]/90 dark:text-white/90">{error}</p>
        </div>
      )}

      {sourceMeta && composerPreviewUrl && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)]"
        >
          {/* Left column: Framing Studio + Package Settings */}
          <div className="min-w-0 space-y-6">
            <FaviconComposer
              previewUrl={composerPreviewUrl}
              sourceMeta={sourceMeta}
              design={design}
              onDesignChange={setDesign}
              onReplaceFile={() => replaceInputRef.current?.click()}
              onClearFile={handleClear}
              disabled={isGenerating || isValidatingFile}
            />

            <FaviconConfigPanel
              config={packageConfig}
              hasSvgSource={sourceMeta.isSvg}
              disabled={isGenerating || isValidatingFile}
              onChange={setPackageConfig}
            />
          </div>

          {/* Right column: Sticky Live Previews + Export + Code Snippets */}
          <div className="min-w-0 space-y-6 lg:sticky lg:top-24">
            <FaviconPreviewPanel
              previews={livePreviewState.previews}
              iosPreviewUrl={livePreviewState.iosPreviewUrl}
              maskablePreviewUrl={livePreviewState.maskablePreviewUrl}
              appName={packageConfig.appName}
              shortName={packageConfig.shortName}
              themeColor={packageConfig.themeColor}
              isRendering={isRenderingPreviews}
            />

            <FaviconExportPanel
              packageConfig={packageConfig}
              hasSvgSource={sourceMeta.isSvg}
              generatedPack={generatedPack}
              isStale={isStale}
              isGenerating={isGenerating}
              hasLoadedImage={Boolean(sourceFile && sourceMeta)}
              onGenerateAndDownloadZip={() => void buildPackage(true)}
              onBuildPackOnly={() => void buildPackage(false)}
              onCancelGeneration={() => generateAbortRef.current?.abort()}
            />
          </div>
        </motion.div>
      )}
    </div>
  );
}
