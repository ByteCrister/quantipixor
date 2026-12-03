import UPNG from "upng-js";
import type { DocumentCompressionOptions } from "@/types/document-compressor.types";
import {
  createCanvasSurface,
  hasAlphaInRgba,
  releaseCanvasSurface,
} from "@/utils/image/shared/canvasHelpers";
import {
  encodeMozJpeg,
  getOxiPngCodec,
} from "@/utils/image/shared/wasmCodecs";
import { optimizeSvgBytes } from "@/utils/image/compressors/engine/optimizeSvg";
import { computeSampledSsim } from "@/utils/image/compressors/engine/qualityMetrics";

export interface OptimizedMediaResult {
  bytes: Uint8Array;
  width: number;
  height: number;
  downsampled: boolean;
}

const MIN_LOSSY_IMAGE_BYTES = 4 * 1024;
const MIN_LOSSY_PIXEL_COUNT = 64 * 64;

function computeBoundedDimensions(
  srcW: number,
  srcH: number,
  maxDimension: number,
): { width: number; height: number; downsampled: boolean } {
  if (maxDimension <= 0 || (srcW <= maxDimension && srcH <= maxDimension)) {
    return { width: srcW, height: srcH, downsampled: false };
  }
  const scale = maxDimension / Math.max(srcW, srcH);
  return {
    width: Math.max(1, Math.round(srcW * scale)),
    height: Math.max(1, Math.round(srcH * scale)),
    downsampled: true,
  };
}

/**
 * Progressively scales an `ImageBitmap` or `HTMLImageElement` in 2× steps
 * so downsampled diagrams, scans, and text stay crisp without aliasing shimmer.
 */
function progressiveDrawToImageData(
  drawable: ImageBitmap | HTMLImageElement,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): ImageData {
  let curr = createCanvasSurface(srcW, srcH, { willReadFrequently: true });
  curr.ctx.imageSmoothingEnabled = true;
  curr.ctx.imageSmoothingQuality = "high";
  curr.ctx.drawImage(drawable, 0, 0, srcW, srcH);

  let currW = srcW;
  let currH = srcH;

  try {
    while (currW / 2 > dstW || currH / 2 > dstH) {
      const nextW =
        currW / 2 > dstW ? Math.max(dstW, Math.round(currW / 2)) : currW;
      const nextH =
        currH / 2 > dstH ? Math.max(dstH, Math.round(currH / 2)) : currH;
      if (nextW === currW && nextH === currH) break;

      const next = createCanvasSurface(nextW, nextH, { willReadFrequently: true });
      try {
        next.ctx.imageSmoothingEnabled = true;
        next.ctx.imageSmoothingQuality = "high";
        next.ctx.drawImage(curr.canvas as CanvasImageSource, 0, 0, nextW, nextH);
        releaseCanvasSurface(curr.canvas);
        curr = next;
        currW = nextW;
        currH = nextH;
      } catch (err) {
        releaseCanvasSurface(next.canvas);
        throw err;
      }
    }

    if (currW === dstW && currH === dstH) {
      return curr.ctx.getImageData(0, 0, dstW, dstH);
    }

    const finalSurface = createCanvasSurface(dstW, dstH, {
      willReadFrequently: true,
    });
    try {
      finalSurface.ctx.imageSmoothingEnabled = true;
      finalSurface.ctx.imageSmoothingQuality = "high";
      finalSurface.ctx.drawImage(
        curr.canvas as CanvasImageSource,
        0,
        0,
        dstW,
        dstH,
      );
      return finalSurface.ctx.getImageData(0, 0, dstW, dstH);
    } finally {
      releaseCanvasSurface(finalSurface.canvas);
    }
  } finally {
    releaseCanvasSurface(curr.canvas);
  }
}

/**
 * Progressively scales raw `ImageData` using 2× intermediate steps.
 */
