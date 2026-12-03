import { yieldToMain } from "@/utils/image/shared/concurrency";
import {
  composeMasterIconImageData,
  decodeFaviconSource,
  FAVICON_MASKABLE_SIZE,
  generateFaviconArtifactsFromMasters,
  MASTER_ICON_SIZE,
  normalizeHexColor,
  resolveFaviconPackagePlan,
  type FaviconDesignSettings,
  type FaviconGeneratedFile,
  type FaviconPackageConfig,
  type FaviconPackageResult,
  type FaviconPreviewAsset,
  type MasterBuffersInput,
  type WorkerFaviconResultPayload,
} from "./faviconPipeline";
import type {
  FaviconWorkerRequest,
  FaviconWorkerResponse,
} from "./favicon.worker";

let jobSeq = 0;

function canUseWorkers(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof Worker !== "undefined" &&
    typeof OffscreenCanvas !== "undefined"
  );
}

function hydrateWorkerResult(
  payload: WorkerFaviconResultPayload,
): FaviconPackageResult {
  const files: FaviconGeneratedFile[] = payload.files.map((f) => ({
    name: f.name,
    kind: f.kind,
    mimeType: f.mimeType,
    dimensionsLabel: f.dimensionsLabel,
    purposeLabel: f.purposeLabel,
    blob: new Blob([f.buffer], { type: f.mimeType }),
    sizeBytes: f.buffer.byteLength,
  }));

  const previews: FaviconPreviewAsset[] = payload.previews.map((p) => ({
    size: p.size,
    label: p.label,
    blob: new Blob([p.buffer], { type: "image/png" }),
  }));

  return {
    zipBlob: new Blob([payload.zipBuffer], { type: "application/zip" }),
    files,
    previews,
    iosPreviewBlob: payload.iosPreviewBuffer
      ? new Blob([payload.iosPreviewBuffer], { type: "image/png" })
      : null,
    htmlSnippet: payload.htmlSnippet,
    manifestJson: payload.manifestJson,
    browserConfigXml: payload.browserConfigXml,
    nextjsSnippet: payload.nextjsSnippet,
    fileCount: files.length,
    durationMs: payload.durationMs,
  };
}

function copyImageDataBuffer(imgData: ImageData): ArrayBuffer {
  return imgData.data.buffer.slice(
    imgData.data.byteOffset,
    imgData.data.byteOffset + imgData.data.byteLength,
  ) as ArrayBuffer;
}

function runWorkerPackage(
  input: MasterBuffersInput,
  signal?: AbortSignal,
): Promise<WorkerFaviconResultPayload> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Favicon generation cancelled", "AbortError"));
  }

  const worker = new Worker(new URL("./favicon.worker.ts", import.meta.url), {
    type: "module",
  });
  const jobId = ++jobSeq;

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
      try {
        worker.terminate();
      } catch {
        // ignore
      }
    };

    const onAbort = () => {
      cleanup();
      reject(new DOMException("Favicon generation cancelled", "AbortError"));
    };

    const onError = (err: ErrorEvent) => {
      cleanup();
      reject(new Error(err.message || "Favicon worker crashed."));
    };

    const onMessage = (event: MessageEvent<FaviconWorkerResponse>) => {
      const msg = event.data;
      if (msg.id !== jobId) return;
      cleanup();
      if (msg.type === "error") {
        reject(new Error(msg.error));
        return;
      }
      resolve(msg.result);
    };

    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    signal?.addEventListener("abort", onAbort, { once: true });

    const transfers: Transferable[] = [input.masterRgba];
    if (input.iosMasterRgba) transfers.push(input.iosMasterRgba);
    if (input.maskableMasterRgba) transfers.push(input.maskableMasterRgba);

    const req: FaviconWorkerRequest = { id: jobId, ...input };
    worker.postMessage(req, transfers);
  });
}

