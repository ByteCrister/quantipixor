import type { ResizeOutcome } from "@/utils/image/resizer/resizerPipeline";

export type ResizerItemStatus = "pending" | "processing" | "done" | "error";

export interface ResizerQueueItem {
  id: string;
  hash: string;
  file: File;
  previewUrl: string;
  sourceWidth: number | null;
  sourceHeight: number | null;
  status: ResizerItemStatus;
  error?: string;
  result?: {
    blob: Blob;
    url: string;
    filename: string;
    mimeType: string;
    outputWidth: number;
    outputHeight: number;
    hasAlpha: boolean;
  };
}

export type ResizerFilter = "all" | "pending" | "done" | "error";

export function toResizerResult(
  outcome: ResizeOutcome,
): NonNullable<ResizerQueueItem["result"]> {
  return {
    blob: outcome.blob,
    url: URL.createObjectURL(outcome.blob),
    filename: outcome.filename,
    mimeType: outcome.mimeType,
    outputWidth: outcome.outputWidth,
    outputHeight: outcome.outputHeight,
    hasAlpha: outcome.hasAlpha,
  };
}
