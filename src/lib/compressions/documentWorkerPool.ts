import type {
  DocumentCompressionOptions,
  DocumentEngineResult,
  DocumentFormatId,
  DocumentProgressUpdate,
} from "@/types/document-compressor.types";
import { yieldToMain } from "@/utils/image/shared/concurrency";
import type {
  DocumentWorkerRequest,
  DocumentWorkerResponse,
} from "./documentCompression.worker";
import { DocumentCompressionError } from "./errors";

export interface EnqueueDocumentCompressionParams {
  file: File;
  format: DocumentFormatId;
  options: DocumentCompressionOptions;
  password?: string;
  signal?: AbortSignal;
  onProgress?: (progress: DocumentProgressUpdate) => void;
}

interface PendingDocumentTask {
  id: string;
  params: EnqueueDocumentCompressionParams;
  resolve: (result: DocumentEngineResult) => void;
  reject: (err: Error) => void;
}

interface WorkerSlot {
  worker: Worker;
  busy: boolean;
  currentTask: PendingDocumentTask | null;
}

const MAX_WORKERS = 3;
const MIN_WORKERS = 1;
const HEAVY_DOCUMENT_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_CONCURRENT_HEAVY = 1;

function getDesiredPoolSize(): number {
  const cores =
    typeof navigator !== "undefined" && navigator.hardwareConcurrency
      ? navigator.hardwareConcurrency
      : 4;
  return Math.max(MIN_WORKERS, Math.min(MAX_WORKERS, cores - 1));
}

function createAbortError(): DOMException {
  return new DOMException("Compression cancelled", "AbortError");
}

class DocumentCompressionWorkerPool {
  private slots: WorkerSlot[] = [];
  private queue: PendingDocumentTask[] = [];
  private activeHeavy = 0;
  private workerUnsupported = false;
  private taskSeq = 0;

  private canUseWorkers(): boolean {
    if (this.workerUnsupported) return false;
    return (
      typeof window !== "undefined" &&
      typeof Worker !== "undefined" &&
      typeof OffscreenCanvas !== "undefined"
    );
  }

  private createSlot(): WorkerSlot | null {
    try {
      const worker = new Worker(
        new URL("./documentCompression.worker.ts", import.meta.url),
        { type: "module" },
      );
      const slot: WorkerSlot = { worker, busy: false, currentTask: null };

      worker.onmessage = (event: MessageEvent<DocumentWorkerResponse>) => {
        const msg = event.data;
        const task = slot.currentTask;

        if (msg.type === "progress") {
          if (task && !task.params.signal?.aborted) {
            task.params.onProgress?.(msg.progress);
          }
          return;
        }

        slot.busy = false;
        slot.currentTask = null;

        if (task) {
          if (task.params.file.size >= HEAVY_DOCUMENT_BYTES) {
            this.activeHeavy = Math.max(0, this.activeHeavy - 1);
          }

          if (task.params.signal?.aborted || (msg.type === "error" && msg.aborted)) {
            task.reject(createAbortError());
          } else if (msg.type === "result") {
            task.resolve(msg.result);
          } else if (msg.code) {
            task.reject(new DocumentCompressionError(msg.code, msg.error));
          } else {
            task.reject(new Error(msg.error));
          }
        }

        this.pumpQueue();
      };

      worker.onerror = (event) => {
        const task = slot.currentTask;
        slot.busy = false;
        slot.currentTask = null;
        this.removeSlot(slot);

        if (task) {
          if (task.params.file.size >= HEAVY_DOCUMENT_BYTES) {
            this.activeHeavy = Math.max(0, this.activeHeavy - 1);
          }
          if (this.slots.length === 0) {
            this.workerUnsupported = true;
            void this.runMainThreadFallback(task);
          } else {
            task.reject(
              new Error(event.message || "Document compression worker failed."),
            );
          }
        }

        this.pumpQueue();
      };

      this.slots.push(slot);
      return slot;
    } catch {
      this.workerUnsupported = true;
      return null;
    }
  }

  private removeSlot(slot: WorkerSlot): void {
    try {
      slot.worker.terminate();
    } catch {
      // ignore termination failures
    }
    this.slots = this.slots.filter((s) => s !== slot);
  }

