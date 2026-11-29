"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ImageDropZone } from "@/components/image/shared/ImageDropZone";
import { SUPPORTED_MIME_TYPES } from "@/const/image-extensions.const";
import { toast } from "@/store/toastStore";
import {
  resizeBatchWithPool,
  resizeSingleImage,
} from "@/utils/image/resizer/resizerPool";
import type { ResizeConfig } from "@/utils/image/resizer/resizerPipeline";
import { normalizeErrorMessage } from "@/utils/image/shared/errorNormalization";
import { computeFileHash } from "@/utils/image/shared/fileHash";
import { getImageDimensions } from "@/utils/image/shared/imageDimensions";
import { downloadBlob } from "@/utils/image/shared/imageDownload";
import { validateImage } from "@/utils/image/shared/validation";
import {
  toResizerResult,
  type ResizerQueueItem,
} from "../resizerTypes";
import DimensionsPanel from "./DimensionsPanel";
import ExportSettingsPanel from "./ExportSettingsPanel";
import ResizerQueueSection from "./ResizerQueueSection";
import StatsDashboard from "./StatsDashboard";

const ACCEPT_FORMATS = [
  ...SUPPORTED_MIME_TYPES,
  "image/jpg",
  "image/pjpeg",
] as const;

const DEFAULT_CONFIG: ResizeConfig = {
  sizingMode: "dimensions",
  targetWidth: 1200,
  targetHeight: 630,
  scalePercent: 50,
  maintainAspect: true,
  fitMode: "contain",
  padBackground: "transparent",
  outputFormat: "auto",
  quality: 88,
  preventUpscaling: false,
};

function revokeItemUrls(item: ResizerQueueItem): void {
  if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  if (item.result?.url) URL.revokeObjectURL(item.result.url);
}

