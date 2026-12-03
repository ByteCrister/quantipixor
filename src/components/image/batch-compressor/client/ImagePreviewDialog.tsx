"use client";

import { CropSettings, ImageItem } from "@/types/image.types";
import { useEffect, useState, useSyncExternalStore } from "react";
import cropImageFromPreview from "@/components/global/image-cropper/cropImageFromPreview";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { withExtension } from "@/utils/image/shared/filename";
import { toast } from "@/store/toastStore";
import BeforeAfterViewer from "./BeforeAfterViewer";
import { Button } from "@/components/ui/button";
import { Eye, Loader2, Scissors, ZoomIn } from "lucide-react";
import CropImage from "@/components/global/image-cropper/CropImage";

const DESKTOP_POINTER_QUERY = "(min-width: 1024px) and (pointer: fine)";

function subscribeDesktopPointer(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => { };
  }
  const media = window.matchMedia(DESKTOP_POINTER_QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function getDesktopPointerSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(DESKTOP_POINTER_QUERY).matches;
}

export default function ImagePreviewDialog({
  image,
  open,
  onOpenChange,
  onApplyCrop,
}: {
  image: ImageItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApplyCrop: (payload: {
    file: File;
    previewUrl: string;
    size: number;
    mimeType: string;
  }) => void;
}) {
  const [crop, setCrop] = useState<CropSettings>({
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    frameSize: 72,
  });
  const [isCropping, setIsCropping] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const [compareSplit, setCompareSplit] = useState(50);
  const [previewZoom, setPreviewZoom] = useState(1);
  const [compareOrigin, setCompareOrigin] = useState({ x: 50, y: 50 });
  const isDesktopPointer = useSyncExternalStore(
    subscribeDesktopPointer,
    getDesktopPointerSnapshot,
    () => false,
  );
  const [compressedEntry, setCompressedEntry] = useState<{
    blob: Blob;
    url: string;
  } | null>(null);

  const compressedBlob = image?.compressedBlob;

  useEffect(() => {
    if (!compressedBlob) return;
    let cancelled = false;
    const url = URL.createObjectURL(compressedBlob);
    queueMicrotask(() => {
      if (!cancelled) {
        setCompressedEntry({ blob: compressedBlob, url });
      }
    });
    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [compressedBlob]);

  const compressedUrl =
    compressedBlob && compressedEntry?.blob === compressedBlob
      ? compressedEntry.url
      : null;
  const canCompare = Boolean(compressedBlob && compressedUrl);
  const activeUrl = image?.previewUrl;

  const applyCrop = async () => {
    if (!image?.previewUrl) return;
    try {
      setIsCropping(true);
      const blob = await cropImageFromPreview(
        image.previewUrl,
        image.originalName,
        crop,
      );
      const ext = blob.type === "image/png" ? "png" : "jpg";
      const nextFile = new File(
        [blob],
        withExtension(image.originalName, ext),
        {
          type: blob.type,
        },
      );
      const nextPreviewUrl = URL.createObjectURL(nextFile);
      onApplyCrop({
        file: nextFile,
        previewUrl: nextPreviewUrl,
        size: nextFile.size,
        mimeType: nextFile.type,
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="pr-8">
            {image?.originalName ?? "Preview"}
          </DialogTitle>
          <DialogDescription>
            Preview, crop, and compare compressed output.
          </DialogDescription>
        </DialogHeader>

        {!activeUrl ? null : (
          <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
            <div className="space-y-3">
              {showCompare && canCompare ? (
                <div className="relative mx-auto aspect-square w-full max-w-2xl overflow-hidden rounded-2xl border border-black/10 bg-black/5 dark:border-white/10 dark:bg-white/5">
                  <BeforeAfterViewer
                    beforeUrl={activeUrl}
                    afterUrl={compressedUrl}
                    split={compareSplit}
                    zoom={previewZoom}
                    origin={compareOrigin}
                    enableWheelZoom={isDesktopPointer}
                    onZoomChange={setPreviewZoom}
                    onOriginChange={setCompareOrigin}
                    onSplitChange={setCompareSplit}
                  />
                </div>
              ) : (
                <CropImage
                  imageUrl={activeUrl}
                  imageAlt={image?.originalName ?? "Image preview"}
                  crop={crop}
                  onCropChange={setCrop}
                />
              )}
            </div>

            <div className="space-y-3 rounded-2xl border border-black/8 bg-black/2 p-3 dark:border-white/10 dark:bg-white/3">
              <Button
                type="button"
                variant="secondary"
                onClick={applyCrop}
                disabled={isCropping || showCompare}
                className="w-full justify-start"
              >
                {isCropping ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    Applying crop…
                  </>
                ) : (
                  <>
                    <Scissors className="size-4" aria-hidden />
                    Crop image
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant={showCompare ? "default" : "outline"}
                onClick={() => setShowCompare((v) => !v)}
                disabled={!canCompare}
                className="w-full justify-start"
              >
                <Eye className="size-4" aria-hidden />
                Before and after
              </Button>

              <div className="space-y-2 rounded-xl border border-black/8 p-3 dark:border-white/10">
                <p className="flex items-center gap-2 text-xs font-semibold text-[#141414]/70 dark:text-white/70">
                  <ZoomIn className="size-3.5" aria-hidden />
                  Preview zoom ({previewZoom.toFixed(2)}x)
                </p>
                {isDesktopPointer ? (
                  <p className="text-xs text-[#141414]/65 dark:text-white/60">
                    Use mouse wheel over preview to zoom at cursor position.
                  </p>
                ) : (
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.05}
                    value={previewZoom}
                    aria-label="Preview zoom"
                    onChange={(e) => setPreviewZoom(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-[#1856FF]"
                  />
                )}
              </div>

              {!showCompare && (
                <p className="text-xs text-[#141414]/60 dark:text-white/60">
                  Tip: hold Ctrl + wheel to zoom quickly, then drag to position
                  the image.
                </p>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
