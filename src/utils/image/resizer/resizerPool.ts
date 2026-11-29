import { pLimit, yieldToMain } from "@/utils/image/shared/concurrency";
import {
  resizeImageBlob,
  type ResizeConfig,
  type ResizeOutcome,
} from "./resizerPipeline";
import type { ResizerWorkerResponse } from "./resizer.worker";

let jobCounter = 0;

function createResizerWorker(): Worker {
  return new Worker(new URL("./resizer.worker.ts", import.meta.url), {
    type: "module",
  });
}

async function runSingleOnWorker(
  worker: Worker,
  file: Blob,
  fileName: string,
  config: ResizeConfig,
  signal?: AbortSignal,
): Promise<ResizeOutcome> {
  if (signal?.aborted) {
    throw new DOMException("Resize cancelled", "AbortError");
  }

  const jobId = ++jobCounter;

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
    };

    const onAbort = () => {
      cleanup();
      reject(new DOMException("Resize cancelled", "AbortError"));
    };

    const onError = (err: ErrorEvent) => {
      cleanup();
      reject(new Error(err.message || "Resizer worker execution failed."));
    };

    const onMessage = (event: MessageEvent<ResizerWorkerResponse>) => {
      const msg = event.data;
      if (msg.id !== jobId) return;
      cleanup();

      if (msg.type === "error") {
        const error = new Error(msg.error) as Error & {
          shouldFallbackToMain?: boolean;
        };
        error.shouldFallbackToMain = msg.shouldFallbackToMain;
        reject(error);
        return;
      }

      resolve({
        blob: new Blob([msg.buffer], { type: msg.mimeType }),
        filename: msg.filename,
        mimeType: msg.mimeType,
        outputWidth: msg.outputWidth,
        outputHeight: msg.outputHeight,
        sourceWidth: msg.sourceWidth,
        sourceHeight: msg.sourceHeight,
        hasAlpha: msg.hasAlpha,
      });
    };

    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    signal?.addEventListener("abort", onAbort, { once: true });

    worker.postMessage({
      id: jobId,
      fileBlob: file,
      fileName,
      config,
    });
  });
}

/**
 * Resizes a single image using an ephemeral worker (falling back cleanly to
 * the main thread when DOM decoding like SVG is required).
 */
export async function resizeSingleImage(
  file: Blob,
  fileName: string,
  config: ResizeConfig,
  signal?: AbortSignal,
): Promise<ResizeOutcome> {
  if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
    const worker = createResizerWorker();
    try {
      return await runSingleOnWorker(worker, file, fileName, config, signal);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") throw err;
      const typed = err as Error & { shouldFallbackToMain?: boolean };
      if (!typed.shouldFallbackToMain) {
        // Fallback once on DOM main thread if worker decode failed
      }
      await yieldToMain();
      return resizeImageBlob(file, fileName, config, signal);
    } finally {
      worker.terminate();
    }
  }

  return resizeImageBlob(file, fileName, config, signal);
}

export interface BatchResizeInput {
  id: string;
  file: File;
}

export interface BatchResizeCallbacks {
  onItemStart?: (id: string) => void;
  onItemComplete: (id: string, outcome: ResizeOutcome) => void;
  onItemError: (id: string, error: Error) => void;
  signal?: AbortSignal;
}

/**
 * Executes a batch of resize jobs across a bounded Web Worker pool, keeping the
 * main UI thread responsive while capping peak WASM/canvas memory pressure.
 */
export async function resizeBatchWithPool(
  items: readonly BatchResizeInput[],
  config: ResizeConfig,
  callbacks: BatchResizeCallbacks,
): Promise<void> {
  if (items.length === 0) return;

  const canUseWorkers =
    typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined";
  const hardwareCores =
    typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4;
  const poolSize = canUseWorkers
    ? Math.min(4, Math.max(2, hardwareCores - 1), items.length)
    : 2;

  const workerPool: Worker[] = canUseWorkers
    ? Array.from({ length: poolSize }, () => createResizerWorker())
    : [];

  const idleWorkers = [...workerPool];

  const acquireWorker = async (): Promise<Worker | null> => {
    if (!canUseWorkers) return null;
    while (idleWorkers.length === 0) {
      if (callbacks.signal?.aborted) return null;
      await new Promise((r) => setTimeout(r, 12));
    }
    return idleWorkers.pop() ?? null;
  };

  const onAbort = () => {
    workerPool.forEach((w) => w.terminate());
  };
  callbacks.signal?.addEventListener("abort", onAbort, { once: true });

  const tasks = items.map((item) => async () => {
    if (callbacks.signal?.aborted) return;
    callbacks.onItemStart?.(item.id);

    const worker = await acquireWorker();
    if (callbacks.signal?.aborted) return;

    try {
      let outcome: ResizeOutcome;
      if (worker) {
        try {
          outcome = await runSingleOnWorker(
            worker,
            item.file,
            item.file.name,
            config,
            callbacks.signal,
          );
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            return;
          }
          await yieldToMain();
          outcome = await resizeImageBlob(
            item.file,
            item.file.name,
            config,
            callbacks.signal,
          );
        }
      } else {
        await yieldToMain();
        outcome = await resizeImageBlob(
          item.file,
          item.file.name,
          config,
          callbacks.signal,
        );
      }

      if (!callbacks.signal?.aborted) {
        callbacks.onItemComplete(item.id, outcome);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      callbacks.onItemError(
        item.id,
        err instanceof Error ? err : new Error("Failed to resize image"),
      );
    } finally {
      if (worker && !callbacks.signal?.aborted) {
        idleWorkers.push(worker);
      }
    }
  });

  try {
    await pLimit(tasks, poolSize, undefined, callbacks.signal);
  } finally {
    callbacks.signal?.removeEventListener("abort", onAbort);
    workerPool.forEach((w) => w.terminate());
  }
}