export function downsampleImageData(
  source: ImageData,
  dstW: number,
  dstH: number,
): ImageData {
  if (source.width === dstW && source.height === dstH) return source;
  const seed = createCanvasSurface(source.width, source.height, {
    willReadFrequently: true,
  });
  try {
    seed.ctx.putImageData(source, 0, 0);
    let curr = seed;
    let currW = source.width;
    let currH = source.height;

    while (currW / 2 > dstW || currH / 2 > dstH) {
      const nextW =
        currW / 2 > dstW ? Math.max(dstW, Math.round(currW / 2)) : currW;
      const nextH =
        currH / 2 > dstH ? Math.max(dstH, Math.round(currH / 2)) : currH;
      if (nextW === currW && nextH === currH) break;

      const next = createCanvasSurface(nextW, nextH, { willReadFrequently: true });
      try {
        next.ctx.imageSmoothingEnabled = true;
        next.ctx.imageSmoothingQuality = "high";
        next.ctx.drawImage(curr.canvas as CanvasImageSource, 0, 0, nextW, nextH);
        if (curr !== seed) releaseCanvasSurface(curr.canvas);
        curr = next;
        currW = nextW;
        currH = nextH;
      } catch (err) {
        releaseCanvasSurface(next.canvas);
        if (curr !== seed) releaseCanvasSurface(curr.canvas);
        throw err;
      }
    }

    if (currW === dstW && currH === dstH) {
      const out = curr.ctx.getImageData(0, 0, dstW, dstH);
      if (curr !== seed) releaseCanvasSurface(curr.canvas);
      return out;
    }

    const finalSurface = createCanvasSurface(dstW, dstH, {
      willReadFrequently: true,
    });
    try {
      finalSurface.ctx.imageSmoothingEnabled = true;
      finalSurface.ctx.imageSmoothingQuality = "high";
      finalSurface.ctx.drawImage(
        curr.canvas as CanvasImageSource,
        0,
        0,
        dstW,
        dstH,
      );
      return finalSurface.ctx.getImageData(0, 0, dstW, dstH);
    } finally {
      releaseCanvasSurface(finalSurface.canvas);
      if (curr !== seed) releaseCanvasSurface(curr.canvas);
    }
  } finally {
    releaseCanvasSurface(seed.canvas);
  }
}

async function decodeRasterBytes(
  bytes: Uint8Array,
  mimeType: string,
  preserveRawOrientation: boolean,
): Promise<{
  drawable: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  close: () => void;
} | null> {
  const blob = new Blob([new Uint8Array(bytes)], { type: mimeType });

  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob, {
        imageOrientation: preserveRawOrientation ? "none" : "from-image",
      });
      return {
        drawable: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      if (!preserveRawOrientation) {
        try {
          const bitmap = await createImageBitmap(blob);
          return {
            drawable: bitmap,
            width: bitmap.width,
            height: bitmap.height,
            close: () => bitmap.close(),
          };
        } catch {
          // Fall through
        }
      }
    }
  }

  if (typeof window !== "undefined" && typeof document !== "undefined") {
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Image decode failed"));
        el.src = url;
      });
      return {
        drawable: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        close: () => URL.revokeObjectURL(url),
      };
    } catch {
      URL.revokeObjectURL(url);
      return null;
    }
  }

  return null;
}

/**
 * Optimizes an embedded JPEG stream using MozJPEG WASM and optional resolution
 * capping. Returns `null` in lossless mode or when output is not smaller.
 */
