import type { ResizeOutcome } from "@/utils/image/resizer/resizerPipeline";

export type ResizerItemStatus = "pending" | "processing" | "done" | "error";

export interface ResizerResultAsset {
  blob: Blob;
  url: string;
  filename: string;
  mimeType: string;
  outputWidth: number;
  outputHeight: number;
  hasAlpha: boolean;
  configSignature: string;
  durationMs: number;
}

export interface ResizerQueueItem {
  id: string;
  hash: string;
  file: File;
  previewUrl: string;
  sourceWidth: number | null;
  sourceHeight: number | null;
  detectedMime: string | null;
  isAnimated: boolean;
  animationKind: "gif" | "apng" | "webp" | "avif" | null;
  decodeFailed: boolean;
  status: ResizerItemStatus;
  error?: string;
  result?: ResizerResultAsset;
}

export type ResizerFilter = "all" | "pending" | "done" | "error";

export const RESIZER_MAX_TOTAL_IMAGES = 1500;
export const RESIZER_MAX_FILE_SIZE_MB = 35;

export function toResizerResult(
  outcome: ResizeOutcome,
  configSignature: string,
): ResizerResultAsset {
  return {
    blob: outcome.blob,
    url: URL.createObjectURL(outcome.blob),
    filename: outcome.filename,
    mimeType: outcome.mimeType,
    outputWidth: outcome.outputWidth,
    outputHeight: outcome.outputHeight,
    hasAlpha: outcome.hasAlpha,
    configSignature,
    durationMs: outcome.durationMs,
  };
}
