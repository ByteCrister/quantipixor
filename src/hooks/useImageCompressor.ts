// hooks/useImageCompressor.ts
import { useImageCompressorStore } from "@/store/imageCompressorStore";

export const useImages = () =>
  useImageCompressorStore((state) => state.images);
export const useConfig = () =>
  useImageCompressorStore((state) => state.config);
export const useIsCompressing = () =>
  useImageCompressorStore((state) => state.isCompressing);
export const useUploadStats = () =>
  useImageCompressorStore((state) => state.uploadStats);
export const useIsDownloading = () =>
  useImageCompressorStore((state) => state.isDownloading);
export const useCompressionProgress = () =>
  useImageCompressorStore((state) => state.compressionProgress);

export const useCompletedImagesCount = () =>
  useImageCompressorStore((state) => {
    let count = 0;
    for (const img of state.images) {
      if (img.status === "completed") count++;
    }
    return count;
  });

export const usePendingImagesCount = () =>
  useImageCompressorStore((state) => {
    let count = 0;
    for (const img of state.images) {
      if (img.status === "pending") count++;
    }
    return count;
  });

export const useErrorImagesCount = () =>
  useImageCompressorStore((state) => {
    let count = 0;
    for (const img of state.images) {
      if (img.status === "error") count++;
    }
    return count;
  });

export const useTotalCompressedSize = () =>
  useImageCompressorStore((state) => {
    let total = 0;
    for (const img of state.images) {
      if (img.compressedBlob) total += img.compressedBlob.size;
    }
    return total;
  });
