import UPNG from "upng-js";
import { hasAlphaInRgba } from "@/utils/image/shared/canvasHelpers";
import { inspectImageBinary } from "./inspectImageBinary";
import { optimizeSvgBytes } from "./optimizeSvg";
import { computeSampledSsim } from "./qualityMetrics";

export interface CompressionCandidate {
  bytes: Uint8Array;
  mime: string;
}

export interface CompressionOutcome {
  buffer: ArrayBuffer;
  mime: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  strategy: string;
}

// ── Quality Mapping Curves ───────────────────────────────────────────────────
// User slider is 0.20 .. 0.80 (default 0.70). Map each codec into its perceptual sweet spot:
// - MozJPEG 44..82 (0.70 -> 72: ~20% smaller than browser Canvas at equal/higher PSNR)
// - libwebp 46..84 (0.70 -> 78: crisp YUV + edge preservation)
// - AVIF    42..76 (0.70 -> 70)

function mapMozJpegQuality(quality: number): number {
  const t = Math.max(0, Math.min(1, (quality - 0.2) / 0.6));
  return Math.round(44 + t * 38);
}

function mapWebpQuality(quality: number): number {
  const t = Math.max(0, Math.min(1, (quality - 0.2) / 0.6));
  return Math.round(46 + t * 38);
}

function mapAvifQuality(quality: number): number {
  const t = Math.max(0, Math.min(1, (quality - 0.2) / 0.6));
  return Math.round(42 + t * 34);
}

// ── Lazy Codec Loaders (single-threaded WASM inside worker pool) ──────────────

let jpegEncodePromise:
  | Promise<(data: ImageData, options?: Record<string, unknown>) => Promise<ArrayBuffer>>
  | null = null;
let webpEncodePromise:
  | Promise<(data: ImageData, options?: Record<string, unknown>) => Promise<ArrayBuffer>>
  | null = null;
let oxipngPromise:
  | Promise<{
      optimise: (
        data: Uint8Array,
        level: number,
        interlace: boolean,
        optimizeAlpha: boolean,
      ) => Uint8Array;
      optimiseRaw: (
        data: Uint8ClampedArray,
        width: number,
        height: number,
        level: number,
        interlace: boolean,
        optimizeAlpha: boolean,
      ) => Uint8Array;
    }>
  | null = null;
let avifEncodePromise:
  | Promise<
      (
        data: BufferSource,
        width: number,
        height: number,
        options: Record<string, unknown>,
      ) => Uint8Array | null
    >
  | null = null;

async function getJpegEncoder() {
  if (!jpegEncodePromise) {
    jpegEncodePromise = (async () => {
      const mod = await import("@jsquash/jpeg/encode");
      return mod.default as (
        data: ImageData,
        options?: Record<string, unknown>,
      ) => Promise<ArrayBuffer>;
    })();
  }
  return jpegEncodePromise;
}

async function getWebpEncoder() {
  if (!webpEncodePromise) {
    webpEncodePromise = (async () => {
      const mod = await import("@jsquash/webp/encode");
      return mod.default as (
        data: ImageData,
        options?: Record<string, unknown>,
      ) => Promise<ArrayBuffer>;
    })();
  }
  return webpEncodePromise;
}

async function getOxiPng() {
  if (!oxipngPromise) {
    oxipngPromise = (async () => {
      const oxipngMod = await import(
        "@jsquash/oxipng/codec/pkg/squoosh_oxipng.js"
      );
      await oxipngMod.default();
      return {
        optimise: oxipngMod.optimise,
        optimiseRaw: oxipngMod.optimise_raw,
      };
    })();
  }
  return oxipngPromise;
}

async function getAvifEncoder() {
  if (!avifEncodePromise) {
    avifEncodePromise = (async () => {
      const avifMod = await import("@jsquash/avif/codec/enc/avif_enc.js");
      const instance = await avifMod.default({ noInitialRun: true });
      return instance.encode;
    })();
  }
  return avifEncodePromise;
}

// ── Native OffscreenCanvas Helpers ───────────────────────────────────────────

let nativeAvifSupported: boolean | null = null;

async function canvasEncodeBlob(
  imageData: ImageData,
  mime: string,
  quality?: number,
): Promise<Uint8Array | null> {
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(imageData.width, imageData.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.putImageData(imageData, 0, 0);
    const blob = await canvas.convertToBlob({ type: mime, quality });
    canvas.width = 0;
    canvas.height = 0;
    if (!blob || blob.type !== mime) return null;
    return new Uint8Array(await blob.arrayBuffer());
  }

  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.putImageData(imageData, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), mime, quality),
    );
    canvas.width = 0;
    canvas.height = 0;
    if (!blob || blob.type !== mime) return null;
    return new Uint8Array(await blob.arrayBuffer());
  }

  return null;
}