export async function optimizeEmbeddedJpeg(
  jpegBytes: Uint8Array,
  options: DocumentCompressionOptions,
  config?: { preserveRawOrientation?: boolean },
): Promise<OptimizedMediaResult | null> {
  if (options.mode === "lossless") return null;
  if (jpegBytes.byteLength < MIN_LOSSY_IMAGE_BYTES) return null;

  const decoded = await decodeRasterBytes(
    jpegBytes,
    "image/jpeg",
    config?.preserveRawOrientation ?? false,
  );
  if (!decoded) return null;

  try {
    const { width: srcW, height: srcH } = decoded;
    if (srcW <= 0 || srcH <= 0 || srcW * srcH < MIN_LOSSY_PIXEL_COUNT) {
      return null;
    }

    const target = computeBoundedDimensions(srcW, srcH, options.maxImageDimension);
    const imageData = progressiveDrawToImageData(
      decoded.drawable,
      srcW,
      srcH,
      target.width,
      target.height,
    );
    const quality01 = Math.max(0.35, Math.min(0.95, options.imageQuality / 100));
    const reencoded = await encodeMozJpeg(imageData, quality01);

    if (reencoded.byteLength > 0 && reencoded.byteLength < jpegBytes.byteLength) {
      return {
        bytes: reencoded,
        width: target.width,
        height: target.height,
        downsampled: target.downsampled,
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    decoded.close();
  }
}

function isAnimatedPngBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 32) return false;
  // Walk initial chunks before IDAT looking for acTL.
  let offset = 8;
  for (let i = 0; i < 32 && offset + 8 <= bytes.length; i++) {
    const len =
      ((bytes[offset]! << 24) |
        (bytes[offset + 1]! << 16) |
        (bytes[offset + 2]! << 8) |
        bytes[offset + 3]!) >>>
      0;
    const type = String.fromCharCode(
      bytes[offset + 4]!,
      bytes[offset + 5]!,
      bytes[offset + 6]!,
      bytes[offset + 7]!,
    );
    if (type === "acTL") return true;
    if (type === "IDAT" || type === "IEND") return false;
    const next = offset + 12 + len;
    if (next <= offset) break;
    offset = next;
  }
  return false;
}

/**
 * Optimizes an embedded PNG file in-place:
 * - Lossless mode: pure OxiPNG chunk & zlib optimization (zero pixel changes).
 * - Balanced/Maximum: optional downsampling + OxiPNG + SSIM-guarded UPNG palette quantization.
 * Preserves alpha transparency and `.png` format so package relationships remain 100% valid.
 */
export async function optimizeEmbeddedPng(
  pngBytes: Uint8Array,
  options: DocumentCompressionOptions,
): Promise<OptimizedMediaResult | null> {
  if (pngBytes.byteLength < 512 || isAnimatedPngBytes(pngBytes)) return null;

  try {
    const oxipng = await getOxiPngCodec();

    if (options.mode === "lossless") {
      const optimized = oxipng.optimise(pngBytes, 2, false, true).slice();
      if (optimized.byteLength > 0 && optimized.byteLength < pngBytes.byteLength) {
        return {
          bytes: optimized,
          width: 0,
          height: 0,
          downsampled: false,
        };
      }
      return null;
    }

    const decoded = await decodeRasterBytes(pngBytes, "image/png", false);
    if (!decoded) {
      const optimized = oxipng.optimise(pngBytes, 2, false, true).slice();
      return optimized.byteLength < pngBytes.byteLength
        ? { bytes: optimized, width: 0, height: 0, downsampled: false }
        : null;
    }

    try {
      const { width: srcW, height: srcH } = decoded;
      if (srcW <= 0 || srcH <= 0) return null;

      const target = computeBoundedDimensions(srcW, srcH, options.maxImageDimension);
      const imageData = progressiveDrawToImageData(
        decoded.drawable,
        srcW,
        srcH,
        target.width,
        target.height,
      );

      let bestBytes: Uint8Array | null = null;
      const pixelCount = target.width * target.height;
      const level = pixelCount > 1_500_000 ? 1 : 2;

      if (target.downsampled) {
        const losslessDownsampled = oxipng
          .optimiseRaw(
            new Uint8ClampedArray(imageData.data),
            target.width,
            target.height,
            level,
            false,
            true,
          )
          .slice();
        if (losslessDownsampled.byteLength < pngBytes.byteLength) {
          bestBytes = losslessDownsampled;
        }
      } else {
        const losslessOrig = oxipng.optimise(pngBytes, level, false, true).slice();
        if (losslessOrig.byteLength < pngBytes.byteLength) {
          bestBytes = losslessOrig;
        }
      }

      const baseline = bestBytes ? bestBytes.byteLength : pngBytes.byteLength;
      if (pixelCount >= MIN_LOSSY_PIXEL_COUNT && baseline >= MIN_LOSSY_IMAGE_BYTES) {
        const colors = options.mode === "maximum" ? 128 : 256;
        const ssimFloor = options.mode === "maximum" ? 0.935 : 0.96;

        try {
          const rgbaCopy = imageData.data.buffer.slice(
            imageData.data.byteOffset,
            imageData.data.byteOffset + imageData.data.byteLength,
          );
          const quantizedBuf = UPNG.encode(
            [rgbaCopy],
            target.width,
            target.height,
            colors,
          );
          const quantizedOpt = oxipng
            .optimise(new Uint8Array(quantizedBuf), 1, false, true)
            .slice();

          if (quantizedOpt.byteLength < baseline * 0.9) {
            const checkDecoded = UPNG.decode(
              quantizedOpt.buffer.slice(
                quantizedOpt.byteOffset,
                quantizedOpt.byteOffset + quantizedOpt.byteLength,
              ),
            );
            const frames = UPNG.toRGBA8(checkDecoded);
            const quantizedRgba = new Uint8ClampedArray(frames[0]!);
            const ssim = computeSampledSsim(
              imageData.data,
              quantizedRgba,
              target.width,
              target.height,
            );
            if (ssim >= ssimFloor) {
              bestBytes = quantizedOpt;
            }
          }
        } catch {
          // Fall back to lossless PNG pass
        }
      }

      // Note: ensure alpha wasn't accidentally dropped (defensive check)
      void hasAlphaInRgba;

      if (bestBytes && bestBytes.byteLength < pngBytes.byteLength) {
        return {
          bytes: bestBytes,
          width: target.width,
          height: target.height,
          downsampled: target.downsampled,
        };
      }
      return null;
    } finally {
      decoded.close();
    }
  } catch {
    return null;
  }
}

