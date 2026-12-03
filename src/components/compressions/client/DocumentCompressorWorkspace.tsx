"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import {
  Archive,
  FileStack,
  HardDrive,
  Loader2,
  TrendingDown,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { StatCard } from "@/components/image/batch-compressor/StatCard";
import { MAX_TOTAL_DOCUMENTS } from "@/const/documentCompressor.const";
import {
  useDocumentBatchProgress,
  useDocumentOptions,
  useDocumentOutputConfig,
  useDocumentQueueCounts,
  useDocumentUploadStats,
  useDocuments,
  useIsDocumentCompressing,
  useIsDocumentDownloading,
} from "@/hooks/useDocumentCompressor";
import { documentCompressionPool } from "@/lib/compressions/documentWorkerPool";
import { buildPaginationPages } from "@/lib/pagination";
import { useDocumentCompressorStore } from "@/store/documentCompressorStore";
import { toast } from "@/store/toastStore";
import type { DocumentItem } from "@/types/document-compressor.types";
import { calculateCompressionStats } from "@/utils/document/validation";
import { formatBytes } from "@/utils/image/shared/formatBytes";
import {
  DocumentActionToolbar,
  type DocumentDownloadMode,
} from "./DocumentActionToolbar";
import { DocumentCompressionSettings } from "./DocumentCompressionSettings";
import type { DocumentConfirmAction } from "./DocumentConfirmDialog";
import { DocumentDropZone } from "./DocumentDropZone";
import { DocumentProgressBar } from "./DocumentProgressBar";
import {
  DocumentQueueList,
  type DocumentQueueFilter,
} from "./DocumentQueueList";

const DocumentConfirmDialog = dynamic(
  () =>
    import("./DocumentConfirmDialog").then((m) => m.DocumentConfirmDialog),
  { ssr: false },
);

const PdfPasswordDialog = dynamic(
  () => import("./PdfPasswordDialog").then((m) => m.PdfPasswordDialog),
  { ssr: false },
);

const ITEMS_PER_PAGE = 12;
const subscribeNoop = () => () => { };

