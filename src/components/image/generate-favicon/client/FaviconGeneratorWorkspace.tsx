"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Archive,
  ImageIcon,
  Loader2,
  Sparkles,
} from "lucide-react";

import { validateImage } from "@/utils/image/shared/validation";
import { formatBytes } from "@/utils/image/shared/formatBytes";
import { downloadBlob } from "@/utils/image/shared/imageDownload";
import { normalizeErrorMessage } from "@/utils/image/shared/errorNormalization";
import { generateFaviconPackageClient } from "@/utils/image/favicons/faviconPipeline";
import type { CropSettings } from "@/types/index.types";
import cropImageFromPreview from "@/components/global/image-cropper/cropImageFromPreview";
import CropImage from "@/components/global/image-cropper/CropImage";
import { ImageDropZone } from "@/components/image/shared/ImageDropZone";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "@/store/toastStore";
import { cn } from "@/lib/utils";
import {
  FaviconPreviewStrip,
  type PreviewAssetWithUrl,
} from "./FaviconPreviewStrip";

const FAVICON_VALIDATION = {
  allowedFormats: [
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/webp",
    "image/svg+xml",
    "image/avif",
  ],
  maxFileSizeMB: 10,
} as const;

const FILE_ACCEPT =
  "image/png,image/jpeg,image/webp,image/svg+xml,image/avif,.png,.jpg,.jpeg,.webp,.svg,.avif";

const DEFAULT_CROP: CropSettings = {
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  frameSize: 92,
};

