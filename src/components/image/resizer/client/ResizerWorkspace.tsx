"use client";

import type React from "react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import dynamic from "next/dynamic";
import { CloudUpload, Plus, Sparkles } from "lucide-react";
import { ImageDropZone } from "@/components/image/shared/ImageDropZone";
import { Button } from "@/components/ui/button";
import {
  FILE_INPUT_ACCEPT,
  SUPPORTED_MIME_TYPES,
} from "@/const/image-extensions.const";
import { toast } from "@/store/toastStore";
import {
  getConfigSignature,
  probeResizerImage,
  type ResizeConfig,
} from "@/utils/image/resizer/resizerPipeline";
import {
  getResizerConcurrency,
  resizeBatchWithPool,
  resizeSingleImage,
} from "@/utils/image/resizer/resizerPool";
import { pLimit } from "@/utils/image/shared/concurrency";
import { normalizeErrorMessage } from "@/utils/image/shared/errorNormalization";
import { computeFileHash } from "@/utils/image/shared/fileHash";
import { downloadBlob } from "@/utils/image/shared/imageDownload";
import { validateImage } from "@/utils/image/shared/validation";
import { cn } from "@/lib/utils";
import {
  RESIZER_MAX_FILE_SIZE_MB,
  RESIZER_MAX_TOTAL_IMAGES,
  toResizerResult,
  type ResizerQueueItem,
} from "../../../../types/resizer.types";
import DimensionsPanel, { type ReferenceImageInfo } from "./DimensionsPanel";
import ExportSettingsPanel, {
  type ResizerDownloadMode,
} from "./ExportSettingsPanel";
import type { ResizerConfirmAction } from "./ResizerConfirmDialog";
import ResizerQueueSection from "./ResizerQueueSection";
import StatsDashboard from "./StatsDashboard";

const ResizerConfirmDialog = dynamic(
  () =>
    import("./ResizerConfirmDialog").then((mod) => mod.ResizerConfirmDialog),
  { ssr: false },
);

const ResizerPreviewDialog = dynamic(() => import("./ResizerPreviewDialog"), {
  ssr: false,
});

const ACCEPT_FORMATS = [
  ...SUPPORTED_MIME_TYPES,
  "image/jpg",
  "image/pjpeg",
  "image/jfif",
] as const;

const DEFAULT_CONFIG: ResizeConfig = {
  sizingMode: "dimensions",
  targetWidth: 1200,
  targetHeight: 630,
  scalePercent: 50,
  maintainAspect: true,
  fitMode: "contain",
  cropAnchor: "center",
  padBackground: "transparent",
  padCustomColor: "#f4f6fb",
  alphaMatte: "white",
  outputFormat: "auto",
  quality: 88,
  preventUpscaling: false,
};

const subscribeNoop = () => () => { };

function revokeItemUrls(item: ResizerQueueItem): void {
  if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  if (item.result?.url) URL.revokeObjectURL(item.result.url);
}

