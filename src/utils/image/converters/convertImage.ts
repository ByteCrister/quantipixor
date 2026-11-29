import {
  createCanvasSurface,
  releaseCanvasSurface,
} from "@/utils/image/shared/canvasHelpers";
import { loadImageElement } from "@/utils/image/shared/loadImageElement";
import { yieldToMain } from "@/utils/image/shared/concurrency";
import {
  decodeRasterFileToImageData,
  encodeImageDataToFormat,
  type ConverterOutputMime,
  type MatteColorOption,
} from "./converterPipeline";
import type {
  ConverterWorkerRequest,
  ConverterWorkerResponse,
} from "./converter.worker";

export interface ConvertImageParams {
  file: File;
  sourceMime: string | null;
  targetMime: ConverterOutputMime;
  quality?: number;
  matteColor?: MatteColorOption;
  signal?: AbortSignal;
}

export interface ConvertedResult {
  blob: Blob;
  width: number;
  height: number;
  hadAlpha: boolean;
  strategy: string;
  durationMs: number;
}

const MIN_SVG_RASTER_SIDE = 512;
const MAX_SVG_RASTER_SIDE = 4096;

/**
 * Decodes an SVG `File` on the main thread with crisp scaling for small/viewBox-only SVGs.
 */
async function decodeSvgToImageData(file: File): Promise<ImageData> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(url);
    let width = img.naturalWidth || img.width || 300;
    let height = img.naturalHeight || img.height || 150;

    if (width > 0 && height > 0) {
      const longest = Math.max(width, height);
      if (longest < MIN_SVG_RASTER_SIDE) {
        const scale = MIN_SVG_RASTER_SIDE / longest;
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      } else if (longest > MAX_SVG_RASTER_SIDE) {
        const scale = MAX_SVG_RASTER_SIDE / longest;
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
    }

    const { canvas, ctx } = createCanvasSurface(width, height, {
      willReadFrequently: true,
    });
    try {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, width, height);
      return ctx.getImageData(0, 0, width, height);
    } finally {
      releaseCanvasSurface(canvas);
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

function createAbortError(): Error {
  const err = new Error("Conversion cancelled");
  err.name = "AbortError";
  return err;
}

function canUseWorker(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof Worker !== "undefined" &&
    typeof OffscreenCanvas !== "undefined"
  );
}

let sharedWorker: Worker | null = null;
let workerFailed = false;
let taskSeq = 0;

function runWorkerRequest(
  request: ConverterWorkerRequest,
  transfer: Transferable[],
  signal?: AbortSignal,
): Promise<ConvertedResult> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    if (!sharedWorker) {
      sharedWorker = new Worker(
        new URL("./converter.worker.ts", import.meta.url),
        { type: "module" },
      );
    }
    const worker = sharedWorker;

    const cleanup = () => {
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
    };

    const onAbort = () => {
      cleanup();
      // Terminate active worker to halt large WASM encodes immediately
      try {
        worker.terminate();
      } catch {
        // ignore
      }
      if (sharedWorker === worker) sharedWorker = null;
      reject(createAbortError());
    };

    const startedAt = performance.now();
    const onMessage = (event: MessageEvent<ConverterWorkerResponse>) => {
      const msg = event.data;
      if (msg.id !== request.id) return;
      cleanup();
      if (msg.ok) {
        resolve({
          blob: new Blob([msg.buffer], { type: msg.mime }),
          width: msg.width,
          height: msg.height,
          hadAlpha: msg.hadAlpha,
          strategy: msg.strategy,
          durationMs: Math.round(performance.now() - startedAt),
        });
      } else {
        reject(new Error(msg.error));
      }
    };

    const onError = (event: ErrorEvent) => {
      cleanup();
      try {
        worker.terminate();
      } catch {
        // ignore
      }
      if (sharedWorker === worker) sharedWorker = null;
      workerFailed = true;
      reject(new Error(event.message || "Converter worker error"));
    };

    signal?.addEventListener("abort", onAbort, { once: true });
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    worker.postMessage(request, transfer);
  });
}

/**
 * Converts an image file off the main thread in a Web Worker using format-specific
 * codecs (MozJPEG, OxiPNG, libwebp, AVIF, BMP), falling back cleanly to yielded
 * main-thread encoding when Workers/OffscreenCanvas are unavailable.
 */
export async function convertImageFile({
  file,
  sourceMime,
  targetMime,
  quality = 0.92,
  matteColor = "white",
  signal,
}: ConvertImageParams): Promise<ConvertedResult> {
  if (signal?.aborted) throw createAbortError();
  const startedAt = performance.now();

  const isSvg =
    sourceMime === "image/svg+xml" ||
    file.type === "image/svg+xml" ||
    file.name.toLowerCase().endsWith(".svg");

  const id = `conv-${++taskSeq}`;

  if (canUseWorker() && !workerFailed) {
    try {
      if (isSvg) {
        const imageData = await decodeSvgToImageData(file);
        if (signal?.aborted) throw createAbortError();
        const rgbaBuffer = imageData.data.buffer.slice(
          imageData.data.byteOffset,
          imageData.data.byteOffset + imageData.data.byteLength,
        );
        return await runWorkerRequest(
          {
            id,
            kind: "imageData",
            rgba: rgbaBuffer,
            width: imageData.width,
            height: imageData.height,
            targetMime,
            quality,
            matteColor,
          },
          [rgbaBuffer],
          signal,
        );
      }

      return await runWorkerRequest(
        {
          id,
          kind: "file",
          file,
          targetMime,
          quality,
          matteColor,
        },
        [],
        signal,
      );
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") throw err;
      // If browser rejects file decode inside worker (e.g. uncommon container), fall back to main thread
    }
  }

  await yieldToMain();
  if (signal?.aborted) throw createAbortError();

  const imageData = isSvg
    ? await decodeSvgToImageData(file)
    : await decodeRasterFileToImageData(file);

  if (signal?.aborted) throw createAbortError();

  const outcome = await encodeImageDataToFormat(imageData, {
    targetMime,
    quality,
    matteColor,
  });

  return {
    blob: new Blob([outcome.buffer], { type: outcome.mime }),
    width: outcome.width,
    height: outcome.height,
    hadAlpha: outcome.hadAlpha,
    strategy: outcome.strategy,
    durationMs: Math.round(performance.now() - startedAt),
  };
}

export function disposeConverterWorker(): void {
  if (sharedWorker) {
    try {
      sharedWorker.terminate();
    } catch {
      // ignore
    }
    sharedWorker = null;
  }
}
