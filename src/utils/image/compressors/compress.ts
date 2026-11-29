import { compressionPool } from "./engine/workerPool";

export interface CompressImageOptions {
  signal?: AbortSignal;
}

/**
 * Compresses an image file off the main thread via a controlled Web Worker pool
 * (falling back cleanly to main-thread async yielding when Workers/OffscreenCanvas
 * are unavailable).
 *
 * Applies format-specific optimization (MozJPEG, lossless OxiPNG + adaptive palette
 * quantization, libwebp Sharp YUV, lazy AVIF, lossless SVG, and animated GIF/APNG/WebP
 * preservation) while guaranteeing output never exceeds original file size.
 */
export async function compressImage(
  file: File,
  quality: number,
  options?: CompressImageOptions,
): Promise<Blob> {
  return compressionPool.enqueue(file, quality, options?.signal);
}

export function getCompressionConcurrency(): number {
  return compressionPool.getConcurrency();
}
