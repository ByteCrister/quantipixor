"use client";

import React, {
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import {
  Archive,
  HardDrive,
  Images,
  Loader2,
  TrendingDown,
} from "lucide-react";

import {
  MAX_IMAGES_PER_UPLOAD,
  MAX_TOTAL_IMAGES,
} from "@/const/imageCompressorLimits.const";
import {
  useImages,
  useConfig,
  useIsCompressing,
  useUploadStats,
  useIsDownloading,
  useCompletedImagesCount,
  usePendingImagesCount,
  useErrorImagesCount,
  useCompressionProgress,
} from "@/hooks/useImageCompressor";
import { useImageCompressorStore } from "@/store/imageCompressorStore";
import { toast } from "@/store/toastStore";
import { formatBytes } from "@/utils/image/shared/formatBytes";
import { getCompressionConcurrency } from "@/utils/image/compressors/compress";
import { buildPaginationPages } from "@/lib/pagination";
import { Card, CardContent } from "@/components/ui/card";
import type { ImageItem } from "@/types/image.types";
import { StatCard } from "../StatCard";
import { IndeterminateBar, ProgressBar } from "./ProgressBars";
import { CompressionConfigCard } from "./CompressionConfigCard";
import { UploadDropZone } from "./UploadDropZone";
import { ActionToolbar, type DownloadMode } from "./ActionToolbar";
import { ImageGridSection } from "./ImageGridSection";
import type { BatchConfirmAction } from "./BatchActionConfirmDialog";

const BatchActionConfirmDialog = dynamic(
  () =>
    import("./BatchActionConfirmDialog").then(
      (mod) => mod.BatchActionConfirmDialog,
    ),
  { ssr: false },
);

const ImagePreviewDialog = dynamic(() => import("./ImagePreviewDialog"), {
  ssr: false,
});

const ITEMS_PER_PAGE = 24;

const subscribeNoop = () => () => { };

export default function BatchCompressorWorkspace() {
  const images = useImages();
  const config = useConfig();
  const isCompressing = useIsCompressing();
  const isDownloading = useIsDownloading();
  const uploadStats = useUploadStats();
  const completedCount = useCompletedImagesCount();
  const pendingCount = usePendingImagesCount();
  const errorCount = useErrorImagesCount();
  const compressionProgress = useCompressionProgress();

  const [isDragging, setIsDragging] = useState(false);
  const [pendingConfirm, setPendingConfirm] =
    useState<BatchConfirmAction | null>(null);
  const [previewImageId, setPreviewImageId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [downloadMode, setDownloadMode] = useState<DownloadMode>("zip");
  const workerCount = useSyncExternalStore(
    subscribeNoop,
    getCompressionConcurrency,
    () => 3,
  );

  const {
    addFiles,
    compressAll,
    cancelCompression,
    downloadAsZip,
    downloadIndividual,
    setBaseName,
    setBatchSize,
    setQuality,
    clearAll,
    resetForRecompress,
    removeImage,
    restoreImageAt,
    replaceImageWithCrop,
  } = useImageCompressorStore();

  const selectedImage = useMemo(
    () => images.find((item) => item.id === previewImageId) ?? null,
    [images, previewImageId],
  );

  const queueIsFull = images.length >= MAX_TOTAL_IMAGES;
  const slotsRemaining = Math.max(0, MAX_TOTAL_IMAGES - images.length);
  const totalPages = Math.max(1, Math.ceil(images.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const showDownloadModeToggle = images.length >= 2 && images.length <= 9;

  const pagedImages = useMemo(
    () =>
      images.slice(
        (safePage - 1) * ITEMS_PER_PAGE,
        safePage * ITEMS_PER_PAGE,
      ),
    [images, safePage],
  );

  const pageNumbers = useMemo(
    () => buildPaginationPages(safePage, totalPages),
    [safePage, totalPages],
  );

  const stats = useMemo(() => {
    const totalImages = images.length;
    const totalOriginal = images.reduce((s, i) => s + i.size, 0);
    const completed = images.filter(
      (i) => i.status === "completed" && i.compressedBlob,
    );
    const totalCompressed = completed.reduce(
      (s, i) => s + (i.compressedBlob?.size ?? 0),
      0,
    );
    const originalForCompleted = completed.reduce((s, i) => s + i.size, 0);
    const avgCompressed =
      completed.length > 0 ? totalCompressed / completed.length : null;
    const savedBytes =
      completed.length > 0
        ? Math.max(0, originalForCompleted - totalCompressed)
        : null;
    const savedPercent =
      originalForCompleted > 0 && savedBytes !== null
        ? Math.round((savedBytes / originalForCompleted) * 100)
        : null;

    return {
      totalImages,
      totalOriginal,
      avgCompressed,
      savedBytes,
      savedPercent,
      completedCount: completed.length,
    };
  }, [images]);

  const compressionPercent = useMemo(() => {
    if (!compressionProgress || compressionProgress.total === 0) return 0;
    return Math.min(
      100,
      Math.round((compressionProgress.done / compressionProgress.total) * 100),
    );
  }, [compressionProgress]);

  const ingestFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (!files.length) return;
      const result = await addFiles(files);
      const parts: string[] = [];
      if (result.addedCount) parts.push(`+${result.addedCount} added`);
      if (result.duplicateCount)
        parts.push(`${result.duplicateCount} duplicates skipped`);
      if (result.invalidCount) parts.push(`${result.invalidCount} invalid`);
      if (result.truncatedCount) {
        parts.push(
          `${result.truncatedCount} skipped (max ${MAX_IMAGES_PER_UPLOAD}/add · ${MAX_TOTAL_IMAGES} total)`,
        );
      }
      const hasTruncation = (result.truncatedCount ?? 0) > 0;
      const queueRejected =
        hasTruncation && result.addedCount === 0 && files.length > 0;
      toast({
        variant: queueRejected
          ? "error"
          : hasTruncation
            ? "warning"
            : result.addedCount > 0
              ? result.invalidCount > 0
                ? "warning"
                : "success"
              : result.invalidCount > 0
                ? "error"
                : "info",
        title: "Upload",
        message: parts.length ? parts.join(" · ") : "No new files added.",
      });
    },
    [addFiles],
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files?.length) void ingestFiles(files);
    e.target.value = "";
  };

  const handleRemoveImage = useCallback(
    (image: ImageItem, globalIndex: number) => {
      if (isCompressing || isDownloading) return;
      const snapshot: ImageItem = { ...image };
      removeImage(image.id);
      toast({
        variant: "info",
        title: "Removed",
        message: `"${image.originalName}" removed from the queue.`,
        action: {
          label: "Undo",
          onClick: () => {
            restoreImageAt(snapshot, globalIndex);
          },
        },
      });
    },
    [isCompressing, isDownloading, removeImage, restoreImageAt],
  );

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (queueIsFull) {
      toast({
        variant: "warning",
        title: "Queue full",
        message: `Remove images or clear the queue — maximum ${MAX_TOTAL_IMAGES} images.`,
      });
      return;
    }
    const files = e.dataTransfer.files;
    if (files?.length) void ingestFiles(files);
  };

  const handleCompress = async () => {
    if (pendingCount === 0) return;
    await compressAll();
    const { images: next, isCompressing: stillRunning } =
      useImageCompressorStore.getState();
    if (stillRunning) return;
    const err = next.filter((i) => i.status === "error").length;
    const ok = next.filter((i) => i.status === "completed").length;
    if (ok === 0 && err === 0) return;
    toast({
      variant: err > 0 ? "warning" : "success",
      title: "Compression",
      message:
        err > 0
          ? `Finished: ${ok} OK, ${err} failed.`
          : `All ${ok} image${ok === 1 ? "" : "s"} compressed.`,
    });
  };

  const handleCancelCompression = () => {
    cancelCompression();
    toast({
      variant: "info",
      title: "Cancelled",
      message: "Stopped remaining compression tasks.",
    });
  };

  const handleDownload = async () => {
    const useIndividual =
      showDownloadModeToggle && downloadMode === "individual";

    if (useIndividual) {
      const ok = await downloadIndividual();
      toast({
        variant: ok ? "success" : "error",
        title: "Download",
        message: ok
          ? `${completedCount} file${completedCount === 1 ? "" : "s"} saved — check your downloads folder.`
          : "Could not download images. Compress first or try again.",
      });
    } else {
      const ok = await downloadAsZip();
      toast({
        variant: ok ? "success" : "error",
        title: "Download",
        message: ok
          ? images.length === 1
            ? "Image saved — check your downloads folder."
            : "ZIP saved — check your downloads folder."
          : "Could not create ZIP. Compress images first or try again.",
      });
    }
  };

  const handleConfirmAction = (confirmed: BatchConfirmAction) => {
    if (confirmed === "clear") {
      clearAll();
      setCurrentPage(1);
      toast({
        variant: "info",
        title: "Cleared",
        message: "All images removed from the queue.",
      });
      return;
    }
    if (images.length === 0) return;
    resetForRecompress();
    toast({
      variant: "success",
      title: "Reset",
      message: `All ${images.length} image(s) are pending again — same files, ready to compress.`,
    });
  };

  const downloadLabel = (() => {
    if (isDownloading) {
      return showDownloadModeToggle && downloadMode === "individual"
        ? "Downloading…"
        : images.length === 1
          ? "Downloading…"
          : "Zipping…";
    }
    if (images.length === 1) return "Download Image";
    if (showDownloadModeToggle && downloadMode === "individual")
      return `Download ${completedCount} file${completedCount === 1 ? "" : "s"}`;
    return `Download ZIP (${completedCount})`;
  })();

  return (
    <>
      {pendingConfirm !== null && (
        <BatchActionConfirmDialog
          action={pendingConfirm}
          open={pendingConfirm !== null}
          onOpenChange={(open) => {
            if (!open) setPendingConfirm(null);
          }}
          imageCount={images.length}
          onConfirm={handleConfirmAction}
        />
      )}

      {selectedImage !== null && (
        <ImagePreviewDialog
          key={selectedImage.id}
          image={selectedImage}
          open={Boolean(selectedImage)}
          onOpenChange={(open) => {
            if (!open) setPreviewImageId(null);
          }}
          onApplyCrop={(payload) => {
            if (!selectedImage) return;
            const previousImage = {
              file: selectedImage.file,
              size: selectedImage.size,
              mimeType: selectedImage.mimeType,
            };
            replaceImageWithCrop(selectedImage.id, payload);
            toast({
              variant: "success",
              title: "Crop applied",
              message: `"${selectedImage.originalName}" updated and ready to compress.`,
              action: {
                label: "Undo",
                onClick: () => {
                  const restoredPreviewUrl = URL.createObjectURL(
                    previousImage.file,
                  );
                  replaceImageWithCrop(selectedImage.id, {
                    file: previousImage.file,
                    previewUrl: restoredPreviewUrl,
                    size: previousImage.size,
                    mimeType: previousImage.mimeType,
                  });
                  toast({
                    variant: "info",
                    title: "Crop reverted",
                    message: `"${selectedImage.originalName}" restored to the previous version.`,
                  });
                },
              },
            });
          }}
        />
      )}

      {/* ── Stats dashboard ──────────────────────────────────────────── */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Images}
          label="Total images"
          value={String(stats.totalImages)}
          hint={`In queue · cap ${MAX_TOTAL_IMAGES}`}
        />
        <StatCard
          icon={HardDrive}
          label="Total size (original)"
          value={formatBytes(stats.totalOriginal)}
          hint="Sum of uploads"
        />
        <StatCard
          icon={TrendingDown}
          label="Avg after compression"
          value={
            stats.avgCompressed != null ? formatBytes(stats.avgCompressed) : "—"
          }
          hint={
            stats.completedCount
              ? `Across ${stats.completedCount} done`
              : "Compress to calculate"
          }
        />
        <StatCard
          icon={Archive}
          label="Space saved"
          value={
            stats.savedBytes != null ? formatBytes(stats.savedBytes) : "—"
          }
          hint={
            stats.savedPercent != null
              ? `~${stats.savedPercent}% smaller (completed)`
              : "—"
          }
          accent="success"
        />
      </div>

      {/* ── Progress: compression ────────────────────────────────────── */}
      {(isCompressing || compressionProgress) && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          className="mb-6 overflow-hidden"
        >
          <Card className="border-[#1856FF]/25 bg-[color-mix(in_srgb,var(--surface)_88%,#1856FF)] dark:border-[#1856FF]/30">
            <CardContent className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-sm font-semibold text-[#141414] dark:text-white">
                  <Loader2
                    className="size-4 animate-spin text-[#1856FF]"
                    aria-hidden
                  />
                  Compressing…
                  <span className="text-[10px] font-normal text-[#3A344E]/60 dark:text-white/45">
                    worker pool ×{workerCount}
                  </span>
                </span>
                {compressionProgress && (
                  <span className="font-mono text-xs text-[#3A344E] dark:text-white/60">
                    {compressionProgress.done} / {compressionProgress.total}
                  </span>
                )}
              </div>
              <ProgressBar value={compressionPercent} tone="primary" />
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* ── Progress: download ───────────────────────────────────────── */}
      {isDownloading && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="mb-6"
        >
          <Card className="border-[#3A344E]/25 dark:border-white/10">
            <CardContent className="space-y-3 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#141414] dark:text-white">
                <Loader2
                  className="size-4 animate-spin text-[#E89558]"
                  aria-hidden
                />
                {showDownloadModeToggle && downloadMode === "individual"
                  ? "Preparing individual downloads…"
                  : "Building ZIP archive…"}
              </div>
              <IndeterminateBar />
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* ── Config ───────────────────────────────────────────────────── */}
      <CompressionConfigCard
        baseName={config.baseName}
        batchSize={config.batchSize}
        quality={config.quality}
        onBaseNameChange={setBaseName}
        onBatchSizeChange={setBatchSize}
        onQualityChange={setQuality}
      />

      {/* ── Drop zone & upload stats ─────────────────────────────────── */}
      <UploadDropZone
        queueIsFull={queueIsFull}
        slotsRemaining={slotsRemaining}
        isDragging={isDragging}
        uploadStats={uploadStats}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onFileUpload={handleFileUpload}
      />

      {/* ── Actions ──────────────────────────────────────────────────── */}
      <ActionToolbar
        totalCount={images.length}
        pendingCount={pendingCount}
        completedCount={completedCount}
        isCompressing={isCompressing}
        isDownloading={isDownloading}
        showDownloadModeToggle={showDownloadModeToggle}
        downloadMode={downloadMode}
        downloadLabel={downloadLabel}
        onCompress={() => void handleCompress()}
        onCancelCompression={handleCancelCompression}
        onDownloadModeChange={setDownloadMode}
        onDownload={() => void handleDownload()}
        onRequestReset={() => setPendingConfirm("reset")}
        onRequestClear={() => setPendingConfirm("clear")}
      />

      {/* ── Image grid & pagination ──────────────────────────────────── */}
      <ImageGridSection
        imagesCount={images.length}
        pagedImages={pagedImages}
        safePage={safePage}
        totalPages={totalPages}
        itemsPerPage={ITEMS_PER_PAGE}
        pageNumbers={pageNumbers}
        completedCount={completedCount}
        pendingCount={pendingCount}
        errorCount={errorCount}
        isCompressing={isCompressing}
        isDownloading={isDownloading}
        onRemoveImage={handleRemoveImage}
        onPreviewImage={setPreviewImageId}
        onPageChange={setCurrentPage}
      />
    </>
  );
}