async function supportsNativeAvifEncode(): Promise<boolean> {
  if (nativeAvifSupported !== null) return nativeAvifSupported;
  try {
    const probe = new ImageData(2, 2);
    const encoded = await canvasEncodeBlob(probe, "image/avif", 0.7);
    nativeAvifSupported = encoded !== null && encoded.byteLength > 0;
  } catch {
    nativeAvifSupported = false;
  }
  return nativeAvifSupported;
}

/**
 * Decodes any browser-supported image File into upright sRGB ImageData,
 * respecting EXIF orientation (`imageOrientation: "from-image"`).
 */
async function decodeFileToImageData(
  file: File,
  canonicalMime: string,
): Promise<ImageData> {
  if (typeof createImageBitmap === "function") {
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
    } catch (firstErr) {
      // Fallback for browsers that reject options object on certain types
      try {
        bitmap = await createImageBitmap(file);
      } catch {
        const formatLabel =
          canonicalMime.split("/")[1]?.toUpperCase() || "this";
        throw new Error(
          `Cannot decode ${formatLabel} image “${file.name}” in this browser.`,
          { cause: firstErr },
        );
      }
    }

    try {
      const width = bitmap.width;
      const height = bitmap.height;
      if (width <= 0 || height <= 0) {
        throw new Error(`Invalid image dimensions for “${file.name}”.`);
      }

      if (typeof OffscreenCanvas !== "undefined") {
        const canvas = new OffscreenCanvas(width, height);
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("Failed to create 2D OffscreenCanvas context");
        ctx.drawImage(bitmap, 0, 0);
        const imageData = ctx.getImageData(0, 0, width, height);
        canvas.width = 0;
        canvas.height = 0;
        return imageData;
      }

      if (typeof document !== "undefined") {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("Failed to create 2D canvas context");
        ctx.drawImage(bitmap, 0, 0);
        const imageData = ctx.getImageData(0, 0, width, height);
        canvas.width = 0;
        canvas.height = 0;
        return imageData;
      }

      throw new Error("No Canvas implementation available for decoding");
    } finally {
      bitmap.close();
    }
  }

  // Fallback for environments lacking createImageBitmap (main-thread DOM only)
  if (typeof document !== "undefined" && typeof window !== "undefined") {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () =>
          reject(new Error(`Failed to decode image: ${file.name}`));
        el.src = url;
      });
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Failed to get 2D canvas context");
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, width, height);
      canvas.width = 0;
      canvas.height = 0;
      return imageData;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  throw new Error("Image decoding is unavailable in this environment");
}

// ── Format-Specific Encoders ─────────────────────────────────────────────────

async function compressJpeg(
  imageData: ImageData,
  quality: number,
): Promise<CompressionCandidate> {
  const pixelCount = imageData.width * imageData.height;
  const mozQuality = mapMozJpegQuality(quality);

  try {
    const encodeJpeg = await getJpegEncoder();
    const highChroma = quality >= 0.78;
    const encoded = await encodeJpeg(imageData, {
      quality: mozQuality,
      progressive: true,
      optimize_coding: true,
      quant_table: 3,
      trellis_multipass: pixelCount <= 4_000_000,
      trellis_opt_zero: true,
      trellis_opt_table: true,
      auto_subsample: !highChroma,
      chroma_subsample: highChroma ? 1 : 2,
    });
    return {
      bytes: new Uint8Array(encoded).slice(),
      mime: "image/jpeg",
    };
  } catch {
    const fallback = await canvasEncodeBlob(imageData, "image/jpeg", quality);
    if (!fallback) throw new Error("JPEG encoding failed");
    return { bytes: fallback, mime: "image/jpeg" };
  }
}