export interface GenerateFaviconClientParams {
  sourceFile: File;
  isSvgSource: boolean;
  design: FaviconDesignSettings;
  packageConfig: FaviconPackageConfig;
  signal?: AbortSignal;
}

/**
 * Generates the complete favicon package off the main thread in a Web Worker
 * (zero-copy `ArrayBuffer` transfers + OxiPNG WASM + ICO packing + JSZip),
 * falling back cleanly to yielded main-thread generation if Workers are unavailable.
 */
export async function generateFaviconPackage(
  params: GenerateFaviconClientParams,
): Promise<FaviconPackageResult> {
  if (params.signal?.aborted) {
    throw new DOMException("Favicon generation cancelled", "AbortError");
  }

  const originalSvgText = params.isSvgSource
    ? await params.sourceFile.text()
    : null;

  const decoded = await decodeFaviconSource(params.sourceFile, params.isSvgSource);
  const plan = resolveFaviconPackagePlan(
    params.packageConfig,
    params.isSvgSource,
  );

  let masterRgba: ArrayBuffer;
  let iosMasterRgba: ArrayBuffer | null = null;
  let maskableMasterRgba: ArrayBuffer | null = null;

  try {
    const masterData = composeMasterIconImageData(
      decoded.drawable,
      decoded.width,
      decoded.height,
      MASTER_ICON_SIZE,
      params.design,
    );
    masterRgba = copyImageDataBuffer(masterData);

    // iOS Apple Touch Icon needs an opaque square backdrop when enabled so iOS doesn't fill alpha with black
    const needsSeparateIosMaster =
      plan.includeAppleTouch &&
      params.design.iosOpaqueBackground &&
      (params.design.backgroundMode === "transparent" ||
        params.design.shape !== "square");

    if (needsSeparateIosMaster) {
      const iosData = composeMasterIconImageData(
        decoded.drawable,
        decoded.width,
        decoded.height,
        MASTER_ICON_SIZE,
        params.design,
        {
          overrideSolidBackground: normalizeHexColor(
            params.design.iosBackgroundColor,
            "#ffffff",
          ),
          overrideShape: "square",
        },
      );
      iosMasterRgba = copyImageDataBuffer(iosData);
    }

    // Maskable PWA icon needs an opaque full-bleed square and 12% safe-zone inner inset
    if (plan.includeMaskable512) {
      const maskableBg =
        params.design.backgroundMode === "solid"
          ? params.design.backgroundColor
          : params.packageConfig.manifestBackgroundColor;
      const maskableData = composeMasterIconImageData(
        decoded.drawable,
        decoded.width,
        decoded.height,
        FAVICON_MASKABLE_SIZE,
        params.design,
        {
          overrideSolidBackground: normalizeHexColor(maskableBg, "#ffffff"),
          overrideShape: "square",
          extraPaddingPercent: 12,
        },
      );
      maskableMasterRgba = copyImageDataBuffer(maskableData);
    }
  } finally {
    decoded.close();
  }

  const workerInput: MasterBuffersInput = {
    masterRgba,
    masterSize: MASTER_ICON_SIZE,
    iosMasterRgba,
    iosMasterSize: iosMasterRgba ? MASTER_ICON_SIZE : undefined,
    maskableMasterRgba,
    maskableMasterSize: maskableMasterRgba ? FAVICON_MASKABLE_SIZE : undefined,
    originalSvgText,
    design: params.design,
    packageConfig: params.packageConfig,
  };

  if (canUseWorkers()) {
    try {
      const payload = await runWorkerPackage(workerInput, params.signal);
      return hydrateWorkerResult(payload);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw err;
      }
      // Fall through cleanly to main-thread pipeline if worker creation is blocked by CSP/env
    }
  }

  await yieldToMain();
  if (params.signal?.aborted) {
    throw new DOMException("Favicon generation cancelled", "AbortError");
  }
  const fallbackPayload = await generateFaviconArtifactsFromMasters(workerInput);
  return hydrateWorkerResult(fallbackPayload);
}