export default function ResizerWorkspace() {
  const [items, setItems] = useState<ResizerQueueItem[]>([]);
  const [config, setConfig] = useState<ResizeConfig>(DEFAULT_CONFIG);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [processedInBatch, setProcessedInBatch] = useState(0);
  const [totalInBatch, setTotalInBatch] = useState(0);

  const itemsRef = useRef<ResizerQueueItem[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Clean up all remaining Object URLs and active worker batch on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      for (const item of itemsRef.current) {
        revokeItemUrls(item);
      }
    };
  }, []);

  const referenceRatio = useMemo(() => {
    const firstDecoded = items.find(
      (i) => i.sourceWidth && i.sourceHeight && i.sourceHeight > 0,
    );
    if (!firstDecoded || !firstDecoded.sourceWidth || !firstDecoded.sourceHeight) {
      return null;
    }
    return firstDecoded.sourceWidth / firstDecoded.sourceHeight;
  }, [items]);

  const handleFilesSelected = async (files: File[]) => {
    const existingHashes = new Set(itemsRef.current.map((i) => i.hash));
    const newlyAdded: ResizerQueueItem[] = [];
    let skippedDuplicates = 0;
    let rejectedCount = 0;

    for (const file of files) {
      const validation = validateImage(file, {
        allowedFormats: ACCEPT_FORMATS,
        maxFileSizeMB: 35,
      });
      if (!validation.valid) {
        rejectedCount++;
        continue;
      }

      const hash = await computeFileHash(file);
      if (existingHashes.has(hash)) {
        skippedDuplicates++;
        continue;
      }
      existingHashes.add(hash);

      newlyAdded.push({
        id: `${hash}-${crypto.randomUUID().slice(0, 8)}`,
        hash,
        file,
        previewUrl: URL.createObjectURL(file),
        sourceWidth: null,
        sourceHeight: null,
        status: "pending",
      });
    }

    if (rejectedCount > 0) {
      toast({
        message: `${rejectedCount} file(s) skipped (unsupported format or > 35 MB).`,
        variant: "warning",
      });
    }
    if (skippedDuplicates > 0) {
      toast({
        message: `${skippedDuplicates} duplicate file(s) already in queue.`,
        variant: "info",
      });
    }
    if (newlyAdded.length === 0) return;

    setItems((prev) => [...prev, ...newlyAdded]);

    // Eagerly decode upright source dimensions for each new item
    await Promise.all(
      newlyAdded.map(async (entry) => {
        try {
          const dims = await getImageDimensions(entry.file);
          setItems((prev) =>
            prev.map((item) =>
              item.id === entry.id
                ? { ...item, sourceWidth: dims.width, sourceHeight: dims.height }
                : item,
            ),
          );
        } catch {
          // Will surface cleanly during resize if browser cannot decode
        }
      }),
    );

    toast({ message: `Added ${newlyAdded.length} image(s) to queue.`, variant: "success" });
  };

  const runBatch = async (targets: ResizerQueueItem[]) => {
    if (targets.length === 0 || isBatchRunning) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsBatchRunning(true);
    setProcessedInBatch(0);
    setTotalInBatch(targets.length);

    let completedCount = 0;
    let successCount = 0;
    let errorCount = 0;

    try {
      await resizeBatchWithPool(
        targets.map((t) => ({ id: t.id, file: t.file })),
        config,
        {
          signal: controller.signal,
          onItemStart: (id) => {
            setItems((prev) =>
              prev.map((item) =>
                item.id === id
                  ? { ...item, status: "processing", error: undefined }
                  : item,
              ),
            );
          },
          onItemComplete: (id, outcome) => {
            completedCount++;
            successCount++;
            setProcessedInBatch(completedCount);
            const nextResult = toResizerResult(outcome);
            setItems((prev) =>
              prev.map((item) => {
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
              }),
            );
          },
          onItemError: (id, err) => {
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

      if (!controller.signal.aborted) {
        if (errorCount === 0) {
          toast({
            message: `Resized ${successCount} image(s) successfully.`,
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
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsBatchRunning(false);
    }
  };

  const handleResizePending = () => {
    const pending = items.filter(
      (i) => i.status === "pending" || i.status === "error",
    );
    void runBatch(pending);
  };

  const handleResizeAll = () => {
    void runBatch(items);
  };

  const handleResizeOne = async (id: string) => {
    const target = items.find((i) => i.id === id);
    if (!target || isBatchRunning) return;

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
      );
      const nextResult = toResizerResult(outcome);
      setItems((prev) =>
        prev.map((item) => {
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
        }),
      );
      toast({ message: `Resized ${target.file.name}.`, variant: "success" });
    } catch (err) {
      const message = normalizeErrorMessage(err, "Failed to resize image.");
      setItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, status: "error", error: message } : item,
        ),
      );
      toast({ message, variant: "error" });
    }
  };

  const handleRemoveOne = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) revokeItemUrls(target);
      return prev.filter((i) => i.id !== id);
    });
  };

  const handleClearAll = () => {
    abortRef.current?.abort();
    for (const item of items) revokeItemUrls(item);
    setItems([]);
    setProcessedInBatch(0);
    setTotalInBatch(0);
    toast({ message: "Cleared resize queue.", variant: "info" });
  };

  const handleCancelBatch = () => {
    abortRef.current?.abort();
    setIsBatchRunning(false);
    setItems((prev) =>
      prev.map((item) =>
        item.status === "processing" ? { ...item, status: "pending" } : item,
      ),
    );
    toast({ message: "Batch resize cancelled.", variant: "info" });
  };

  const handleDownloadZip = async () => {
    const doneItems = items.filter((i) => i.status === "done" && i.result);
    if (doneItems.length === 0 || isZipping) return;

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

      // STORE skips slow DEFLATE re-compression of already compressed PNG/JPEG/WebP/AVIF bytes
      const zipBlob = await zip.generateAsync({
        type: "blob",
        compression: "STORE",
      });
      downloadBlob(zipBlob, `quantipixor-resized-${doneItems.length}.zip`);
      toast({ message: `Exported ${doneItems.length} image(s) as ZIP.`, variant: "success" });
    } catch (err) {
      toast({
        message: normalizeErrorMessage(err, "Failed to build ZIP archive."),
        variant: "error",
      });
    } finally {
      setIsZipping(false);
    }
  };

  const pendingCount = items.filter(
    (i) => i.status === "pending" || i.status === "error",
  ).length;
  const doneCount = items.filter((i) => i.status === "done" && i.result).length;

  return (
    <div className="space-y-6">
      <ImageDropZone
        inputId="resizer-batch-file-input"
        accept="image/*"
        multiple={true}
        disabled={isBatchRunning}
        buttonLabel="Add images to resize"
        helperText="Drop single or batch PNG, JPEG, WebP, AVIF, SVG, or GIF images · deduplicated locally · processed in parallel Web Workers"
        onFilesSelected={handleFilesSelected}
      />

      {items.length > 0 && <StatsDashboard items={items} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <DimensionsPanel
          config={config}
          referenceRatio={referenceRatio}
          disabled={isBatchRunning}
          onChange={setConfig}
        />

        <ExportSettingsPanel
          config={config}
          totalCount={items.length}
          pendingCount={pendingCount}
          doneCount={doneCount}
          isBatchRunning={isBatchRunning}
          isZipping={isZipping}
          processedInBatch={processedInBatch}
          totalInBatch={totalInBatch}
          onChange={setConfig}
          onResizePending={handleResizePending}
          onResizeAll={handleResizeAll}
          onCancelBatch={handleCancelBatch}
          onDownloadZip={handleDownloadZip}
          onClearAll={handleClearAll}
        />
      </div>

      <ResizerQueueSection
        items={items}
        isBatchRunning={isBatchRunning}
        onResizeOne={handleResizeOne}
        onRemoveOne={handleRemoveOne}
      />
    </div>
  );
}