async function compressPng(
  imageData: ImageData,
  quality: number,
  originalSize: number,
): Promise<CompressionCandidate> {
  const { width, height, data } = imageData;
  const pixelCount = width * height;
  const level = pixelCount > 1_500_000 ? 1 : 2;
  const oxipng = await getOxiPng();

  // 1. Lossless OxiPNG pass (SSIM = 1.0000)
  const losslessBytes = oxipng
    .optimiseRaw(new Uint8ClampedArray(data), width, height, level, false, true)
    .slice();

  // At high quality (>= 0.75), preserve exact lossless output.
  if (quality >= 0.75) {
    return { bytes: losslessBytes, mime: "image/png" };
  }

  // 2. Smart palette quantization (UPNG + OxiPNG) with perceptual SSIM guard
  const colorCount = quality >= 0.55 ? 256 : quality >= 0.35 ? 128 : 64;
  const ssimFloor = quality >= 0.65 ? 0.965 : quality >= 0.45 ? 0.945 : 0.91;

  try {
    const rgbaCopy = data.buffer.slice(
      data.byteOffset,
      data.byteOffset + data.byteLength,
    );
    const quantizedBuf = UPNG.encode([rgbaCopy], width, height, colorCount);
    const quantizedOptimized = oxipng
      .optimise(new Uint8Array(quantizedBuf), 1, false, true)
      .slice();

    const baselineSize = Math.min(losslessBytes.byteLength, originalSize);
    if (quantizedOptimized.byteLength < baselineSize * 0.88) {
      // Decode quantized PNG RGBA and verify structural fidelity before accepting
      const decoded = UPNG.decode(
        quantizedOptimized.buffer.slice(
          quantizedOptimized.byteOffset,
          quantizedOptimized.byteOffset + quantizedOptimized.byteLength,
        ),
      );
      const rgbaFrames = UPNG.toRGBA8(decoded);
      const quantizedRgba = new Uint8ClampedArray(rgbaFrames[0]!);
      const ssim = computeSampledSsim(data, quantizedRgba, width, height);

      if (ssim >= ssimFloor) {
        return { bytes: quantizedOptimized, mime: "image/png" };
      }
    }
  } catch {
    // If quantization fails for any edge-case PNG, return lossless OxiPNG safely.
  }

  return { bytes: losslessBytes, mime: "image/png" };
}

async function compressWebp(
  imageData: ImageData,
  quality: number,
  hasAlpha: boolean,
): Promise<CompressionCandidate> {
  const webpQuality = mapWebpQuality(quality);
  const pixelCount = imageData.width * imageData.height;

  try {
    const encodeWebp = await getWebpEncoder();
    const lossyBuf = await encodeWebp(imageData, {
      quality: webpQuality,
      method: pixelCount > 4_000_000 ? 3 : 4,
      use_sharp_yuv: 1,
      pass: pixelCount <= 2_500_000 ? 2 : 1,
      alpha_compression: 1,
      alpha_filtering: 1,
      alpha_quality: hasAlpha ? Math.max(85, Math.round(quality * 100)) : 100,
      exact: 0,
    });
    const lossyBytes = new Uint8Array(lossyBuf).slice();

    // For compact graphics/icons at high quality, check lossless WebP too.
    if (pixelCount <= 1_000_000 && quality >= 0.7) {
      const losslessBuf = await encodeWebp(imageData, {
        lossless: 1,
        quality: 75,
        method: 4,
        exact: 0,
      });
      const losslessBytes = new Uint8Array(losslessBuf).slice();
      if (losslessBytes.byteLength <= lossyBytes.byteLength * 1.05) {
        return { bytes: losslessBytes, mime: "image/webp" };
      }
    }

    return { bytes: lossyBytes, mime: "image/webp" };
  } catch {
    const fallback = await canvasEncodeBlob(imageData, "image/webp", quality);
    if (!fallback) throw new Error("WebP encoding failed");
    return { bytes: fallback, mime: "image/webp" };
  }
}

async function compressAvif(
  imageData: ImageData,
  quality: number,
  hasAlpha: boolean,
): Promise<CompressionCandidate> {
  if (await supportsNativeAvifEncode()) {
    const nativeBytes = await canvasEncodeBlob(imageData, "image/avif", quality);
    if (nativeBytes) {
      return { bytes: nativeBytes, mime: "image/avif" };
    }
  }

  const encodeAvif = await getAvifEncoder();
  const avifQuality = mapAvifQuality(quality);
  const encoded = encodeAvif(
    new Uint8Array(
      imageData.data.buffer,
      imageData.data.byteOffset,
      imageData.data.byteLength,
    ),
    imageData.width,
    imageData.height,
    {
      quality: avifQuality,
      qualityAlpha: hasAlpha ? Math.max(60, avifQuality) : -1,
      denoiseLevel: 0,
      tileColsLog2: 0,
      tileRowsLog2: 0,
      speed: 8,
      subsample: 1,
      chromaDeltaQ: false,
      sharpness: 0,
      tune: 0,
      enableSharpYUV: true,
      bitDepth: 8,
    },
  );
  if (!encoded) {
    throw new Error("AVIF encoding failed");
  }
  return { bytes: new Uint8Array(encoded).slice(), mime: "image/avif" };
}

function pickSmallest(
  candidates: CompressionCandidate[],
  maxBytes: number,
): CompressionCandidate | null {
  let best: CompressionCandidate | null = null;
  for (const c of candidates) {
    if (
      c.bytes.byteLength > 0 &&
      c.bytes.byteLength < maxBytes &&
      (best === null || c.bytes.byteLength < best.bytes.byteLength)
    ) {
      best = c;
    }
  }
  return best;
}

