import { resizeImageBlob, type ResizeConfig } from "./resizerPipeline";

export interface ResizerWorkerRequest {
  id: number;
  fileBlob: Blob;
  fileName: string;
  config: ResizeConfig;
}

export interface ResizerWorkerSuccess {
  type: "success";
  id: number;
  buffer: ArrayBuffer;
  filename: string;
  mimeType: string;
  outputWidth: number;
  outputHeight: number;
  sourceWidth: number;
  sourceHeight: number;
  hasAlpha: boolean;
  durationMs: number;
}

export interface ResizerWorkerError {
  type: "error";
  id: number;
  error: string;
  shouldFallbackToMain?: boolean;
}

export type ResizerWorkerResponse =
  | ResizerWorkerSuccess
  | ResizerWorkerError;

async function isSvgPayload(blob: Blob, fileName: string): Promise<boolean> {
  if (blob.type === "image/svg+xml" || /\.svg$/i.test(fileName)) return true;
  try {
    const head = await blob.slice(0, Math.min(512, blob.size)).text();
    const trimmed = head.trimStart().toLowerCase();
    return (
      trimmed.startsWith("<svg") ||
      (trimmed.startsWith("<?xml") && trimmed.includes("<svg")) ||
      trimmed.startsWith("<!doctype svg")
    );
  } catch {
    return false;
  }
}

self.addEventListener("message", async (event: MessageEvent<ResizerWorkerRequest>) => {
  const { id, fileBlob, fileName, config } = event.data;

  try {
    if (await isSvgPayload(fileBlob, fileName)) {
      // Browser workers often lack DOM SVG parser support; route SVGs cleanly to main thread
      const msg: ResizerWorkerError = {
        type: "error",
        id,
        error: "SVG rasterization requires DOM image decoder.",
        shouldFallbackToMain: true,
      };
      self.postMessage(msg);
      return;
    }

    const outcome = await resizeImageBlob(fileBlob, fileName, config);
    const buffer = await outcome.blob.arrayBuffer();

    const response: ResizerWorkerSuccess = {
      type: "success",
      id,
      buffer,
      filename: outcome.filename,
      mimeType: outcome.mimeType,
      outputWidth: outcome.outputWidth,
      outputHeight: outcome.outputHeight,
      sourceWidth: outcome.sourceWidth,
      sourceHeight: outcome.sourceHeight,
      hasAlpha: outcome.hasAlpha,
      durationMs: outcome.durationMs,
    };

    (self as unknown as Worker).postMessage(response, [buffer]);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Worker failed to resize image.";
    const isLegacyContainer = /\.(ico|cur|bmp|tiff?)$/i.test(fileName);
    const needsDomFallback =
      /OffscreenCanvas|Canvas API is unavailable|createImageBitmap/i.test(msg) ||
      (isLegacyContainer && /decode/i.test(msg));

    const errResponse: ResizerWorkerError = {
      type: "error",
      id,
      error: msg,
      shouldFallbackToMain: needsDomFallback,
    };
    self.postMessage(errResponse);
  }
});