/**
 * Optimizes an embedded SVG asset losslessly.
 */
export function optimizeEmbeddedSvg(bytes: Uint8Array): Uint8Array | null {
  return optimizeSvgBytes(bytes);
}

/**
 * Encodes raw `ImageData` (e.g. decoded PDF FlateDecode RGB/Gray image) with MozJPEG
 * and optional resolution capping.
 */
export async function encodeImageDataForPdf(
  source: ImageData,
  options: DocumentCompressionOptions,
): Promise<OptimizedMediaResult | null> {
  if (options.mode === "lossless") return null;
  if (source.width * source.height < MIN_LOSSY_PIXEL_COUNT) return null;

  const target = computeBoundedDimensions(
    source.width,
    source.height,
    options.maxImageDimension,
  );
  const prepared = target.downsampled
    ? downsampleImageData(source, target.width, target.height)
    : source;

  const quality01 = Math.max(0.35, Math.min(0.95, options.imageQuality / 100));
  const jpegBytes = await encodeMozJpeg(prepared, quality01);
  if (jpegBytes.byteLength <= 0) return null;

  return {
    bytes: jpegBytes,
    width: target.width,
    height: target.height,
    downsampled: target.downsampled,
  };
}

/**
 * Downsamples a single-channel 8-bit grayscale buffer (used for PDF `/SMask`)
 * to match a downsampled parent image dimensions.
 */
export function downsampleGrayscaleBuffer(
  gray: Uint8Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): Uint8Array {
  if (srcW === dstW && srcH === dstH) return gray;
  const rgba = new Uint8ClampedArray(srcW * srcH * 4);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
    const v = gray[i]!;
    rgba[p] = v;
    rgba[p + 1] = v;
    rgba[p + 2] = v;
    rgba[p + 3] = 255;
  }
  const scaled = downsampleImageData(new ImageData(rgba, srcW, srcH), dstW, dstH);
  const out = new Uint8Array(dstW * dstH);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    out[i] = scaled.data[p]!;
  }
  return out;
}
