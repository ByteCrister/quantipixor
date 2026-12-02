import { useShallow } from "zustand/react/shallow";
import { useDocumentCompressorStore } from "@/store/documentCompressorStore";

export const useDocuments = () =>
  useDocumentCompressorStore((s) => s.documents);
export const useDocumentOptions = () =>
  useDocumentCompressorStore((s) => s.options);
export const useDocumentOutputConfig = () =>
  useDocumentCompressorStore((s) => s.outputConfig);
export const useIsDocumentCompressing = () =>
  useDocumentCompressorStore((s) => s.isCompressing);
export const useIsDocumentDownloading = () =>
  useDocumentCompressorStore((s) => s.isDownloading);
export const useDocumentUploadStats = () =>
  useDocumentCompressorStore((s) => s.uploadStats);
export const useDocumentBatchProgress = () =>
  useDocumentCompressorStore((s) => s.batchProgress);

export const useDocumentQueueCounts = () =>
  useDocumentCompressorStore(
    useShallow((s) => {
      let pending = 0;
      let processing = 0;
      let completed = 0;
      let passwordRequired = 0;
      let error = 0;

      for (const doc of s.documents) {
        if (doc.status === "pending") pending++;
        else if (doc.status === "processing") processing++;
        else if (doc.status === "completed") completed++;
        else if (doc.status === "password-required") passwordRequired++;
        else if (doc.status === "error") error++;
      }

      return {
        total: s.documents.length,
        pending,
        processing,
        completed,
        passwordRequired,
        error,
      };
    }),
  );
