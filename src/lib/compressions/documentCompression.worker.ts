import type {
  DocumentCompressionOptions,
  DocumentEngineResult,
  DocumentFormatId,
  DocumentProgressUpdate,
} from "@/types/documentCompressor.types";
import { compressDocumentBytes } from "./engineRegistry";
import {
  extractDocumentErrorCode,
  type DocumentErrorCode,
} from "./errors";

export type DocumentWorkerRequest =
  | {
      type: "compress";
      id: string;
      file: File;
      format: DocumentFormatId;
      options: DocumentCompressionOptions;
      password?: string;
    }
  | {
      type: "cancel";
      id: string;
    };

export type DocumentWorkerResponse =
  | {
      type: "progress";
      id: string;
      progress: DocumentProgressUpdate;
    }
  | {
      type: "result";
      id: string;
      result: DocumentEngineResult;
    }
  | {
      type: "error";
      id: string;
      error: string;
      code?: DocumentErrorCode;
      aborted?: boolean;
    };

interface DedicatedWorkerScopeLike {
  onmessage: ((event: MessageEvent<DocumentWorkerRequest>) => void) | null;
  postMessage: (
    message: DocumentWorkerResponse,
    transfer?: Transferable[],
  ) => void;
}

const workerScope = self as unknown as DedicatedWorkerScopeLike;
const activeControllers = new Map<string, AbortController>();

function normalizeWorkerError(err: unknown): {
  message: string;
  code?: DocumentErrorCode;
  aborted: boolean;
} {
  if (
    (err instanceof DOMException || err instanceof Error) &&
    err.name === "AbortError"
  ) {
    return { message: "Compression cancelled", aborted: true };
  }
  const code = extractDocumentErrorCode(err);
  if (err instanceof RangeError) {
    return {
      message:
        "This document exceeded available browser memory during processing.",
      code: "MEMORY_LIMIT",
      aborted: false,
    };
  }
  if (err instanceof Error && err.message.trim()) {
    if (/out of memory|allocation/i.test(err.message)) {
      return {
        message:
          "Browser memory limit reached while processing this document.",
        code: "MEMORY_LIMIT",
        aborted: false,
      };
    }
    return { message: err.message, code, aborted: false };
  }
  return {
    message: "Document compression failed.",
    code,
    aborted: false,
  };
}

workerScope.onmessage = async (event: MessageEvent<DocumentWorkerRequest>) => {
  const msg = event.data;

  if (msg.type === "cancel") {
    activeControllers.get(msg.id)?.abort();
    return;
  }

  const controller = new AbortController();
  activeControllers.set(msg.id, controller);

  try {
    const result = await compressDocumentBytes({
      file: msg.file,
      format: msg.format,
      options: msg.options,
      password: msg.password,
      signal: controller.signal,
      onProgress: (progress) => {
        if (!controller.signal.aborted) {
          workerScope.postMessage({
            type: "progress",
            id: msg.id,
            progress,
          });
        }
      },
    });

    workerScope.postMessage(
      {
        type: "result",
        id: msg.id,
        result,
      },
      [result.buffer],
    );
  } catch (err) {
    const normalized = normalizeWorkerError(err);
    workerScope.postMessage({
      type: "error",
      id: msg.id,
      error: normalized.message,
      code: normalized.code,
      aborted: normalized.aborted,
    });
  } finally {
    activeControllers.delete(msg.id);
  }
};
