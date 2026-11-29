import { applyMaskToImage } from "./applyMaskToImage";
import type { RemoveBgWorkerMessage } from "./bgRemoval.worker";

export type RemoveBgEngineMode = "local" | "cloud";

export interface RemoveBgRunOptions {
  mode: RemoveBgEngineMode;
  signal?: AbortSignal;
  onProgress?: (progress: number, status: string) => void;
}

export interface RemoveBgRunResult {
  blob: Blob;
  engineLabel: string;
  processingTimeMs: number;
}

export class BgRemovalCapacityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BgRemovalCapacityError";
  }
}

let sharedWorker: Worker | null = null;
let jobSeq = 0;

function terminateWorker(): void {
  if (sharedWorker) {
    sharedWorker.terminate();
    sharedWorker = null;
  }
}

export async function checkCloudBgRemovalAvailable(): Promise<boolean> {
  try {
    const res = await fetch("/api/v1/bg-remove/bria-rmbg", { method: "GET" });
    if (!res.ok) return false;
    const data = (await res.json()) as { available?: boolean };
    return Boolean(data.available);
  } catch {
    return false;
  }
}

async function runLocalWorkerMask(
  imageBlob: Blob,
  signal: AbortSignal | undefined,
  onProgress: ((progress: number, status: string) => void) | undefined,
): Promise<{
  maskData: Uint8ClampedArray;
  width: number;
  height: number;
  deviceUsed: "webgpu" | "wasm";
}> {
  if (typeof Worker === "undefined") {
    throw new Error("Web Workers are required for local background removal.");
  }

  if (signal?.aborted) {
    throw new DOMException("Background removal cancelled", "AbortError");
  }

  if (!sharedWorker) {
    sharedWorker = new Worker(
      new URL("./bgRemoval.worker.ts", import.meta.url),
      { type: "module" },
    );
  }

  const worker = sharedWorker;
  const currentId = ++jobSeq;

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
    };

    const onAbort = () => {
      cleanup();
      terminateWorker();
      reject(new DOMException("Background removal cancelled", "AbortError"));
    };

    const onError = (err: ErrorEvent) => {
      cleanup();
      terminateWorker();
      reject(new Error(err.message || "Background removal worker crashed."));
    };

    const onMessage = (event: MessageEvent<RemoveBgWorkerMessage>) => {
      const msg = event.data;
      if (msg.id !== currentId) return;

      if (msg.type === "progress") {
        onProgress?.(msg.progress, msg.status);
        return;
      }

      cleanup();

      if (msg.type === "error") {
        if (msg.code === "OUT_OF_MEMORY") {
          reject(new BgRemovalCapacityError(msg.error));
        } else {
          reject(new Error(msg.error));
        }
        return;
      }

      resolve({
        maskData: new Uint8ClampedArray(msg.maskBuffer),
        width: msg.width,
        height: msg.height,
        deviceUsed: msg.deviceUsed,
      });
    };

    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    signal?.addEventListener("abort", onAbort, { once: true });

    worker.postMessage({ id: currentId, imageBlob, preferredDevice: "auto" });
  });
}

/**
 * Executes background removal locally (WebGPU/WASM worker + bilinear edge compositing)
 * or via optional Cloud BRIA RMBG 2.0 endpoint.
 */
export async function removeBackground(
  sourceBlob: Blob,
  fileName: string,
  options: RemoveBgRunOptions,
): Promise<RemoveBgRunResult> {
  const startedAt = performance.now();
  const { mode, signal, onProgress } = options;

  if (mode === "local") {
    onProgress?.(5, "Starting local AI worker...");
    const mask = await runLocalWorkerMask(sourceBlob, signal, onProgress);

    if (signal?.aborted) {
      throw new DOMException("Background removal cancelled", "AbortError");
    }

    onProgress?.(94, "Refining full-resolution transparency matte...");
    const cutoutBlob = await applyMaskToImage(
      sourceBlob,
      { data: mask.maskData, width: mask.width, height: mask.height },
      { decontaminateEdges: true },
    );
    onProgress?.(100, "Completed");

    return {
      blob: cutoutBlob,
      engineLabel: `Local AI (${mask.deviceUsed === "webgpu" ? "WebGPU" : "WASM"})`,
      processingTimeMs: Math.round(performance.now() - startedAt),
    };
  }

  // Cloud HD mode
  if (sourceBlob.size > 5 * 1024 * 1024) {
    throw new BgRemovalCapacityError(
      "Images over 5 MB exceed the Cloud BRIA upload limit. Crop smaller or switch to Local AI mode.",
    );
  }

  onProgress?.(25, "Uploading to Cloud BRIA RMBG 2.0...");
  const formData = new FormData();
  formData.append(
    "file",
    new File([sourceBlob], fileName || "image.png", {
      type: sourceBlob.type || "image/png",
    }),
  );

  const response = await fetch("/api/v1/bg-remove/bria-rmbg", {
    method: "POST",
    body: formData,
    signal,
  });

  if (!response.ok) {
    let payload: { code?: string; error?: string } | null = null;
    try {
      payload = (await response.json()) as { code?: string; error?: string };
    } catch {
      payload = null;
    }

    if (response.status === 503 && payload?.code === "OUT_OF_MEMORY") {
      throw new BgRemovalCapacityError(
        payload.error || "Cloud server ran out of memory.",
      );
    }

    throw new Error(
      payload?.error || `Cloud request failed (${response.status}).`,
    );
  }

  onProgress?.(90, "Decoding transparent cutout...");
  const pngBlob = await response.blob();
  onProgress?.(100, "Completed");

  return {
    blob: pngBlob,
    engineLabel: "Cloud BRIA 2.0",
    processingTimeMs: Math.round(performance.now() - startedAt),
  };
}
