// store/imageCompressorStore.ts
import { create } from "zustand";
import {
  ImageCompressorStore,
  ImageItem,
  CompressionConfig,
  UploadStats,
  CroppedImagePayload,
} from "@/types/index.types";
import { computeFileHash } from "@/utils/image/shared/fileHash";
import { validateImage } from "@/utils/image/shared/validation";
import {
  compressImage,
  getCompressionConcurrency,
} from "@/utils/image/compressors/compress";
import {
  SUPPORTED_MIME_TYPES,
  mimeToOutputExtension,
} from "@/const/image-extensions.const";
import {
  MAX_IMAGES_PER_UPLOAD,
  MAX_TOTAL_IMAGES,
} from "@/const/imageCompressorLimits.const";

const DEFAULT_CONFIG: CompressionConfig = {
  baseName: "image",
  batchSize: 10,
  quality: 0.7,
  maxFileSizeMB: 15,
  allowedFormats: [...SUPPORTED_MIME_TYPES],
};

let fallbackSeq = 0;
function createImageId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `img-${Date.now().toString(36)}-${(++fallbackSeq).toString(36)}`;
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let activeCompressionController: AbortController | null = null;

export const useImageCompressorStore = create<ImageCompressorStore>(
  (set, get) => ({
    // State
    images: [],
    config: DEFAULT_CONFIG,
    isCompressing: false,
    uploadStats: null,
    isDownloading: false,
    compressionProgress: null,

    // Actions
    addFiles: async (files: File[]) => {
      const { images, config } = get();
      const existingHashes = new Set(images.map((img) => img.hash));

      const roomInQueue = MAX_TOTAL_IMAGES - images.length;
      let truncatedCount = 0;
      let filesToConsider = files;

      if (roomInQueue <= 0) {
        truncatedCount = files.length;
        filesToConsider = [];
      } else {
        const maxThisBatch = Math.min(MAX_IMAGES_PER_UPLOAD, roomInQueue);
        if (files.length > maxThisBatch) {
          truncatedCount = files.length - maxThisBatch;
          filesToConsider = files.slice(0, maxThisBatch);
        }
      }

      let addedCount = 0;
      let duplicateCount = 0;
      let invalidCount = 0;

      const newImages: ImageItem[] = [];

      for (const file of filesToConsider) {
        const validation = validateImage(file, {
          allowedFormats: config.allowedFormats,
          maxFileSizeMB: config.maxFileSizeMB,
        });
        if (!validation.valid) {
          invalidCount++;
          console.warn(`Invalid file ${file.name}: ${validation.error}`);
          continue;
        }

        const hash = await computeFileHash(file);

        if (existingHashes.has(hash)) {
          duplicateCount++;
          continue;
        }

        existingHashes.add(hash);
        const previewUrl = URL.createObjectURL(file);

        newImages.push({
          id: createImageId(),
          file,
          originalName: file.name,
          hash,
          status: "pending",
          size: file.size,
          mimeType: file.type,
          previewUrl,
        });
        addedCount++;
      }

      const stats: UploadStats = {
        addedCount,
        duplicateCount,
        invalidCount,
        lastUploadTimestamp: Date.now(),
        ...(truncatedCount > 0 ? { truncatedCount } : {}),
      };

      set((state) => ({
        images: [...state.images, ...newImages],
        uploadStats: stats,
      }));

      return stats;
    },

    removeImage: (id: string) => {
      set((state) => {
        const imageToRemove = state.images.find((img) => img.id === id);
        if (imageToRemove?.previewUrl) {
          URL.revokeObjectURL(imageToRemove.previewUrl);
        }
        return {
          images: state.images.filter((img) => img.id !== id),
        };
      });
    },

    replaceImageWithCrop: (id: string, payload: CroppedImagePayload) => {
      set((state) => ({
        images: state.images.map((img) => {
          if (img.id !== id) return img;
          if (img.previewUrl) URL.revokeObjectURL(img.previewUrl);
          return {
            ...img,
            file: payload.file,
            previewUrl: payload.previewUrl,
            size: payload.size,
            mimeType: payload.mimeType,
            status: "pending",
            compressedBlob: undefined,
            error: undefined,
          };
        }),
      }));
    },

    restoreImageAt: (item: ImageItem, index: number) => {
      set((state) => {
        if (state.images.length >= MAX_TOTAL_IMAGES) return state;
        const previewUrl = URL.createObjectURL(item.file);
        const restored: ImageItem = { ...item, previewUrl };
        const next = [...state.images];
        const i = Math.min(Math.max(0, index), next.length);
        next.splice(i, 0, restored);
        return { images: next };
      });
    },

    clearAll: () => {
      activeCompressionController?.abort();
      activeCompressionController = null;
      set((state) => {
        state.images.forEach((img) => {
          if (img.previewUrl) URL.revokeObjectURL(img.previewUrl);
        });
        return {
          images: [],
          isCompressing: false,
          compressionProgress: null,
        };
      });
    },

    resetForRecompress: () => {
      activeCompressionController?.abort();
      activeCompressionController = null;
      set((state) => ({
        images: state.images.map((img) => ({
          ...img,
          status: "pending",
          compressedBlob: undefined,
          error: undefined,
        })),
        compressionProgress: null,
        uploadStats: null,
        isCompressing: false,
        isDownloading: false,
      }));
    },

    setBaseName: (name: string) => {
      set((state) => ({
        config: { ...state.config, baseName: name || "image" },
      }));
    },

    setBatchSize: (size: number) => {
      const batchSize = Math.max(1, Math.min(1500, size));
      set((state) => ({
        config: { ...state.config, batchSize },
      }));
    },

    setQuality: (quality: number) => {
      const clampedQuality = Math.min(0.8, Math.max(0.2, quality));
      set((state) => ({
        config: { ...state.config, quality: clampedQuality },
      }));
    },

    setAllowedFormats: (formats: string[]) => {
      set((state) => ({
        config: { ...state.config, allowedFormats: formats },
      }));
    },

    cancelCompression: () => {
      if (activeCompressionController) {
        activeCompressionController.abort();
        activeCompressionController = null;
      }
      set((state) => ({
        isCompressing: false,
        compressionProgress: null,
        images: state.images.map((img) =>
          img.status === "processing" ? { ...img, status: "pending" } : img,
        ),
      }));
    },

    compressAll: async () => {
      const { images, config, isCompressing } = get();
      if (isCompressing) return;

      const pendingImages = images.filter((img) => img.status === "pending");
      if (pendingImages.length === 0) return;

      const controller = new AbortController();
      activeCompressionController = controller;

      const total = pendingImages.length;
      set({
        isCompressing: true,
        compressionProgress: { done: 0, total },
      });

      const concurrency = getCompressionConcurrency();
      const queue = [...pendingImages];
      let done = 0;

      const worker = async () => {
        while (queue.length > 0 && !controller.signal.aborted) {
          const image = queue.shift();
          if (!image) break;

          set((state) => ({
            images: state.images.map((img) =>
              img.id === image.id ? { ...img, status: "processing" } : img,
            ),
          }));

          try {
            const compressedBlob = await compressImage(
              image.file,
              config.quality,
              { signal: controller.signal },
            );
            done += 1;
            set((state) => ({
              images: state.images.map((img) =>
                img.id === image.id
                  ? { ...img, status: "completed", compressedBlob }
                  : img,
              ),
              compressionProgress: controller.signal.aborted
                ? null
                : { done, total },
            }));
          } catch (error) {
            if (error instanceof Error && error.name === "AbortError") {
              set((state) => ({
                images: state.images.map((img) =>
                  img.id === image.id && img.status === "processing"
                    ? { ...img, status: "pending" }
                    : img,
                ),
              }));
              break;
            }
            done += 1;
            set((state) => ({
              images: state.images.map((img) =>
                img.id === image.id
                  ? {
                      ...img,
                      status: "error",
                      error:
                        error instanceof Error
                          ? error.message
                          : "Compression failed",
                    }
                  : img,
              ),
              compressionProgress: controller.signal.aborted
                ? null
                : { done, total },
            }));
          }
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, total) }, worker),
      );

      if (activeCompressionController === controller) {
        activeCompressionController = null;
      }
      set({ isCompressing: false, compressionProgress: null });
    },

    downloadIndividual: async () => {
      const { isDownloading, compressAll } = get();
      if (isDownloading) return false;

      const hasPending = get().images.some((img) => img.status === "pending");
      if (hasPending) {
        await compressAll();
      }

      const { images, config } = get();
      const completedImages = images.filter(
        (img) => img.status === "completed" && img.compressedBlob,
      );

      if (completedImages.length === 0) return false;

      set({ isDownloading: true });

      try {
        const baseName = config.baseName.trim() || "image";
        for (let idx = 0; idx < completedImages.length; idx++) {
          const img = completedImages[idx]!;
          const blob = img.compressedBlob!;
          const ext = mimeToOutputExtension(blob.type || img.mimeType);
          const fileName = `${baseName}-${idx + 1}.${ext}`;
          triggerBlobDownload(blob, fileName);

          if (idx < completedImages.length - 1) {
            await new Promise<void>((res) => setTimeout(res, 200));
          }
        }
        return true;
      } catch (error) {
        console.error("Failed to download individual images:", error);
        return false;
      } finally {
        set({ isDownloading: false });
      }
    },

    downloadAsZip: async () => {
      const { isDownloading, compressAll } = get();
      if (isDownloading) return false;

      const hasPending = get().images.some((img) => img.status === "pending");
      if (hasPending) {
        await compressAll();
      }

      const { images, config } = get();
      const completedImages = images.filter(
        (img) => img.status === "completed" && img.compressedBlob,
      );

      if (completedImages.length === 0) {
        console.warn("No compressed images to download");
        return false;
      }

      set({ isDownloading: true });

      try {
        if (completedImages.length === 1) {
          const single = completedImages[0]!;
          const blob = single.compressedBlob!;
          const ext = mimeToOutputExtension(blob.type || single.mimeType);
          const baseName = config.baseName.trim() || "image";
          triggerBlobDownload(blob, `${baseName}-compressed.${ext}`);
          return true;
        }

        const { generateImagesZip } = await import(
          "@/utils/image/compressors/zipGenerator"
        );
        const zipBlob = await generateImagesZip(completedImages, config);
        triggerBlobDownload(zipBlob, `compressed-images-${Date.now()}.zip`);
        return true;
      } catch (error) {
        console.error("Failed to generate ZIP:", error);
        return false;
      } finally {
        set({ isDownloading: false });
      }
    },

    resetStore: () => {
      activeCompressionController?.abort();
      activeCompressionController = null;
      set((state) => {
        state.images.forEach((img) => {
          if (img.previewUrl) URL.revokeObjectURL(img.previewUrl);
        });
        return {
          images: [],
          config: DEFAULT_CONFIG,
          isCompressing: false,
          uploadStats: null,
          isDownloading: false,
          compressionProgress: null,
        };
      });
    },
  }),
);