export default function FaviconGeneratorWorkspace() {
  const appNameId = useId();
  const themeColorId = useId();

  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [crop, setCrop] = useState<CropSettings>(DEFAULT_CROP);
  const [appName, setAppName] = useState("My App");
  const [themeColor, setThemeColor] = useState("#1856FF");

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [generatedPack, setGeneratedPack] = useState<{
    zipBlob: Blob;
    previews: PreviewAssetWithUrl[];
    htmlSnippet: string;
    fileCount: number;
  } | null>(null);

  const objectUrlRef = useRef<string | null>(null);
  const previewUrlsRef = useRef<string[]>([]);

  const revokePreviewAssets = useCallback(() => {
    for (const url of previewUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    previewUrlsRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      revokePreviewAssets();
    };
  }, [revokePreviewAssets]);

  const applyFile = useCallback(
    (file: File) => {
      const validation = validateImage(file, FAVICON_VALIDATION);
      if (!validation.valid) {
        const msg = validation.error ?? "Invalid file";
        setError(msg);
        toast({ variant: "error", title: "Unsupported file", message: msg });
        return;
      }

      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      revokePreviewAssets();

      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;
      setError(null);
      setGeneratedPack(null);
      setOriginalFile(file);
      setImageUrl(url);
      setCrop(DEFAULT_CROP);
    },
    [revokePreviewAssets],
  );

  const handleGenerate = async () => {
    if (!originalFile || !imageUrl) {
      setError("Upload an image and adjust the crop first.");
      return;
    }

    setIsGenerating(true);
    setError(null);

    try {
      // Force lossless PNG crop so transparent logos never turn black
      const croppedBlob = await cropImageFromPreview(
        imageUrl,
        originalFile.name,
        crop,
        { mimeType: "image/png" },
      );

      const isSvgSource =
        originalFile.type === "image/svg+xml" ||
        originalFile.name.toLowerCase().endsWith(".svg");

      const pack = await generateFaviconPackageClient({
        croppedBlob,
        originalSvgFile: isSvgSource ? originalFile : null,
        appName,
        themeColor,
      });

      revokePreviewAssets();
      const previewAssets: PreviewAssetWithUrl[] = pack.previews.map((p) => {
        const previewUrl = URL.createObjectURL(p.blob);
        previewUrlsRef.current.push(previewUrl);
        return { size: p.size, label: p.label, url: previewUrl };
      });

      setGeneratedPack({
        zipBlob: pack.zipBlob,
        previews: previewAssets,
        htmlSnippet: pack.htmlSnippet,
        fileCount: pack.fileCount,
      });

      downloadBlob(pack.zipBlob, "favicons.zip");

      toast({
        variant: "success",
        title: "Favicon pack ready",
        message: `favicons.zip (${pack.fileCount} files) generated locally and downloaded.`,
      });
    } catch (err: unknown) {
      const msg = normalizeErrorMessage(err, "Favicon generation failed.");
      setError(msg);
      toast({
        variant: "error",
        title: "Generation failed",
        message: msg,
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const canGenerate = Boolean(originalFile && imageUrl && !isGenerating);

  return (
    <>
      <ImageDropZone
        inputId="favicon-file-upload"
        accept={FILE_ACCEPT}
        onFilesSelected={(files) => {
          if (files[0]) applyFile(files[0]);
        }}
        buttonLabel="Choose image"
        helperText="PNG, JPEG, WebP, SVG, or AVIF · max 10 MB · drag and drop or browse"
      />

      {originalFile && (
        <div className="mb-6 flex items-center gap-2 rounded-2xl border border-[#1856FF]/15 bg-[#1856FF]/5 px-4 py-3 text-sm text-[#141414]/80 dark:border-[#1856FF]/25 dark:text-white/75">
          <ImageIcon className="size-4 shrink-0 text-[#1856FF]" aria-hidden="true" />
          <span className="min-w-0 truncate font-mono text-xs">
            {originalFile.name}
          </span>
          <span className="shrink-0 text-[#3A344E]/80 dark:text-white/50">
            ({formatBytes(originalFile.size)})
          </span>
        </div>
      )}

      {imageUrl && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 space-y-6"
        >
          <Card className="overflow-hidden border-black/6 dark:border-white/10">
            <CardContent className="space-y-5 p-4 sm:p-6">
              <CropImage
                imageUrl={imageUrl}
                imageAlt={originalFile?.name ?? "Favicon crop"}
                crop={crop}
                onCropChange={setCrop}
                minFrameSize={64}
                maxFrameSize={100}
              />

              <div className="grid gap-4 border-t border-black/6 pt-4 dark:border-white/10 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor={appNameId}
                    className="mb-1.5 block text-xs font-semibold text-[#141414] dark:text-white"
                  >
                    App name (site.webmanifest)
                  </label>
                  <input
                    id={appNameId}
                    type="text"
                    value={appName}
                    onChange={(e) => setAppName(e.target.value)}
                    placeholder="My App"
                    className={cn(
                      "w-full rounded-xl border border-black/8 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] px-3 py-2 text-sm text-[#141414] outline-none",
                      "focus:border-[#1856FF]/50 focus:ring-2 focus:ring-[#1856FF]/25",
                      "dark:border-white/10 dark:bg-white/4 dark:text-white",
                    )}
                  />
                </div>
                <div>
                  <label
                    htmlFor={themeColorId}
                    className="mb-1.5 block text-xs font-semibold text-[#141414] dark:text-white"
                  >
                    Theme / tile color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id={themeColorId}
                      type="color"
                      value={themeColor}
                      onChange={(e) => setThemeColor(e.target.value)}
                      className="h-9 w-12 cursor-pointer rounded-lg border border-black/10 bg-transparent p-0.5 dark:border-white/15"
                    />
                    <span className="font-mono text-xs text-[#141414]/75 dark:text-white/70">
                      {themeColor}
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}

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

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          size="lg"
          disabled={!canGenerate}
          onClick={() => void handleGenerate()}
          className="w-full sm:w-auto"
        >
          {isGenerating ? (
            <>
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
              Generating locally…
            </>
          ) : (
            <>
              <Archive className="size-5" aria-hidden="true" />
              Generate &amp; download ZIP
            </>
          )}
        </Button>
        <p className="text-center text-xs text-[#141414]/50 dark:text-white/45 sm:text-left">
          <Sparkles className="mr-1 inline size-3.5 text-[#1856FF]" aria-hidden="true" />
          Square crop + progressive sharpening keep icons sharp at every size.
        </p>
      </div>

      {generatedPack && (
        <FaviconPreviewStrip
          previews={generatedPack.previews}
          htmlSnippet={generatedPack.htmlSnippet}
          appName={appName}
          fileCount={generatedPack.fileCount}
          onDownloadZip={() => downloadBlob(generatedPack.zipBlob, "favicons.zip")}
        />
      )}
    </>
  );
}
