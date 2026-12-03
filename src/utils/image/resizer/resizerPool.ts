import { yieldToMain } from "@/utils/image/shared/concurrency";
import {
  resizeImageBlob,
  type ResizeConfig,
  type ResizeOutcome,
} from "./resizerPipeline";
import type { ResizerWorkerResponse } from "./resizer.worker";

let jobCounter = 0;

const MAX_WORKERS = 4;
const MIN_WORKERS = 2;
const HEAVY_FILE_BYTES = 6 * 1024 * 1024; // 6 MB
const MAX_CONCURRENT_HEAVY = 2;

function canUseWorkers(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof Worker !== "undefined" &&
    typeof OffscreenCanvas !== "undefined"
  );
}

export function getResizerConcurrency(itemCount = MAX_WORKERS): number {
  if (!canUseWorkers()) return 1;
  const cores =
    typeof navigator !== "undefined" && navigator.hardwareConcurrency
      ? navigator.hardwareConcurrency
      : 4;
  const desired = Math.max(MIN_WORKERS, Math.min(MAX_WORKERS, cores - 1));
  return Math.max(1, Math.min(desired, itemCount || desired));
}

function createResizerWorker(): Worker {
  return new Worker(new URL("./resizer.worker.ts", import.meta.url), {
    type: "module",
  });
}

class WorkerFallbackError extends Error {
  readonly shouldFallbackToMain: boolean;
  readonly isWorkerCrash: boolean;
  constructor(
    message: string,
    shouldFallbackToMain: boolean,
    isWorkerCrash = false,
  ) {
    super(message);
    this.name = "WorkerFallbackError";
    this.shouldFallbackToMain = shouldFallbackToMain;
    this.isWorkerCrash = isWorkerCrash;
  }
}