  private ensureSlots(): void {
    const desired = getDesiredPoolSize();
    while (this.slots.length < desired && !this.workerUnsupported) {
      if (!this.createSlot()) break;
    }
  }

  private async runMainThreadFallback(task: PendingDocumentTask): Promise<void> {
    try {
      if (task.params.signal?.aborted) {
        task.reject(createAbortError());
        return;
      }
      await yieldToMain();
      const { compressDocumentBytes } = await import("./engineRegistry");
      const result = await compressDocumentBytes({
        file: task.params.file,
        format: task.params.format,
        options: task.params.options,
        password: task.params.password,
        signal: task.params.signal,
        onProgress: task.params.onProgress,
      });
      if (task.params.signal?.aborted) {
        task.reject(createAbortError());
        return;
      }
      task.resolve(result);
    } catch (err) {
      task.reject(
        err instanceof Error ? err : new Error("Document compression failed."),
      );
    }
  }

  private pumpQueue(): void {
    if (this.queue.length === 0) return;

    if (!this.canUseWorkers()) {
      while (this.queue.length > 0) {
        const task = this.queue.shift()!;
        void this.runMainThreadFallback(task);
      }
      return;
    }

    this.ensureSlots();

    for (const slot of this.slots) {
      if (slot.busy) continue;
      const nextIndex = this.queue.findIndex((t) => {
        if (t.params.signal?.aborted) return true;
        if (t.params.file.size >= HEAVY_DOCUMENT_BYTES) {
          return this.activeHeavy < MAX_CONCURRENT_HEAVY;
        }
        return true;
      });
      if (nextIndex === -1) break;

      const [task] = this.queue.splice(nextIndex, 1);
      if (!task) continue;

      if (task.params.signal?.aborted) {
        task.reject(createAbortError());
        continue;
      }

      if (task.params.file.size >= HEAVY_DOCUMENT_BYTES) {
        this.activeHeavy++;
      }

      slot.busy = true;
      slot.currentTask = task;

      const req: DocumentWorkerRequest = {
        type: "compress",
        id: task.id,
        file: task.params.file,
        format: task.params.format,
        options: task.params.options,
        password: task.params.password,
      };
      slot.worker.postMessage(req);
    }
  }

  public enqueue(
    params: EnqueueDocumentCompressionParams,
  ): Promise<DocumentEngineResult> {
    if (params.signal?.aborted) {
      return Promise.reject(createAbortError());
    }

    return new Promise<DocumentEngineResult>((resolve, reject) => {
      const id = `doc-${++this.taskSeq}`;
      const task: PendingDocumentTask = { id, params, resolve, reject };

      if (params.signal) {
        const onAbort = () => {
          const idx = this.queue.indexOf(task);
          if (idx !== -1) {
            this.queue.splice(idx, 1);
            reject(createAbortError());
            return;
          }

          const activeSlot = this.slots.find((s) => s.currentTask === task);
          if (activeSlot) {
            if (params.file.size >= HEAVY_DOCUMENT_BYTES) {
              this.activeHeavy = Math.max(0, this.activeHeavy - 1);
            }
            activeSlot.currentTask = null;
            activeSlot.busy = false;
            try {
              activeSlot.worker.postMessage({ type: "cancel", id } satisfies DocumentWorkerRequest);
            } catch {
              // ignore
            }
            this.removeSlot(activeSlot);
            reject(createAbortError());
            this.pumpQueue();
          }
        };
        params.signal.addEventListener("abort", onAbort, { once: true });
      }

      this.queue.push(task);
      this.pumpQueue();
    });
  }

  public getConcurrency(): number {
    return this.canUseWorkers() ? getDesiredPoolSize() : 1;
  }

  public disposeAll(): void {
    for (const slot of [...this.slots]) {
      if (slot.currentTask) {
        slot.currentTask.reject(createAbortError());
      }
      this.removeSlot(slot);
    }
    while (this.queue.length > 0) {
      this.queue.shift()!.reject(createAbortError());
    }
    this.activeHeavy = 0;
  }
}

export const documentCompressionPool = new DocumentCompressionWorkerPool();