export default function DocumentCompressorWorkspace() {
  const documents = useDocuments();
  const options = useDocumentOptions();
  const outputConfig = useDocumentOutputConfig();
  const isCompressing = useIsDocumentCompressing();
  const isDownloading = useIsDocumentDownloading();
  const uploadStats = useDocumentUploadStats();
  const batchProgress = useDocumentBatchProgress();
  const counts = useDocumentQueueCounts();

  const {
    addFiles,
    removeDocument,
    restoreDocumentAt,
    clearAll,
    resetForRecompress,
    setMode,
    updateOptions,
    updateOutputConfig,
    compressAll,
    unlockAndCompressDocument,
    cancelCompression,
    downloadSingle,
    downloadAllIndividual,
    downloadAllAsZip,
  } = useDocumentCompressorStore();

  const [pendingConfirm, setPendingConfirm] =
    useState<DocumentConfirmAction | null>(null);
  const [passwordTargetId, setPasswordTargetId] = useState<string | null>(null);
  const [downloadMode, setDownloadMode] = useState<DocumentDownloadMode>("zip");
  const [activeFilter, setActiveFilter] = useState<DocumentQueueFilter>("all");
  const [currentPage, setCurrentPage] = useState(1);

  const workerCount = useSyncExternalStore(
    subscribeNoop,
    () => documentCompressionPool.getConcurrency(),
    () => 2,
  );

  // Abort active background jobs cleanly if the user navigates away.
  useEffect(() => {
    return () => {
      if (useDocumentCompressorStore.getState().isCompressing) {
        useDocumentCompressorStore.getState().cancelCompression();
      }
    };
  }, []);

  const passwordTarget = useMemo(
    () => documents.find((d) => d.id === passwordTargetId) ?? null,
    [documents, passwordTargetId],
  );

  const filteredDocuments = useMemo(() => {
    if (activeFilter === "all") return documents;
    return documents.filter((d) => d.status === activeFilter);
  }, [documents, activeFilter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredDocuments.length / ITEMS_PER_PAGE),
  );
  const safePage = Math.min(currentPage, totalPages);

  const pagedDocuments = useMemo(
    () =>
      filteredDocuments.slice(
        (safePage - 1) * ITEMS_PER_PAGE,
        safePage * ITEMS_PER_PAGE,
      ),
    [filteredDocuments, safePage],
  );

  const pageNumbers = useMemo(
    () => buildPaginationPages(safePage, totalPages),
    [safePage, totalPages],
  );

  const dashboardStats = useMemo(() => {
    const totalOriginal = documents.reduce((sum, d) => sum + d.size, 0);
    const completedDocs = documents.filter(
      (d) =>
        d.status === "completed" && typeof d.compressedSize === "number",
    );
    const originalForCompleted = completedDocs.reduce(
      (sum, d) => sum + d.size,
      0,
    );
    const totalCompressed = completedDocs.reduce(
      (sum, d) => sum + (d.compressedSize ?? d.size),
      0,
    );
    const savedStats =
      completedDocs.length > 0
        ? calculateCompressionStats(originalForCompleted, totalCompressed)
        : null;

    return {
      totalDocs: documents.length,
      totalOriginal,
      completedCount: completedDocs.length,
      totalCompressed: completedDocs.length > 0 ? totalCompressed : null,
      savedBytes: savedStats ? savedStats.savedBytes : null,
      savedPercent: savedStats ? savedStats.savedPercent : null,
    };
  }, [documents]);

  const batchPercent = useMemo(() => {
    if (!batchProgress || batchProgress.total === 0) return null;
    const activeDocs = documents.filter((d) => d.status === "processing");
    const hasAnyDeterminate =
      batchProgress.done > 0 ||
      activeDocs.some((d) => typeof d.progressPercent === "number");
    if (!hasAnyDeterminate) return null;

    const activeFraction = activeDocs.reduce((sum, d) => {
      const pct = typeof d.progressPercent === "number" ? d.progressPercent : 0;
      return sum + Math.max(0, Math.min(0.96, pct / 100));
    }, 0);

    return Math.min(
      100,
      Math.round(
        ((batchProgress.done + activeFraction) / batchProgress.total) * 100,
      ),
    );
  }, [batchProgress, documents]);

  const handleFilesSelected = useCallback(
    async (files: File[]) => {
      const result = await addFiles(files);
      const parts: string[] = [];
      if (result.addedCount) parts.push(`+${result.addedCount} added`);
      if (result.duplicateCount) {
        parts.push(`${result.duplicateCount} duplicates skipped`);
      }
      if (result.invalidCount) parts.push(`${result.invalidCount} rejected`);
      if (result.truncatedCount) {
        parts.push(`${result.truncatedCount} skipped (queue limit)`);
      }

      toast({
        variant:
          result.addedCount > 0
            ? result.invalidCount > 0 || (result.truncatedCount ?? 0) > 0
              ? "warning"
              : "success"
            : result.invalidCount > 0
              ? "error"
              : "info",
        title: "Documents",
        message: parts.length ? parts.join(" · ") : "No new documents added.",
      });
    },
    [addFiles],
  );

  const handleCompressAll = async () => {
    if (counts.pending === 0) return;
    await compressAll();
    const { documents: updated, isCompressing: stillRunning } =
      useDocumentCompressorStore.getState();
    if (stillRunning) return;

    const ok = updated.filter((d) => d.status === "completed").length;
    const locked = updated.filter(
      (d) => d.status === "password-required",
    ).length;
    const err = updated.filter((d) => d.status === "error").length;

    if (ok === 0 && locked === 0 && err === 0) return;

    const summaryParts = [
      ok > 0 ? `${ok} ready` : null,
      locked > 0 ? `${locked} need password` : null,
      err > 0 ? `${err} failed` : null,
    ].filter(Boolean);

    toast({
      variant: err > 0 || locked > 0 ? "warning" : "success",
      title: "Compression finished",
      message: summaryParts.join(" · "),
    });
  };

  const handleCancel = () => {
    cancelCompression();
    toast({
      variant: "info",
      title: "Cancelled",
      message: "Stopped pending and active compression tasks.",
    });
  };

  const handleDownloadSingle = (id: string) => {
    const ok = downloadSingle(id);
    if (!ok) {
      toast({
        variant: "error",
        title: "Download",
        message: "Could not download this document.",
      });
    }
  };

  const handleDownloadAll = async () => {
    const useIndividual =
      counts.completed >= 2 &&
      counts.completed <= 10 &&
      downloadMode === "individual";

    const ok = useIndividual
      ? await downloadAllIndividual()
      : await downloadAllAsZip();

    toast({
      variant: ok ? "success" : "error",
      title: "Download",
      message: ok
        ? counts.completed === 1
          ? "Document downloaded."
          : useIndividual
            ? `Started ${counts.completed} individual file downloads.`
            : "ZIP archive downloaded."
        : "No completed documents available to download.",
    });
  };

  const handleRemoveDocument = (doc: DocumentItem, index: number) => {
    if (doc.status === "processing" || isDownloading) return;
    const snapshot: DocumentItem = { ...doc };
    const epoch = removeDocument(doc.id);
    toast({
      variant: "info",
      title: "Removed",
      message: `"${doc.originalName}" removed from queue.`,
      action: {
        label: "Undo",
        onClick: () => restoreDocumentAt(snapshot, index, epoch),
      },
    });
  };

  const handleConfirmAction = (action: DocumentConfirmAction) => {
    setPendingConfirm(null);
    if (action === "clear") {
      clearAll();
      setActiveFilter("all");
      setCurrentPage(1);
      toast({
        variant: "info",
        title: "Queue cleared",
        message: "All documents removed from the workspace.",
      });
      return;
    }

    resetForRecompress();
    toast({
      variant: "success",
      title: "Reset",
      message: "Original documents restored to pending for re-compression.",
    });
  };

  const handlePasswordSubmit = async (password: string) => {
    if (!passwordTarget) return;
    const targetId = passwordTarget.id;
    const fileName = passwordTarget.originalName;
    const success = await unlockAndCompressDocument(targetId, password);
    if (success) {
      setPasswordTargetId(null);
      const updated = useDocumentCompressorStore
        .getState()
        .documents.find((d) => d.id === targetId);
      if (updated?.keptOriginal && updated.report?.hasDigitalSignature) {
        toast({
          variant: "info",
          title: "Signature preserved",
          message: `"${fileName}" is digitally signed — kept the original file untouched so its signature stays valid.`,
        });
      } else {
        toast({
          variant: "success",
          title: "PDF unlocked",
          message: `"${fileName}" unlocked and processed locally.`,
        });
      }
    }
  };

  const queueIsFull = documents.length >= MAX_TOTAL_DOCUMENTS;
  const slotsRemaining = Math.max(0, MAX_TOTAL_DOCUMENTS - documents.length);

  return (
    <>
      {pendingConfirm !== null && (
        <DocumentConfirmDialog
          action={pendingConfirm}
          open={pendingConfirm !== null}
          onOpenChange={(open) => {
            if (!open) setPendingConfirm(null);
          }}
          documentCount={documents.length}
          onConfirm={handleConfirmAction}
        />
      )}

      {passwordTarget !== null && (
        <PdfPasswordDialog
          key={passwordTarget.id}
          open={Boolean(passwordTarget)}
          fileName={passwordTarget.originalName}
          errorMessage={
            passwordTarget.errorCode === "INVALID_PASSWORD" ||
              passwordTarget.status === "error"
              ? passwordTarget.error
              : undefined
          }
          isSubmitting={passwordTarget.status === "processing"}
          onOpenChange={(open) => {
            if (!open && passwordTarget.status === "processing") return;
            if (!open) setPasswordTargetId(null);
          }}
          onSubmit={(pw) => void handlePasswordSubmit(pw)}
        />
      )}

      {/* ── Stats Dashboard ────────────────────────────────────────────── */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={FileStack}
          label="Documents"
          value={String(dashboardStats.totalDocs)}
          hint={`In queue · cap ${MAX_TOTAL_DOCUMENTS}`}
        />
        <StatCard
          icon={HardDrive}
          label="Original size"
          value={formatBytes(dashboardStats.totalOriginal)}
          hint="Sum of queued files"
        />
        <StatCard
          icon={TrendingDown}
          label="Compressed total"
          value={
            dashboardStats.totalCompressed !== null
              ? formatBytes(dashboardStats.totalCompressed)
              : "—"
          }
          hint={
            dashboardStats.completedCount > 0
              ? `Across ${dashboardStats.completedCount} completed`
              : "Run compression to measure"
          }
        />
        <StatCard
          icon={Archive}
          label="Space saved"
          value={
            dashboardStats.savedBytes !== null
              ? formatBytes(dashboardStats.savedBytes)
              : "—"
          }
          hint={
            dashboardStats.savedPercent !== null
              ? `${dashboardStats.savedPercent.toFixed(1)}% overall reduction`
              : "—"
          }
          accent="success"
        />
      </div>

      {/* ── Batch Progress Banner ──────────────────────────────────────── */}
      {batchProgress !== null && (
        <Card
          role="status"
          aria-live="polite"
          className="mb-6 border-[#1856FF]/25 bg-[color-mix(in_srgb,var(--surface)_90%,#1856FF)] dark:border-[#1856FF]/30"
        >
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-semibold text-[#141414] dark:text-white">
                <Loader2
                  className="size-4 animate-spin text-[#1856FF]"
                  aria-hidden="true"
                />
                <span>Compressing documents locally…</span>
                <span className="font-mono text-[11px] font-normal text-[#3A344E]/80 dark:text-white/60">
                  worker pool ×{workerCount}
                </span>
              </span>
              <span className="font-mono text-xs text-[#3A344E] dark:text-white/75">
                {batchProgress.done} / {batchProgress.total} complete
              </span>
            </div>
            <DocumentProgressBar
              value={batchPercent}
              label="Overall batch document compression progress"
            />
          </CardContent>
        </Card>
      )}

      {/* ── Download ZIP Progress Banner ───────────────────────────────── */}
      {isDownloading && (
        <Card role="status" aria-live="polite" className="mb-6 border-[#E89558]/30">
          <CardContent className="space-y-3 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#141414] dark:text-white">
              <Loader2
                className="size-4 animate-spin text-[#E89558]"
                aria-hidden="true"
              />
              <span>
                {counts.completed >= 2 &&
                  counts.completed <= 10 &&
                  downloadMode === "individual"
                  ? "Starting individual downloads…"
                  : "Packaging compressed documents into ZIP…"}
              </span>
            </div>
            <DocumentProgressBar
              value={null}
              tone="warning"
              label="Preparing document download"
            />
          </CardContent>
        </Card>
      )}

      {/* ── Compression Settings ───────────────────────────────────────── */}
      <DocumentCompressionSettings
        options={options}
        outputConfig={outputConfig}
        disabled={isCompressing || isDownloading}
        onModeChange={setMode}
        onOptionsChange={updateOptions}
        onOutputConfigChange={updateOutputConfig}
      />

      {/* ── Upload Drop Zone ───────────────────────────────────────────── */}
      <DocumentDropZone
        queueIsFull={queueIsFull}
        slotsRemaining={slotsRemaining}
        disabled={isCompressing || isDownloading}
        uploadStats={uploadStats}
        onFilesSelected={(files) => void handleFilesSelected(files)}
        onLockedDrop={() => {
          toast({
            variant: "warning",
            title: queueIsFull ? "Queue full" : "Busy",
            message: queueIsFull
              ? `Maximum ${MAX_TOTAL_DOCUMENTS} documents reached — remove files, Reset, or Clear all first.`
              : "Wait for active compression or download to finish before adding more files.",
          });
        }}
      />

      {/* ── Action Toolbar ─────────────────────────────────────────────── */}
      <DocumentActionToolbar
        totalCount={counts.total}
        pendingCount={counts.pending}
        completedCount={counts.completed}
        isCompressing={isCompressing}
        isDownloading={isDownloading}
        downloadMode={downloadMode}
        onCompressAll={() => void handleCompressAll()}
        onCancelCompression={handleCancel}
        onDownloadModeChange={setDownloadMode}
        onDownloadAll={() => void handleDownloadAll()}
        onRequestReset={() => setPendingConfirm("reset")}
        onRequestClear={() => setPendingConfirm("clear")}
      />

      {/* ── Queue List & Results ───────────────────────────────────────── */}
      <DocumentQueueList
        totalDocumentsCount={documents.length}
        filteredCount={filteredDocuments.length}
        pagedDocuments={pagedDocuments}
        allDocuments={documents}
        activeFilter={activeFilter}
        counts={counts}
        safePage={safePage}
        totalPages={totalPages}
        itemsPerPage={ITEMS_PER_PAGE}
        pageNumbers={pageNumbers}
        isCompressing={isCompressing}
        isDownloading={isDownloading}
        onFilterChange={(next) => {
          setActiveFilter(next);
          setCurrentPage(1);
        }}
        onPageChange={setCurrentPage}
        onDownloadSingle={handleDownloadSingle}
        onUnlockPdf={setPasswordTargetId}
        onRemoveDocument={handleRemoveDocument}
      />
    </>
  );
}
