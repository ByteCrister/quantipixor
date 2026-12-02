import { create } from "zustand";
import {
  DEFAULT_DOCUMENT_OPTIONS,
  DEFAULT_DOCUMENT_OUTPUT_CONFIG,
  DOCUMENT_MODE_PRESETS,
  MAX_DOCUMENTS_PER_UPLOAD,
  MAX_TOTAL_DOCUMENTS,
} from "@/const/documentCompressor.const";
import { documentCompressionPool } from "@/lib/compressions/documentWorkerPool";
import { extractDocumentErrorCode } from "@/lib/compressions/errors";
import type {
  DocumentBatchProgress,
  DocumentCompressionMode,
  DocumentCompressionOptions,
  DocumentItem,
  DocumentOutputConfig,
  DocumentUploadStats,
} from "@/types/documentCompressor.types";
import {
  buildCompressedFilename,
  sanitizeDisplayFilename,
  validateDocumentFile,
} from "@/utils/document/validation";
import { computeFileHash } from "@/utils/image/shared/fileHash";
import { downloadBlob } from "@/utils/image/shared/imageDownload";

interface DocumentCompressorState {
  documents: DocumentItem[];
  options: DocumentCompressionOptions;
  outputConfig: DocumentOutputConfig;
  isCompressing: boolean;
  isDownloading: boolean;
  uploadStats: DocumentUploadStats | null;
  batchProgress: DocumentBatchProgress | null;
}

interface DocumentCompressorActions {
  addFiles: (files: File[]) => Promise<DocumentUploadStats>;
  removeDocument: (id: string) => number;
  restoreDocumentAt: (item: DocumentItem, index: number, epoch?: number) => void;
  clearAll: () => void;
  resetForRecompress: () => void;
  setMode: (mode: DocumentCompressionMode) => void;
  updateOptions: (partial: Partial<DocumentCompressionOptions>) => void;
  updateOutputConfig: (partial: Partial<DocumentOutputConfig>) => void;
  compressAll: () => Promise<void>;
  unlockAndCompressDocument: (id: string, password: string) => Promise<boolean>;
  cancelCompression: () => void;
  downloadSingle: (id: string) => boolean;
  downloadAllIndividual: () => Promise<boolean>;
  downloadAllAsZip: () => Promise<boolean>;
}

export type DocumentCompressorStore = DocumentCompressorState &
  DocumentCompressorActions;

let docSeq = 0;
function createDocumentId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `doc-${Date.now().toString(36)}-${(++docSeq).toString(36)}`;
}

let activeController: AbortController | null = null;
let queueEpoch = 0;