function runSingleOnWorker(
  worker: Worker,
  file: Blob,
  fileName: string,
  config: ResizeConfig,
  signal?: AbortSignal,
): Promise<ResizeOutcome> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Resize cancelled", "AbortError"));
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
      reject(
        new WorkerFallbackError(
          err.message || "Resizer worker execution failed.",
          true,
          true,
        ),
      );
    };

    const onMessage = (event: MessageEvent<ResizerWorkerResponse>) => {
      const msg = event.data;
      if (msg.id !== jobId) return;
      cleanup();

      if (msg.type === "error") {
        reject(
          new WorkerFallbackError(
            msg.error,
            Boolean(msg.shouldFallbackToMain),
          ),
        );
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
        durationMs: msg.durationMs,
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
 * Resizes a single image using an ephemeral Web Worker (falling back cleanly
 * to the main thread only when DOM decoding such as SVG is required).
 */
export async function resizeSingleImage(
  file: Blob,
  fileName: string,
  config: ResizeConfig,
  signal?: AbortSignal,
): Promise<ResizeOutcome> {
  if (canUseWorkers()) {
    const worker = createResizerWorker();
    const onAbort = () => {
      try {
        worker.terminate();
      } catch {
        // ignore
      }
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    try {
      return await runSingleOnWorker(worker, file, fileName, config, signal);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") throw err;
      if (err instanceof WorkerFallbackError && !err.shouldFallbackToMain) {
        throw new Error(err.message);
      }
      await yieldToMain();
      return resizeImageBlob(file, fileName, config, signal);
    } finally {
      signal?.removeEventListener("abort", onAbort);
      try {
        worker.terminate();
      } catch {
        // ignore
      }
    }
  }

  await yieldToMain();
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

interface WorkerSlot {
  worker: Worker;
  busy: boolean;
}

/**
 * Executes a batch of resize jobs across an event-driven bounded Web Worker pool,
 * capping concurrent large-file memory pressure while keeping the UI thread responsive.
 */
export async function resizeBatchWithPool(
  items: readonly BatchResizeInput[],
  config: ResizeConfig,
  callbacks: BatchResizeCallbacks,
): Promise<void> {
  if (items.length === 0) return;
  if (callbacks.signal?.aborted) return;

  const useWorkers = canUseWorkers();
  const poolSize = useWorkers
    ? getResizerConcurrency(items.length)
    : Math.min(2, items.length);

  const slots: WorkerSlot[] = useWorkers
    ? Array.from({ length: poolSize }, () => ({
        worker: createResizerWorker(),
        busy: false,
      }))
    : [];

  const queue = [...items];
  let activeHeavy = 0;
  let workerUnavailable = !useWorkers;

  const terminateAll = () => {
    for (const slot of slots) {
      try {
        slot.worker.terminate();
      } catch {
        // ignore
      }
    }
    slots.length = 0;
  };

  const onAbort = () => {
    terminateAll();
  };
  callbacks.signal?.addEventListener("abort", onAbort, { once: true });

  const runFallbackItem = async (item: BatchResizeInput): Promise<void> => {
    if (callbacks.signal?.aborted) return;
    await yieldToMain();
    if (callbacks.signal?.aborted) return;
    const outcome = await resizeImageBlob(
      item.file,
      item.file.name,
      config,
      callbacks.signal,
    );
    if (!callbacks.signal?.aborted) {
      callbacks.onItemComplete(item.id, outcome);
    }
  };

  const processOnSlot = async (
    slot: WorkerSlot,
    item: BatchResizeInput,
  ): Promise<void> => {
    const isHeavy = item.file.size >= HEAVY_FILE_BYTES;
    if (isHeavy) activeHeavy++;
    slot.busy = true;

    try {
      const outcome = await runSingleOnWorker(
        slot.worker,
        item.file,
        item.file.name,
        config,
        callbacks.signal,
      );
      if (!callbacks.signal?.aborted) {
        callbacks.onItemComplete(item.id, outcome);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }

      const fallbackErr = err instanceof WorkerFallbackError ? err : null;
      const shouldFallback = Boolean(fallbackErr?.shouldFallbackToMain);

      // If worker script itself crashed, drop the broken slot rather than reusing it
      if (fallbackErr?.isWorkerCrash) {
        try {
          slot.worker.terminate();
        } catch {
          // ignore
        }
        const idx = slots.indexOf(slot);
        if (idx !== -1) slots.splice(idx, 1);
        if (slots.length === 0) workerUnavailable = true;
      }

      if (shouldFallback) {
        await runFallbackItem(item);
      } else {
        throw err instanceof Error ? err : new Error("Failed to resize image.");
      }
    } finally {
      slot.busy = false;
      if (isHeavy) activeHeavy = Math.max(0, activeHeavy - 1);
    }
  };

  try {
    await new Promise<void>((resolve) => {
      let activeTasks = 0;
      let settled = false;

      const maybeFinish = () => {
        if (settled) return;
        if (
          callbacks.signal?.aborted ||
          (queue.length === 0 && activeTasks === 0)
        ) {
          settled = true;
          resolve();
        }
      };

      const pump = () => {
        if (settled) return;
        if (callbacks.signal?.aborted) {
          maybeFinish();
          return;
        }

        if (workerUnavailable) {
          while (queue.length > 0 && activeTasks < 2) {
            const item = queue.shift()!;
            activeTasks++;
            callbacks.onItemStart?.(item.id);
            void runFallbackItem(item)
              .catch((err) => {
                if (err instanceof DOMException && err.name === "AbortError") {
                  return;
                }
                callbacks.onItemError(
                  item.id,
                  err instanceof Error
                    ? err
                    : new Error("Failed to resize image."),
                );
              })
              .finally(() => {
                activeTasks--;
                pump();
              });
          }
          maybeFinish();
          return;
        }

        for (const slot of slots) {
          if (slot.busy || queue.length === 0) continue;

          const nextIdx = queue.findIndex((candidate) => {
            if (candidate.file.size >= HEAVY_FILE_BYTES) {
              return activeHeavy < MAX_CONCURRENT_HEAVY;
            }
            return true;
          });

          if (nextIdx === -1) break;

          const [item] = queue.splice(nextIdx, 1);
          if (!item) continue;

          activeTasks++;
          callbacks.onItemStart?.(item.id);

          void processOnSlot(slot, item)
            .catch((err) => {
              if (err instanceof DOMException && err.name === "AbortError") {
                return;
              }
              callbacks.onItemError(
                item.id,
                err instanceof Error ? err : new Error("Failed to resize image."),
              );
            })
            .finally(() => {
              activeTasks--;
              pump();
            });
        }

        maybeFinish();
      };

      pump();
    });
  } finally {
    callbacks.signal?.removeEventListener("abort", onAbort);
    terminateAll();
  }
}