// ── Unified Pipeline Entrypoint ──────────────────────────────────────────────

/**
 * Compresses an image file using format-specific lossless/lossy optimization
 * while preserving animations, vector SVGs, transparency, EXIF orientation,
 * dimensions, and guaranteeing the output never exceeds original byte size.
 */
export async function runCompressionPipeline(
  file: File,
  quality: number,
): Promise<CompressionOutcome> {
  const info = await inspectImageBinary(file);
  const { canonicalMime, isAnimated } = info;

  const keepOriginal = async (
    strategy: string,
    width = 0,
    height = 0,
  ): Promise<CompressionOutcome> => {
    const buf = await file.arrayBuffer();
    return {
      buffer: buf,
      mime: canonicalMime,
      originalBytes: file.size,
      compressedBytes: file.size,
      width,
      height,
      strategy,
    };
  };

  // 1. Preserve animated images (GIF, APNG, animated WebP, animated AVIF) intact.
  if (isAnimated) {
    return keepOriginal(`preserve-animated-${info.animationKind ?? "image"}`);
  }

  // 2. Optimize SVG losslessly without rasterization.
  if (canonicalMime === "image/svg+xml") {
    const rawSvg = new Uint8Array(await file.arrayBuffer());
    const optimizedSvg = optimizeSvgBytes(rawSvg);
    if (optimizedSvg && optimizedSvg.byteLength < file.size) {
      return {
        buffer: optimizedSvg.buffer.slice(
          optimizedSvg.byteOffset,
          optimizedSvg.byteOffset + optimizedSvg.byteLength,
        ) as ArrayBuffer,
        mime: "image/svg+xml",
        originalBytes: file.size,
        compressedBytes: optimizedSvg.byteLength,
        width: 0,
        height: 0,
        strategy: "svg-lossless",
      };
    }
    return keepOriginal("svg-original");
  }

  // 3. Decode pixels upright (EXIF orientation applied) and check full-frame alpha.
  const imageData = await decodeFileToImageData(file, canonicalMime);
  const { width, height } = imageData;
  const isJpegSource = canonicalMime === "image/jpeg";
  const hasAlpha = isJpegSource ? false : hasAlphaInRgba(imageData.data);

  const candidates: CompressionCandidate[] = [];
  let strategy = "original";

  if (isJpegSource) {
    candidates.push(await compressJpeg(imageData, quality));
    strategy = "mozjpeg";
  } else if (canonicalMime === "image/png") {
    candidates.push(await compressPng(imageData, quality, file.size));
    strategy = quality >= 0.75 ? "oxipng-lossless" : "png-adaptive";
  } else if (canonicalMime === "image/webp") {
    candidates.push(await compressWebp(imageData, quality, hasAlpha));
    strategy = "libwebp";
  } else if (canonicalMime === "image/avif") {
    candidates.push(await compressAvif(imageData, quality, hasAlpha));
    strategy = "avif";
  } else if (canonicalMime === "image/gif") {
    // Static single-frame GIF -> lossless OxiPNG preserves palette & sharp edges cleanly
    candidates.push(await compressPng(imageData, Math.max(0.75, quality), file.size));
    strategy = "gif-static-oxipng";
  } else {
    // Uncompressed / legacy containers (BMP, ICO, CUR, TIFF, HEIC decoded by browser)
    if (hasAlpha) {
      const [pngCand, webpCand] = await Promise.all([
        compressPng(imageData, quality, file.size),
        compressWebp(imageData, quality, true),
      ]);
      candidates.push(pngCand, webpCand);
      strategy = "raster-alpha-best";
    } else {
      const tasks: Promise<CompressionCandidate>[] = [
        compressJpeg(imageData, quality),
        compressWebp(imageData, quality, false),
      ];
      if (width * height <= 512 * 512) {
        tasks.push(compressPng(imageData, quality, file.size));
      }
      candidates.push(...(await Promise.all(tasks)));
      strategy = "raster-opaque-best";
    }
  }

  const winner = pickSmallest(candidates, file.size);
  if (!winner) {
    return keepOriginal(`${strategy}-original-smaller`, width, height);
  }

  return {
    buffer: winner.bytes.buffer.slice(
      winner.bytes.byteOffset,
      winner.bytes.byteOffset + winner.bytes.byteLength,
    ) as ArrayBuffer,
    mime: winner.mime,
    originalBytes: file.size,
    compressedBytes: winner.bytes.byteLength,
    width,
    height,
    strategy,
  };
}