export const useDocumentCompressorStore = create<DocumentCompressorStore>(
  (set, get) => ({
    documents: [],
    options: DEFAULT_DOCUMENT_OPTIONS,
    outputConfig: DEFAULT_DOCUMENT_OUTPUT_CONFIG,
    isCompressing: false,
    isDownloading: false,
    uploadStats: null,
    batchProgress: null,

    addFiles: async (files: File[]) => {
      const { documents } = get();
      const existingHashes = new Set(documents.map((d) => d.hash));
      const room = MAX_TOTAL_DOCUMENTS - documents.length;

      let truncatedCount = 0;
      let candidates = files;
      if (room <= 0) {
        truncatedCount = files.length;
        candidates = [];
      } else {
        const cap = Math.min(MAX_DOCUMENTS_PER_UPLOAD, room);
        if (files.length > cap) {
          truncatedCount = files.length - cap;
          candidates = files.slice(0, cap);
        }
      }

      let addedCount = 0;
      let duplicateCount = 0;
      let invalidCount = 0;
      const rejectedReasons: string[] = [];
      const newItems: DocumentItem[] = [];

      for (const file of candidates) {
        const validation = await validateDocumentFile(file);
        if (!validation.valid || !validation.format || !validation.mimeType) {
          invalidCount++;
          if (validation.error && rejectedReasons.length < 4) {
            rejectedReasons.push(validation.error);
          }
          continue;
        }

        const hash = await computeFileHash(file);
        if (existingHashes.has(hash)) {
          duplicateCount++;
          continue;
        }
        existingHashes.add(hash);

        newItems.push({
          id: createDocumentId(),
          file,
          originalName: sanitizeDisplayFilename(file.name),
          format: validation.format,
          mimeType: validation.mimeType,
          size: file.size,
          hash,
          status: "pending",
          progressPercent: null,
        });
        addedCount++;
      }

      const stats: DocumentUploadStats = {
        addedCount,
        duplicateCount,
        invalidCount,
        rejectedReasons,
        lastUploadTimestamp: Date.now(),
        ...(truncatedCount > 0 ? { truncatedCount } : {}),
      };

      set((state) => ({
        documents: [...state.documents, ...newItems],
        uploadStats: stats,
      }));

      return stats;
    },

    removeDocument: (id: string) => {
      set((state) => ({
        documents: state.documents.filter((d) => d.id !== id),
      }));
      return queueEpoch;
    },

    restoreDocumentAt: (item: DocumentItem, index: number, epoch?: number) => {
      if (epoch !== undefined && epoch !== queueEpoch) return;
      set((state) => {
        if (state.documents.length >= MAX_TOTAL_DOCUMENTS) return state;
        if (
          state.documents.some(
            (d) => d.id === item.id || d.hash === item.hash,
          )
        ) {
          return state;
        }
        const next = [...state.documents];
        const clamped = Math.min(Math.max(0, index), next.length);
        next.splice(clamped, 0, item);
        return { documents: next };
      });
    },

    clearAll: () => {
      queueEpoch++;
      activeController?.abort();
      activeController = null;
      set({
        documents: [],
        isCompressing: false,
        batchProgress: null,
        uploadStats: null,
      });
    },

    resetForRecompress: () => {
      queueEpoch++;
      activeController?.abort();
      activeController = null;
      set((state) => ({
        documents: state.documents.map((doc) => ({
          ...doc,
          status: "pending",
          progressPercent: null,
          progressStage: undefined,
          compressedBlob: undefined,
          compressedSize: undefined,
          keptOriginal: undefined,
          modeUsed: undefined,
          report: undefined,
          error: undefined,
          errorCode: undefined,
          passwordAttempted: undefined,
        })),
        isCompressing: false,
        isDownloading: false,
        batchProgress: null,
      }));
    },

    setMode: (mode: DocumentCompressionMode) => {
      const preset = DOCUMENT_MODE_PRESETS[mode];
      set((state) => ({
        options: {
          ...state.options,
          mode,
          imageQuality: preset.defaults.imageQuality,
          maxImageDimension: preset.defaults.maxImageDimension,
          stripMetadata: preset.defaults.stripMetadata,
        },
      }));
    },

    updateOptions: (partial: Partial<DocumentCompressionOptions>) => {
      set((state) => ({
        options: { ...state.options, ...partial },
      }));
    },

    updateOutputConfig: (partial: Partial<DocumentOutputConfig>) => {
      set((state) => ({
        outputConfig: { ...state.outputConfig, ...partial },
      }));
    },

    cancelCompression: () => {
      if (activeController) {
        activeController.abort();
        activeController = null;
      }
      set((state) => ({
        isCompressing: false,
        batchProgress: null,
        documents: state.documents.map((d) =>
          d.status === "processing"
            ? {
                ...d,
                status: "pending",
                progressPercent: null,
                progressStage: undefined,
              }
            : d,
        ),
      }));
    },

    compressAll: async () => {
      const { documents, options, isCompressing } = get();
      if (isCompressing) return;

      const pendingDocs = documents.filter((d) => d.status === "pending");
      if (pendingDocs.length === 0) return;

      const controller = new AbortController();
      activeController = controller;

      const total = pendingDocs.length;
      let done = 0;
      const activeNames = new Set<string>();

      set({
        isCompressing: true,
        batchProgress: { done: 0, total, activeNames: [] },
      });

      const snapshotOptions: DocumentCompressionOptions = { ...options };
      const concurrency = documentCompressionPool.getConcurrency();
      const queue = [...pendingDocs];

      const worker = async () => {
        while (queue.length > 0 && !controller.signal.aborted) {
          const doc = queue.shift();
          if (!doc) break;

          activeNames.add(doc.originalName);
          set((state) => ({
            documents: state.documents.map((d) =>
              d.id === doc.id
                ? {
                    ...d,
                    status: "processing",
                    progressPercent: null,
                    progressStage: "Starting…",
                    error: undefined,
                    errorCode: undefined,
                  }
                : d,
            ),
            batchProgress: controller.signal.aborted
              ? null
              : { done, total, activeNames: Array.from(activeNames) },
          }));

          try {
            const result = await documentCompressionPool.enqueue({
              file: doc.file,
              format: doc.format,
              options: snapshotOptions,
              signal: controller.signal,
              onProgress: (progress) => {
                set((state) => ({
                  documents: state.documents.map((d) =>
                    d.id === doc.id && d.status === "processing"
                      ? {
                          ...d,
                          progressPercent: progress.percent,
                          progressStage: progress.stage,
                        }
                      : d,
                  ),
                }));
              },
            });

            const compressedBlob = result.keptOriginal
              ? undefined
              : new Blob([result.buffer], { type: result.mimeType });

            done += 1;
            activeNames.delete(doc.originalName);

            set((state) => ({
              documents: state.documents.map((d) =>
                d.id === doc.id
                  ? {
                      ...d,
                      status: "completed",
                      progressPercent: 100,
                      progressStage: "Completed",
                      compressedBlob,
                      compressedSize: result.compressedBytes,
                      keptOriginal: result.keptOriginal,
                      modeUsed: snapshotOptions.mode,
                      report: result.report,
                      error: undefined,
                      errorCode: undefined,
                    }
                  : d,
              ),
              batchProgress: controller.signal.aborted
                ? null
                : { done, total, activeNames: Array.from(activeNames) },
            }));
          } catch (err) {
            activeNames.delete(doc.originalName);

            if (
              (err instanceof DOMException || err instanceof Error) &&
              err.name === "AbortError"
            ) {
              set((state) => ({
                documents: state.documents.map((d) =>
                  d.id === doc.id && d.status === "processing"
                    ? {
                        ...d,
                        status: "pending",
                        progressPercent: null,
                        progressStage: undefined,
                      }
                    : d,
                ),
              }));
              break;
            }

            done += 1;
            const code = extractDocumentErrorCode(err);
            const message =
              err instanceof Error ? err.message : "Compression failed.";
            const isPassword = code === "PASSWORD_REQUIRED";

            set((state) => ({
              documents: state.documents.map((d) =>
                d.id === doc.id
                  ? {
                      ...d,
                      status: isPassword ? "password-required" : "error",
                      progressPercent: null,
                      progressStage: undefined,
                      error: message,
                      errorCode: code,
                    }
                  : d,
              ),
              batchProgress: controller.signal.aborted
                ? null
                : { done, total, activeNames: Array.from(activeNames) },
            }));
          }
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, total) }, worker),
      );

      if (activeController === controller) {
        activeController = null;
      }
      set({ isCompressing: false, batchProgress: null });
    },

    unlockAndCompressDocument: async (id: string, password: string) => {
      if (get().isCompressing) return false;
      const target = get().documents.find((d) => d.id === id);
      if (!target) return false;

      const controller = new AbortController();
      activeController = controller;
      const snapshotOptions = { ...get().options };

      set((state) => ({
        isCompressing: true,
        documents: state.documents.map((d) =>
          d.id === id
            ? {
                ...d,
                status: "processing",
                progressPercent: null,
                progressStage: "Unlocking & compressing…",
                error: undefined,
                errorCode: undefined,
                passwordAttempted: true,
              }
            : d,
        ),
      }));

      try {
        const result = await documentCompressionPool.enqueue({
          file: target.file,
          format: target.format,
          options: snapshotOptions,
          password,
          signal: controller.signal,
          onProgress: (progress) => {
            set((state) => ({
              documents: state.documents.map((d) =>
                d.id === id && d.status === "processing"
                  ? {
                      ...d,
                      progressPercent: progress.percent,
                      progressStage: progress.stage,
                    }
                  : d,
              ),
            }));
          },
        });

        const compressedBlob = result.keptOriginal
          ? undefined
          : new Blob([result.buffer], { type: result.mimeType });

        set((state) => ({
          documents: state.documents.map((d) =>
            d.id === id
              ? {
                  ...d,
                  status: "completed",
                  progressPercent: 100,
                  progressStage: "Completed",
                  compressedBlob,
                  compressedSize: result.compressedBytes,
                  keptOriginal: result.keptOriginal,
                  modeUsed: snapshotOptions.mode,
                  report: result.report,
                  error: undefined,
                  errorCode: undefined,
                }
              : d,
          ),
        }));
        return true;
      } catch (err) {
        if (
          (err instanceof DOMException || err instanceof Error) &&
          err.name === "AbortError"
        ) {
          set((state) => ({
            documents: state.documents.map((d) =>
              d.id === id && d.status === "processing"
                ? {
                    ...d,
                    status: "password-required",
                    progressPercent: null,
                    progressStage: undefined,
                  }
                : d,
            ),
          }));
          return false;
        }

        const code = extractDocumentErrorCode(err);
        const message =
          err instanceof Error ? err.message : "Could not unlock PDF.";
        const keepPrompt =
          code === "PASSWORD_REQUIRED" || code === "INVALID_PASSWORD";

        set((state) => ({
          documents: state.documents.map((d) =>
            d.id === id
              ? {
                  ...d,
                  status: keepPrompt ? "password-required" : "error",
                  progressPercent: null,
                  progressStage: undefined,
                  error: message,
                  errorCode: code,
                }
              : d,
          ),
        }));
        return false;
      } finally {
        if (activeController === controller) {
          activeController = null;
        }
        set({ isCompressing: false });
      }
    },

    downloadSingle: (id: string) => {
      const { documents, outputConfig } = get();
      const doc = documents.find((d) => d.id === id && d.status === "completed");
      if (!doc) return false;
      const blob = doc.keptOriginal ? doc.file : doc.compressedBlob;
      if (!blob) return false;
      const filename = buildCompressedFilename(
        doc.originalName,
        doc.format,
        doc.keptOriginal ? "" : outputConfig.filenameSuffix,
      );
      downloadBlob(blob, filename);
      return true;
    },

    downloadAllIndividual: async () => {
      const { isDownloading, documents, outputConfig } = get();
      if (isDownloading) return false;

      const completed = documents.filter(
        (d) => d.status === "completed" && (d.keptOriginal || d.compressedBlob),
      );
      if (completed.length === 0) return false;

      set({ isDownloading: true });
      try {
        for (let i = 0; i < completed.length; i++) {
          const doc = completed[i]!;
          const blob = doc.keptOriginal ? doc.file : doc.compressedBlob!;
          const filename = buildCompressedFilename(
            doc.originalName,
            doc.format,
            doc.keptOriginal ? "" : outputConfig.filenameSuffix,
          );
          downloadBlob(blob, filename);
          if (i < completed.length - 1) {
            await new Promise<void>((resolve) => setTimeout(resolve, 220));
          }
        }
        return true;
      } catch {
        return false;
      } finally {
        set({ isDownloading: false });
      }
    },

    downloadAllAsZip: async () => {
      const { isDownloading, documents, outputConfig } = get();
      if (isDownloading) return false;

      const completed = documents.filter(
        (d) => d.status === "completed" && (d.keptOriginal || d.compressedBlob),
      );
      if (completed.length === 0) return false;

      if (completed.length === 1) {
        return get().downloadSingle(completed[0]!.id);
      }

      set({ isDownloading: true });
      try {
        const { generateDocumentsZip } = await import(
          "@/utils/document/zipGenerator"
        );
        const zipBlob = await generateDocumentsZip(completed, outputConfig);
        downloadBlob(zipBlob, `compressed-documents-${Date.now()}.zip`);
        return true;
      } catch {
        return false;
      } finally {
        set({ isDownloading: false });
      }
    },
  }),
);
