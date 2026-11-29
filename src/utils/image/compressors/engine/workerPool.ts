import type {
  WorkerCompressRequest,
  WorkerMessageOut,
} from "./compression.worker";

interface PendingTask {
  id: string;
  file: File;
  quality: number;
  signal?: AbortSignal;
  resolve: (blob: Blob) => void;
  reject: (err: Error) => void;
}

interface WorkerSlot {
  worker: Worker;
  busy: boolean;
  currentTask: PendingTask | null;
}

const MAX_WORKERS = 4;
const MIN_WORKERS = 2;
const HEAVY_FILE_BYTES = 6 * 1024 * 1024; // 6 MB
const MAX_CONCURRENT_HEAVY = 2;

function getDesiredPoolSize(): number {
  const cores =
    typeof navigator !== "undefined" && navigator.hardwareConcurrency
      ? navigator.hardwareConcurrency
      : 4;
  return Math.max(MIN_WORKERS, Math.min(MAX_WORKERS, cores - 1));
}

function createAbortError(): Error {
  const err = new Error("Compression cancelled");
  err.name = "AbortError";
  return err;
}

function yieldToMain(): Promise<void> {
  const nav = globalThis as unknown as {
    scheduler?: { yield?: () => Promise<void> };
  };
  if (typeof nav.scheduler?.yield === "function") {
    return nav.scheduler.yield();
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

class CompressionWorkerPool {
  private slots: WorkerSlot[] = [];
  private queue: PendingTask[] = [];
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
        new URL("./compression.worker.ts", import.meta.url),
        { type: "module" },
      );
      const slot: WorkerSlot = { worker, busy: false, currentTask: null };

      worker.onmessage = (event: MessageEvent<WorkerMessageOut>) => {
        const msg = event.data;
        const task = slot.currentTask;
        slot.busy = false;
        slot.currentTask = null;

        if (task) {
          if (task.file.size >= HEAVY_FILE_BYTES) {
            this.activeHeavy = Math.max(0, this.activeHeavy - 1);
          }
          if (task.signal?.aborted) {
            task.reject(createAbortError());
          } else if (msg.ok) {
            task.resolve(new Blob([msg.buffer], { type: msg.mime }));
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

        // If worker initialization itself failed before completing any task,
        // fall back cleanly to main-thread execution with yielding.
        if (task) {
          if (task.file.size >= HEAVY_FILE_BYTES) {
            this.activeHeavy = Math.max(0, this.activeHeavy - 1);
          }
          if (this.slots.length === 0) {
            this.workerUnsupported = true;
            void this.runMainThreadFallback(task);
          } else {
            task.reject(new Error(event.message || "Worker compression failed"));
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

  private removeSlot(slot: WorkerSlot) {
    try {
      slot.worker.terminate();
    } catch {
      // ignore
    }
    this.slots = this.slots.filter((s) => s !== slot);
  }

  private ensureSlots() {
    const desired = getDesiredPoolSize();
    while (this.slots.length < desired && !this.workerUnsupported) {
      if (!this.createSlot()) break;
    }
  }

  private async runMainThreadFallback(task: PendingTask) {
    try {
      if (task.signal?.aborted) {
        task.reject(createAbortError());
        return;
      }
      await yieldToMain();
      const { runCompressionPipeline } = await import("./codecPipeline");
      const result = await runCompressionPipeline(task.file, task.quality);
      if (task.signal?.aborted) {
        task.reject(createAbortError());
        return;
      }
      task.resolve(new Blob([result.buffer], { type: result.mime }));
    } catch (err) {
      task.reject(err instanceof Error ? err : new Error("Compression failed"));
    }
  }

  private pumpQueue() {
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
        if (t.signal?.aborted) return true;
        if (t.file.size >= HEAVY_FILE_BYTES) {
          return this.activeHeavy < MAX_CONCURRENT_HEAVY;
        }
        return true;
      });
      if (nextIndex === -1) break;

      const [task] = this.queue.splice(nextIndex, 1);
      if (!task) continue;

      if (task.signal?.aborted) {
        task.reject(createAbortError());
        continue;
      }

      if (task.file.size >= HEAVY_FILE_BYTES) {
        this.activeHeavy++;
      }

      slot.busy = true;
      slot.currentTask = task;

      const msg: WorkerCompressRequest = {
        id: task.id,
        file: task.file,
        quality: task.quality,
      };
      slot.worker.postMessage(msg);
    }
  }

  public enqueue(
    file: File,
    quality: number,
    signal?: AbortSignal,
  ): Promise<Blob> {
    if (signal?.aborted) {
      return Promise.reject(createAbortError());
    }

    return new Promise<Blob>((resolve, reject) => {
      const id = `cmp-${++this.taskSeq}`;
      const task: PendingTask = { id, file, quality, signal, resolve, reject };

      if (signal) {
        const onAbort = () => {
          const idx = this.queue.indexOf(task);
          if (idx !== -1) {
            this.queue.splice(idx, 1);
            reject(createAbortError());
            return;
          }
          // Terminate active worker executing aborted task so large encodes stop immediately.
          const activeSlot = this.slots.find((s) => s.currentTask === task);
          if (activeSlot) {
            if (task.file.size >= HEAVY_FILE_BYTES) {
              this.activeHeavy = Math.max(0, this.activeHeavy - 1);
            }
            activeSlot.currentTask = null;
            activeSlot.busy = false;
            this.removeSlot(activeSlot);
            reject(createAbortError());
            this.pumpQueue();
          }
        };
        signal.addEventListener("abort", onAbort, { once: true });
      }

      this.queue.push(task);
      this.pumpQueue();
    });
  }

  public getConcurrency(): number {
    return this.canUseWorkers() ? getDesiredPoolSize() : 2;
  }

  public disposeAll() {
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

export const compressionPool = new CompressionWorkerPool();
