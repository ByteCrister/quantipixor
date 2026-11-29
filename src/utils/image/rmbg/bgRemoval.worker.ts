import type {
  ImageSegmentationPipeline,
  ProgressInfo,
} from "@huggingface/transformers";

interface RemoveBgWorkerRequest {
  id: number;
  imageBlob: Blob;
  preferredDevice?: "auto" | "wasm";
}

interface RemoveBgWorkerProgress {
  type: "progress";
  id: number;
  progress: number;
  status: string;
}

interface RemoveBgWorkerSuccess {
  type: "result";
  id: number;
  maskBuffer: ArrayBuffer;
  width: number;
  height: number;
  deviceUsed: "webgpu" | "wasm";
}

interface RemoveBgWorkerError {
  type: "error";
  id: number;
  error: string;
  code?: "OUT_OF_MEMORY" | "MODEL_LOAD_FAILED";
}

export type RemoveBgWorkerMessage =
  | RemoveBgWorkerProgress
  | RemoveBgWorkerSuccess
  | RemoveBgWorkerError;

const MODEL_ID = "briaai/RMBG-1.4";

let cachedSegmenter: ImageSegmentationPipeline | null = null;
let cachedDevice: "webgpu" | "wasm" = "wasm";
let initPromise: Promise<{
  segmenter: ImageSegmentationPipeline;
  device: "webgpu" | "wasm";
}> | null = null;

async function hasWorkingWebGpu(): Promise<boolean> {
  if (typeof navigator === "undefined" || !("gpu" in navigator)) return false;
  try {
    const gpu = (navigator as Navigator & {
      gpu?: { requestAdapter?: () => Promise<unknown | null> };
    }).gpu;
    const adapter = await gpu?.requestAdapter?.();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function getSegmenter(
  preferredDevice: "auto" | "wasm",
  onProgress: (progress: number, status: string) => void,
) {
  if (cachedSegmenter) {
    return { segmenter: cachedSegmenter, device: cachedDevice };
  }
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const { env, pipeline } = await import("@huggingface/transformers");
    env.allowLocalModels = false;
    env.useBrowserCache = true;
    env.useWasmCache = true;

    const tryWebGpu = preferredDevice === "auto" && (await hasWorkingWebGpu());
    const devicesToTry: Array<"webgpu" | "wasm"> = tryWebGpu
      ? ["webgpu", "wasm"]
      : ["wasm"];

    const fileProgress = new Map<string, number>();

    const handleDownloadProgress = (info: ProgressInfo) => {
      if (info.status === "progress" && typeof info.progress === "number") {
        fileProgress.set(info.file, info.progress);
        const vals = Array.from(fileProgress.values());
        const avg = vals.reduce((acc, v) => acc + v, 0) / Math.max(1, vals.length);
        onProgress(
          Math.max(10, Math.min(72, Math.round(10 + (avg / 100) * 62))),
          `Downloading RMBG-1.4 model weights (${Math.round(avg)}%)...`,
        );
      } else if (info.status === "initiate") {
        onProgress(8, "Fetching local AI segmentation model...");
      } else if (info.status === "ready") {
        onProgress(76, "AI model ready in browser cache");
      }
    };

    let lastError: unknown = null;
    for (const device of devicesToTry) {
      for (const dtype of ["q8", "fp32"] as const) {
        try {
          onProgress(
            12,
            `Initializing ${device === "webgpu" ? "WebGPU" : "WASM"} runtime...`,
          );
          const seg = await pipeline("image-segmentation", MODEL_ID, {
            device,
            dtype,
            progress_callback: handleDownloadProgress,
          });
          cachedSegmenter = seg;
          cachedDevice = device;
          return { segmenter: seg, device };
        } catch (err) {
          lastError = err;
        }
      }
    }

    initPromise = null;
    throw lastError instanceof Error
      ? lastError
      : new Error("Failed to initialize local segmentation model.");
  })();

  return initPromise;
}

self.addEventListener("message", async (event: MessageEvent<RemoveBgWorkerRequest>) => {
  const { id, imageBlob, preferredDevice = "auto" } = event.data;

  const postProgress = (progress: number, status: string) => {
    const msg: RemoveBgWorkerProgress = { type: "progress", id, progress, status };
    self.postMessage(msg);
  };

  try {
    const { RawImage } = await import("@huggingface/transformers");
    const { segmenter, device } = await getSegmenter(preferredDevice, postProgress);

    postProgress(80, `Running ${device === "webgpu" ? "WebGPU" : "WASM"} segmentation...`);

    const rawImage = await RawImage.fromBlob(imageBlob);
    const segments = await segmenter(rawImage);
    const mask = Array.isArray(segments) ? segments[0]?.mask : undefined;

    if (!mask) {
      throw new Error("Segmentation model returned an empty alpha mask.");
    }

    postProgress(92, "Compositing full-resolution alpha edges...");

    // Copy mask bytes into an independent ArrayBuffer we can transfer cleanly
    const maskBytes = new Uint8ClampedArray(mask.width * mask.height);
    const channels = Math.max(1, mask.channels || 1);
    for (let i = 0; i < mask.width * mask.height; i++) {
      maskBytes[i] = mask.data[i * channels] ?? 0;
    }

    const maskBuffer = maskBytes.buffer;
    const response: RemoveBgWorkerSuccess = {
      type: "result",
      id,
      maskBuffer,
      width: mask.width,
      height: mask.height,
      deviceUsed: device,
    };
    (self as unknown as Worker).postMessage(response, [maskBuffer]);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Local background removal failed.";
    const isOom = /memory|allocation|oom|out of memory/i.test(message);
    const errorMsg: RemoveBgWorkerError = {
      type: "error",
      id,
      error: message,
      code: isOom ? "OUT_OF_MEMORY" : "MODEL_LOAD_FAILED",
    };
    self.postMessage(errorMsg);
  }
});
