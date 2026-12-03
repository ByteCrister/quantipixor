"use client";

import { Loader2, Scissors } from "lucide-react";
import type { CropSettings } from "@/types/image.types";
import CropImage from "@/components/global/image-cropper/CropImage";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ConverterCropDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fileName: string;
  previewUrl: string | null;
  crop: CropSettings;
  onCropChange: React.Dispatch<React.SetStateAction<CropSettings>>;
  isCropping: boolean;
  onApplyCrop: () => void;
}

export function ConverterCropDialog({
  open,
  onOpenChange,
  fileName,
  previewUrl,
  crop,
  onCropChange,
  isCropping,
  onApplyCrop,
}: ConverterCropDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="pr-8">{fileName}</DialogTitle>
          <DialogDescription>
            Adjust crop area before converting.
          </DialogDescription>
        </DialogHeader>
        {previewUrl ? (
          <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
            <div>
              <CropImage
                imageUrl={previewUrl}
                imageAlt={fileName}
                crop={crop}
                onCropChange={onCropChange}
              />
            </div>
            <div className="space-y-3 rounded-2xl border border-black/8 bg-black/2 p-3 dark:border-white/10 dark:bg-white/3">
              <Button
                type="button"
                variant="secondary"
                onClick={onApplyCrop}
                disabled={isCropping}
                className="w-full justify-start"
              >
                {isCropping ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    Applying crop…
                  </>
                ) : (
                  <>
                    <Scissors className="size-4" aria-hidden="true" />
                    Apply crop
                  </>
                )}
              </Button>
              <p className="text-xs text-[#141414]/60 dark:text-white/60">
                Pinch on mobile or Ctrl + wheel on desktop for precise zoom.
              </p>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