export default function ResizerWorkspace() {
  const [items, setItems] = useState<ResizerQueueItem[]>([]);
  const [config, setConfig] = useState<ResizeConfig>(DEFAULT_CONFIG);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [activeSingleId, setActiveSingleId] = useState<string | null>(null);
  const [isZipping, setIsZipping] = useState(false);
  const [processedInBatch, setProcessedInBatch] = useState(0);
  const [totalInBatch, setTotalInBatch] = useState(0);
  const [downloadMode, setDownloadMode] = useState<ResizerDownloadMode>("zip");
  const [confirmAction, setConfirmAction] =
    useState<ResizerConfirmAction | null>(null);
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [isWorkspaceDragging, setIsWorkspaceDragging] = useState(false);

  const workerCount = useSyncExternalStore(
    subscribeNoop,
    () => getResizerConcurrency(),
    () => 3,
  );

  const itemsRef = useRef<ResizerQueueItem[]>([]);
  const inFlightHashesRef = useRef<Set<string>>(new Set());
  const workspaceEpochRef = useRef(0);
  const batchAbortRef = useRef<AbortController | null>(null);
  const singleAbortRef = useRef<AbortController | null>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Clean up all Object URLs and abort active workers on unmount
  useEffect(() => {
    return () => {
      batchAbortRef.current?.abort();
      singleAbortRef.current?.abort();
      for (const item of itemsRef.current) {
        revokeItemUrls(item);
      }
    };
  }, []);

  const isBusy = isBatchRunning || activeSingleId !== null;
  const configSignature = useMemo(() => getConfigSignature(config), [config]);

  const referenceImage: ReferenceImageInfo | null = useMemo(() => {
    const firstDecoded = items.find(
      (i) => i.sourceWidth && i.sourceHeight && i.sourceHeight > 0,
    );
    if (!firstDecoded || !firstDecoded.sourceWidth || !firstDecoded.sourceHeight) {
      return null;
    }
    return {
      width: firstDecoded.sourceWidth,
      height: firstDecoded.sourceHeight,
      name: firstDecoded.file.name,
    };
  }, [items]);

  const previewItem = useMemo(
    () => items.find((i) => i.id === previewItemId) ?? null,
    [items, previewItemId],
  );

  const handleFilesSelected = useCallback(async (files: File[]) => {
    if (files.length === 0) return;

    const epoch = workspaceEpochRef.current;
    const currentTotal = itemsRef.current.length;
    const slotsLeft = Math.max(0, RESIZER_MAX_TOTAL_IMAGES - currentTotal);

    if (slotsLeft === 0) {
      toast({
        message: `Queue cap of ${RESIZER_MAX_TOTAL_IMAGES} images reached — remove items or clear first.`,
        variant: "warning",
      });
      return;
    }

    const existingHashes = new Set([
      ...itemsRef.current.map((i) => i.hash),
      ...inFlightHashesRef.current,
    ]);
    const newlyAdded: ResizerQueueItem[] = [];
    let skippedDuplicates = 0;
    let rejectedCount = 0;
    let truncatedCount = 0;

    for (const file of files) {
      if (newlyAdded.length >= slotsLeft) {
        truncatedCount++;
        continue;
      }

      const validation = validateImage(file, {
        allowedFormats: ACCEPT_FORMATS,
        maxFileSizeMB: RESIZER_MAX_FILE_SIZE_MB,
      });
      if (!validation.valid) {
        rejectedCount++;
        continue;
      }

      const hash = await computeFileHash(file);
      if (epoch !== workspaceEpochRef.current) {
        return;
      }

      if (existingHashes.has(hash) || inFlightHashesRef.current.has(hash)) {
        skippedDuplicates++;
        continue;
      }

      existingHashes.add(hash);
      inFlightHashesRef.current.add(hash);

      newlyAdded.push({
        id: `${hash}-${crypto.randomUUID().slice(0, 8)}`,
        hash,
        file,
        previewUrl: URL.createObjectURL(file),
        sourceWidth: null,
        sourceHeight: null,
        detectedMime: validation.effectiveMime ?? (file.type || null),
        isAnimated: false,
        animationKind: null,
        decodeFailed: false,
        status: "pending",
      });
    }

    for (const entry of newlyAdded) {
      inFlightHashesRef.current.delete(entry.hash);
    }

    if (epoch !== workspaceEpochRef.current) {
      for (const entry of newlyAdded) {
        revokeItemUrls(entry);
      }
      return;
    }

    if (rejectedCount > 0) {
      toast({
        message: `${rejectedCount} file(s) skipped (unsupported format, empty, or > ${RESIZER_MAX_FILE_SIZE_MB} MB).`,
        variant: "warning",
      });
    }
    if (skippedDuplicates > 0) {
      toast({
        message: `${skippedDuplicates} duplicate file(s) already in queue.`,
        variant: "info",
      });
    }
    if (truncatedCount > 0) {
      toast({
        message: `${truncatedCount} file(s) skipped (max ${RESIZER_MAX_TOTAL_IMAGES} images in queue).`,
        variant: "warning",
      });
    }
    if (newlyAdded.length === 0) return;

    setItems((prev) => [...prev, ...newlyAdded]);
    toast({
      message: `Added ${newlyAdded.length} image${newlyAdded.length === 1 ? "" : "s"} to queue.`,
      variant: "success",
    });

    // Bounded concurrent decode probe so large batches don't spike memory
    const probeTasks = newlyAdded.map((entry) => async () => {
      if (epoch !== workspaceEpochRef.current) return;
      try {
        const probe = await probeResizerImage(entry.file);
        if (epoch !== workspaceEpochRef.current) return;
        setItems((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? {
                ...item,
                sourceWidth: probe.width,
                sourceHeight: probe.height,
                detectedMime: probe.canonicalMime,
                isAnimated: probe.isAnimated,
                animationKind: probe.animationKind,
                decodeFailed: false,
              }
              : item,
          ),
        );
      } catch {
        if (epoch !== workspaceEpochRef.current) return;
        setItems((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? {
                ...item,
                decodeFailed: true,
                status: "error",
                error:
                  "Cannot decode image in this browser (corrupted file or unsupported codec).",
              }
              : item,
          ),
        );
      }
    });

    await pLimit(probeTasks, 4);
  }, []);

  // Clipboard Ctrl+V image paste support
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isBusy) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      const pastedFiles: File[] = [];
      const itemsList = e.clipboardData?.items;
      if (itemsList) {
        for (const item of Array.from(itemsList)) {
          if (item.kind === "file" && item.type.startsWith("image/")) {
            const file = item.getAsFile();
            if (file) pastedFiles.push(file);
          }
        }
      }
      if (pastedFiles.length === 0 && e.clipboardData?.files.length) {
        pastedFiles.push(...Array.from(e.clipboardData.files));
      }

      if (pastedFiles.length > 0) {
        e.preventDefault();
        void handleFilesSelected(pastedFiles);
      }
    };

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [handleFilesSelected, isBusy]);

  const runBatch = async (targets: ResizerQueueItem[]) => {
    const runnable = targets.filter((t) => !t.decodeFailed);
    if (runnable.length === 0 || isBusy) return;

    batchAbortRef.current?.abort();
    const controller = new AbortController();
    batchAbortRef.current = controller;
    const activeEpoch = workspaceEpochRef.current;
    const runSignature = getConfigSignature(config);

    setIsBatchRunning(true);
    setProcessedInBatch(0);
    setTotalInBatch(runnable.length);

    let completedCount = 0;
    let successCount = 0;
    let errorCount = 0;

    try {
      await resizeBatchWithPool(
        runnable.map((t) => ({ id: t.id, file: t.file })),
        config,
        {
          signal: controller.signal,
          onItemStart: (id) => {
            if (activeEpoch !== workspaceEpochRef.current) return;
            setItems((prev) =>
              prev.map((item) =>
                item.id === id
                  ? { ...item, status: "processing", error: undefined }
                  : item,
              ),
            );
          },
          onItemComplete: (id, outcome) => {
            if (
              activeEpoch !== workspaceEpochRef.current ||
              controller.signal.aborted
            ) {
              return;
            }
            completedCount++;
            successCount++;
            setProcessedInBatch(completedCount);
            const nextResult = toResizerResult(outcome, runSignature);
            setItems((prev) => {
              const found = prev.some((item) => item.id === id);
              if (!found) {
                URL.revokeObjectURL(nextResult.url);
                return prev;
              }
              return prev.map((item) => {
                if (item.id !== id) return item;
                if (item.result?.url) URL.revokeObjectURL(item.result.url);
                return {
                  ...item,
                  sourceWidth: item.sourceWidth ?? outcome.sourceWidth,
                  sourceHeight: item.sourceHeight ?? outcome.sourceHeight,
                  status: "done",
                  error: undefined,
                  result: nextResult,
                };
              });
            });
          },
          onItemError: (id, err) => {
            if (
              activeEpoch !== workspaceEpochRef.current ||
              controller.signal.aborted
            ) {
              return;
            }
            completedCount++;
            errorCount++;
            setProcessedInBatch(completedCount);
            setItems((prev) =>
              prev.map((item) =>
                item.id === id
                  ? { ...item, status: "error", error: err.message }
                  : item,
              ),
            );
          },
        },
      );

      if (
        !controller.signal.aborted &&
        activeEpoch === workspaceEpochRef.current
      ) {
        if (errorCount === 0) {
          toast({
            message: `Resized ${successCount} image${successCount === 1 ? "" : "s"} successfully.`,
            variant: "success",
          });
        } else {
          toast({
            message: `Completed ${successCount} image(s); ${errorCount} failed.`,
            variant: "warning",
          });
        }
      }
    } finally {
      if (batchAbortRef.current === controller) {
        batchAbortRef.current = null;
        setIsBatchRunning(false);
      }
    }
  };

  const handleResizePending = () => {
    const pending = items.filter(
      (i) => !i.decodeFailed && (i.status === "pending" || i.status === "error"),
    );
    void runBatch(pending);
  };

  const handleRetryFailed = () => {
    const failed = items.filter((i) => !i.decodeFailed && i.status === "error");
    void runBatch(failed);
  };

  const handleResizeAll = () => {
    void runBatch(items);
  };

  const handleResizeOne = async (id: string) => {
    const target = items.find((i) => i.id === id);
    if (!target || target.decodeFailed || isBusy) return;

    singleAbortRef.current?.abort();
    const controller = new AbortController();
    singleAbortRef.current = controller;
    const activeEpoch = workspaceEpochRef.current;
    const runSignature = getConfigSignature(config);

    setActiveSingleId(id);
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, status: "processing", error: undefined }
          : item,
      ),
    );

    try {
      const outcome = await resizeSingleImage(
        target.file,
        target.file.name,
        config,
        controller.signal,
      );
      if (
        controller.signal.aborted ||
        activeEpoch !== workspaceEpochRef.current
      ) {
        return;
      }

      const nextResult = toResizerResult(outcome, runSignature);
      setItems((prev) => {
        const exists = prev.some((item) => item.id === id);
        if (!exists) {
          URL.revokeObjectURL(nextResult.url);
          return prev;
        }
        return prev.map((item) => {
          if (item.id !== id) return item;
          if (item.result?.url) URL.revokeObjectURL(item.result.url);
          return {
            ...item,
            sourceWidth: item.sourceWidth ?? outcome.sourceWidth,
            sourceHeight: item.sourceHeight ?? outcome.sourceHeight,
            status: "done",
            error: undefined,
            result: nextResult,
          };
        });
      });
      toast({ message: `Resized ${target.file.name}.`, variant: "success" });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setItems((prev) =>
          prev.map((item) =>
            item.id === id && item.status === "processing"
              ? { ...item, status: item.result ? "done" : "pending" }
              : item,
          ),
        );
        return;
      }
      const message = normalizeErrorMessage(err, "Failed to resize image.");
      setItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, status: "error", error: message } : item,
        ),
      );
      toast({ message, variant: "error" });
    } finally {
      if (singleAbortRef.current === controller) {
        singleAbortRef.current = null;
        setActiveSingleId(null);
      }
    }
  };

  const handleRemoveOne = (id: string) => {
    if (isBusy) return;
    const index = itemsRef.current.findIndex((i) => i.id === id);
    const target = index >= 0 ? itemsRef.current[index] : undefined;
    if (!target) return;

    const snapshotEpoch = workspaceEpochRef.current;
    const snapshotFile = target.file;
    const snapshotResult = target.result
      ? { ...target.result }
      : undefined;
    const snapshotItem = { ...target };

    if (previewItemId === id) setPreviewItemId(null);
    revokeItemUrls(target);
    setItems((prev) => prev.filter((i) => i.id !== id));

    toast({
      variant: "info",
      title: "Removed",
      message: `"${snapshotFile.name}" removed from queue.`,
      action: {
        label: "Undo",
        onClick: () => {
          if (workspaceEpochRef.current !== snapshotEpoch) return;
          const restored: ResizerQueueItem = {
            ...snapshotItem,
            previewUrl: URL.createObjectURL(snapshotFile),
            result: snapshotResult
              ? {
                ...snapshotResult,
                url: URL.createObjectURL(snapshotResult.blob),
              }
              : undefined,
          };
          setItems((prev) => {
            if (prev.some((i) => i.id === restored.id)) {
              revokeItemUrls(restored);
              return prev;
            }
            const next = [...prev];
            const safeIdx = Math.max(0, Math.min(index, next.length));
            next.splice(safeIdx, 0, restored);
            return next;
          });
        },
      },
    });
  };

  const handleConfirmAction = (action: ResizerConfirmAction) => {
    setConfirmAction(null);
    if (action === "clear") {
      workspaceEpochRef.current += 1;
      inFlightHashesRef.current.clear();
      batchAbortRef.current?.abort();
      singleAbortRef.current?.abort();
      for (const item of itemsRef.current) revokeItemUrls(item);
      setItems([]);
      setPreviewItemId(null);
      setProcessedInBatch(0);
      setTotalInBatch(0);
      setIsBatchRunning(false);
      setActiveSingleId(null);
      toast({ message: "Cleared resize queue.", variant: "info" });
      return;
    }

    // Reset results while keeping uploaded source files
    setItems((prev) =>
      prev.map((item) => {
        if (item.result?.url) URL.revokeObjectURL(item.result.url);
        return {
          ...item,
          status: item.decodeFailed ? "error" : "pending",
          error: item.decodeFailed ? item.error : undefined,
          result: undefined,
        };
      }),
    );
    toast({
      message: "Cleared resized results — source files kept in queue.",
      variant: "success",
    });
  };

  const handleCancelBatch = () => {
    batchAbortRef.current?.abort();
    batchAbortRef.current = null;
    setIsBatchRunning(false);
    setItems((prev) =>
      prev.map((item) =>
        item.status === "processing"
          ? { ...item, status: item.result ? "done" : "pending" }
          : item,
      ),
    );
    toast({ message: "Batch resize cancelled.", variant: "info" });
  };

  const handleDownloadOutput = async () => {
    const doneItems = items.filter((i) => i.status === "done" && i.result);
    if (doneItems.length === 0 || isZipping) return;

    // Single completed image: save directly
    if (doneItems.length === 1) {
      const only = doneItems[0]!.result!;
      downloadBlob(only.blob, only.filename);
      toast({
        message: `Downloaded ${only.filename}.`,
        variant: "success",
      });
      return;
    }

    // 2-9 completed images in individual mode: download sequentially with short stagger
    if (doneItems.length <= 9 && downloadMode === "individual") {
      setIsZipping(true);
      try {
        for (let idx = 0; idx < doneItems.length; idx++) {
          const res = doneItems[idx]!.result!;
          downloadBlob(res.blob, res.filename);
          if (idx < doneItems.length - 1) {
            await new Promise((r) => setTimeout(r, 120));
          }
        }
        toast({
          message: `Started ${doneItems.length} individual file downloads.`,
          variant: "success",
        });
      } finally {
        setIsZipping(false);
      }
      return;
    }

    // ZIP package (STORE avoids wasteful re-deflation on compressed pixel formats)
    setIsZipping(true);
    try {
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();
      const usedNames = new Map<string, number>();

      for (const item of doneItems) {
        const res = item.result!;
        const count = usedNames.get(res.filename) ?? 0;
        usedNames.set(res.filename, count + 1);
        const safeName =
          count === 0
            ? res.filename
            : res.filename.replace(/(\.[^/.]+)$/, `-(${count})$1`);
        zip.file(safeName, res.blob);
      }

      const zipBlob = await zip.generateAsync({
        type: "blob",
        compression: "STORE",
      });
      downloadBlob(zipBlob, `quantipixor-resized-${doneItems.length}.zip`);
      toast({
        message: `Exported ${doneItems.length} image(s) as ZIP.`,
        variant: "success",
      });
    } catch (err) {
      toast({
        message: normalizeErrorMessage(err, "Failed to build ZIP archive."),
        variant: "error",
      });
    } finally {
      setIsZipping(false);
    }
  };

  // Workspace-wide drag & drop handlers
  const handleWorkspaceDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (isBusy) return;
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsWorkspaceDragging(true);
  };

  const handleWorkspaceDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (isBusy) return;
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
    if (isBusy) return;
    if (!e.dataTransfer.files?.length) return;
    e.preventDefault();
    void handleFilesSelected(Array.from(e.dataTransfer.files));
  };

  const pendingCount = items.filter(
    (i) => !i.decodeFailed && (i.status === "pending" || i.status === "error"),
  ).length;
  const doneCount = items.filter((i) => i.status === "done" && i.result).length;
  const staleCount = items.filter(
    (i) =>
      i.status === "done" &&
      i.result &&
      i.result.configSignature !== configSignature,
  ).length;

  return (
    <div
      onDragEnter={handleWorkspaceDragEnter}
      onDragOver={handleWorkspaceDragOver}
      onDragLeave={handleWorkspaceDragLeave}
      onDrop={handleWorkspaceDrop}
      className="relative space-y-6"
    >
      {/* Workspace drop overlay when queue already has images */}
      {items.length > 0 && isWorkspaceDragging && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[#1856FF]/12 backdrop-blur-xs"
        >
          <div className="flex flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-[#1856FF] bg-white/95 px-8 py-6 shadow-2xl dark:bg-[#15131f]/95">
            <CloudUpload className="size-10 text-[#1856FF]" />
            <p className="text-sm font-semibold text-[#141414] dark:text-white">
              Drop images anywhere to add to resize queue
            </p>
          </div>
        </div>
      )}

      {confirmAction !== null && (
        <ResizerConfirmDialog
          action={confirmAction}
          open={confirmAction !== null}
          onOpenChange={(open) => {
            if (!open) setConfirmAction(null);
          }}
          totalCount={items.length}
          doneCount={doneCount}
          onConfirm={handleConfirmAction}
        />
      )}

      {previewItem !== null && (
        <ResizerPreviewDialog
          key={previewItem.id}
          item={previewItem}
          config={config}
          open={Boolean(previewItem)}
          isBusy={isBusy}
          onOpenChange={(open) => {
            if (!open) setPreviewItemId(null);
          }}
          onResizeOne={(id) => void handleResizeOne(id)}
        />
      )}

      {/* Prominent dropzone when empty; compact add-more bar once images are loaded */}
      {items.length === 0 ? (
        <div className="space-y-4">
          <ImageDropZone
            inputId="resizer-batch-file-input"
            accept={FILE_INPUT_ACCEPT}
            multiple={true}
            disabled={isBusy}
            buttonLabel="Add images to resize"
            helperText={`Drag & drop, browse, or paste (Ctrl+V) · PNG, JPEG, WebP, AVIF, SVG, GIF, BMP · up to ${RESIZER_MAX_FILE_SIZE_MB} MB each`}
            onFilesSelected={(files) => void handleFilesSelected(files)}
            className="mb-0"
          />

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-2xl border border-black/8 bg-white/70 px-4 py-3 text-xs text-[#141414]/70 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.03] dark:text-white/65">
            <span className="flex items-center gap-1.5 font-medium text-[#141414] dark:text-white">
              <Sparkles className="size-3.5 text-[#1856FF]" aria-hidden="true" />
              Quick tip:
            </span>
            <span>Resize 1 image or batch up to {RESIZER_MAX_TOTAL_IMAGES.toLocaleString()}</span>
            <span className="hidden sm:inline" aria-hidden="true">·</span>
            <span>Exact px, % scale, or presets</span>
            <span className="hidden sm:inline" aria-hidden="true">·</span>
            <span>100% local in Web Workers</span>
          </div>
        </div>
      ) : (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed px-4 py-3 transition-colors backdrop-blur-md",
            isWorkspaceDragging
              ? "border-[#1856FF] bg-[#1856FF]/10"
              : "border-[#3A344E]/20 bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] dark:border-white/12",
          )}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#1856FF]/10 text-[#1856FF]">
              <CloudUpload className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#141414] dark:text-white">
                {items.length} image{items.length === 1 ? "" : "s"} in studio queue
              </p>
              <p className="truncate text-xs text-[#141414]/60 dark:text-white/60">
                Drop more files anywhere, paste (Ctrl+V), or browse ·{" "}
                {(RESIZER_MAX_TOTAL_IMAGES - items.length).toLocaleString()} slots left
              </p>
            </div>
          </div>

          <div>
            <input
              ref={addMoreInputRef}
              id="resizer-add-more-input"
              type="file"
              multiple
              accept={FILE_INPUT_ACCEPT}
              disabled={isBusy || items.length >= RESIZER_MAX_TOTAL_IMAGES}
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                if (picked.length > 0) void handleFilesSelected(picked);
                e.target.value = "";
              }}
              className="sr-only"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isBusy || items.length >= RESIZER_MAX_TOTAL_IMAGES}
              onClick={() => addMoreInputRef.current?.click()}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add more images
            </Button>
          </div>
        </div>
      )}

      {items.length > 0 && <StatsDashboard items={items} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <DimensionsPanel
          config={config}
          referenceImage={referenceImage}
          disabled={isBusy}
          onChange={setConfig}
        />

        <ExportSettingsPanel
          config={config}
          totalCount={items.length}
          pendingCount={pendingCount}
          doneCount={doneCount}
          staleCount={staleCount}
          isBusy={isBusy}
          isBatchRunning={isBatchRunning}
          isZipping={isZipping}
          processedInBatch={processedInBatch}
          totalInBatch={totalInBatch}
          workerCount={workerCount}
          downloadMode={downloadMode}
          onDownloadModeChange={setDownloadMode}
          onChange={setConfig}
          onResizePending={handleResizePending}
          onResizeAll={handleResizeAll}
          onCancelBatch={handleCancelBatch}
          onDownloadOutput={() => void handleDownloadOutput()}
          onRequestReset={() => setConfirmAction("reset")}
          onRequestClear={() => setConfirmAction("clear")}
        />
      </div>

      <ResizerQueueSection
        items={items}
        config={config}
        configSignature={configSignature}
        isBusy={isBusy}
        onResizeOne={(id) => void handleResizeOne(id)}
        onRetryFailed={handleRetryFailed}
        onRemoveOne={handleRemoveOne}
        onPreviewOne={setPreviewItemId}
      />
    </div>
  );
}
