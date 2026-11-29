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

self.addEventListener("message", async (event: MessageEvent<ResizerWorkerRequest>) => {
  const { id, fileBlob, fileName, config } = event.data;

  try {
    const isSvg =
      fileBlob.type === "image/svg+xml" || /\.svg$/i.test(fileName);
    if (isSvg && typeof createImageBitmap === "function") {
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
    };

    (self as unknown as Worker).postMessage(response, [buffer]);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Worker failed to resize image.";
    const needsDomFallback =
      /createImageBitmap|SVG|Canvas API is unavailable|decode image/i.test(msg);

    const errResponse: ResizerWorkerError = {
      type: "error",
      id,
      error: msg,
      shouldFallbackToMain: needsDomFallback,
    };
    self.postMessage(errResponse);
  }
});
