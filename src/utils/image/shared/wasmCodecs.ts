import { canvasSurfaceToBlob, createCanvasSurface, releaseCanvasSurface } from "./canvasHelpers";

type JpegEncodeFn = (
  data: ImageData,
  options?: Record<string, unknown>,
) => Promise<ArrayBuffer>;

type WebpEncodeFn = (
  data: ImageData,
  options?: Record<string, unknown>,
) => Promise<ArrayBuffer>;

export interface OxiPngCodec {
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
}

type AvifEncodeFn = (
  data: BufferSource,
  width: number,
  height: number,
  options: Record<string, unknown>,
) => Uint8Array | null;

let jpegEncodePromise: Promise<JpegEncodeFn> | null = null;
let webpEncodePromise: Promise<WebpEncodeFn> | null = null;
let oxipngPromise: Promise<OxiPngCodec> | null = null;
let avifEncodePromise: Promise<AvifEncodeFn> | null = null;
let nativeAvifPromise: Promise<boolean> | null = null;

export async function getJpegEncoder(): Promise<JpegEncodeFn> {
  if (!jpegEncodePromise) {
    jpegEncodePromise = (async () => {
      const mod = await import("@jsquash/jpeg/encode");
      return mod.default as JpegEncodeFn;
    })();
  }
  return jpegEncodePromise;
}

export async function getWebpEncoder(): Promise<WebpEncodeFn> {
  if (!webpEncodePromise) {
    webpEncodePromise = (async () => {
      const mod = await import("@jsquash/webp/encode");
      return mod.default as WebpEncodeFn;
    })();
  }
  return webpEncodePromise;
}

export async function getOxiPngCodec(): Promise<OxiPngCodec> {
  if (!oxipngPromise) {
    oxipngPromise = (async () => {
      const mod = await import("@jsquash/oxipng/codec/pkg/squoosh_oxipng.js");
      await mod.default();
      return {
        optimise: mod.optimise,
        optimiseRaw: mod.optimise_raw,
      };
    })();
  }
  return oxipngPromise;
}

export async function getAvifEncoder(): Promise<AvifEncodeFn> {
  if (!avifEncodePromise) {
    avifEncodePromise = (async () => {
      const mod = await import("@jsquash/avif/codec/enc/avif_enc.js");
      const instance = await mod.default({ noInitialRun: true });
      return instance.encode as AvifEncodeFn;
    })();
  }
  return avifEncodePromise;
}

export async function canvasEncodeImageData(
  imageData: ImageData,
  mime: string,
  quality?: number,
): Promise<Uint8Array | null> {
  try {
    const { canvas, ctx } = createCanvasSurface(
      imageData.width,
      imageData.height,
    );
    try {
      ctx.putImageData(imageData, 0, 0);
      const blob = await canvasSurfaceToBlob(canvas, mime, quality);
      if (!blob || blob.size === 0 || blob.type !== mime) {
        return null;
      }
      return new Uint8Array(await blob.arrayBuffer());
    } finally {
      releaseCanvasSurface(canvas);
    }
  } catch {
    return null;
  }
}

export async function supportsNativeAvif(): Promise<boolean> {
  if (!nativeAvifPromise) {
    nativeAvifPromise = (async () => {
      try {
        const probe = new ImageData(2, 2);
        const bytes = await canvasEncodeImageData(probe, "image/avif", 0.7);
        return bytes !== null && bytes.byteLength > 0;
      } catch {
        return false;
      }
    })();
  }
  return nativeAvifPromise;
}

/**
 * Encodes `ImageData` with MozJPEG WASM (progressive, trellis quantization),
 * falling back to browser Canvas JPEG encoding if WASM fails.
 */
export async function encodeMozJpeg(
  imageData: ImageData,
  quality01: number,
): Promise<Uint8Array> {
  const q = Math.max(10, Math.min(100, Math.round(quality01 * 100)));
  const pixelCount = imageData.width * imageData.height;
  const highChroma = q >= 86;

  try {
    const encode = await getJpegEncoder();
    const encoded = await encode(imageData, {
      quality: q,
      progressive: true,
      optimize_coding: true,
      quant_table: 3,
      trellis_multipass: pixelCount <= 4_000_000,
      trellis_opt_zero: true,
      trellis_opt_table: true,
      auto_subsample: !highChroma,
      chroma_subsample: highChroma ? 1 : 2,
    });
    return new Uint8Array(encoded).slice();
  } catch {
    const fallback = await canvasEncodeImageData(
      imageData,
      "image/jpeg",
      q / 100,
    );
    if (!fallback) throw new Error("JPEG encoding failed");
    return fallback;
  }
}

/**
 * Encodes `ImageData` with libwebp WASM (Sharp YUV + alpha support),
 * falling back to browser Canvas WebP encoding if WASM fails.
 */
export async function encodeLibWebp(
  imageData: ImageData,
  quality01: number,
  options?: { lossless?: boolean; hasAlpha?: boolean },
): Promise<Uint8Array> {
  const q = Math.max(10, Math.min(100, Math.round(quality01 * 100)));
  const pixelCount = imageData.width * imageData.height;

  try {
    const encode = await getWebpEncoder();
    const encoded = await encode(imageData, {
      lossless: options?.lossless ? 1 : 0,
      quality: q,
      method: pixelCount > 4_000_000 ? 3 : 4,
      use_sharp_yuv: 1,
      pass: pixelCount <= 2_500_000 ? 2 : 1,
      alpha_compression: 1,
      alpha_filtering: 1,
      alpha_quality: options?.hasAlpha ? Math.max(90, q) : 100,
      exact: 0,
    });
    return new Uint8Array(encoded).slice();
  } catch {
    const fallback = await canvasEncodeImageData(
      imageData,
      "image/webp",
      q / 100,
    );
    if (!fallback) throw new Error("WebP encoding failed");
    return fallback;
  }
}

/**
 * Lossless PNG encoding using `@jsquash/oxipng`, falling back to Canvas PNG.
 */
export async function encodeLosslessPng(
  imageData: ImageData,
): Promise<Uint8Array> {
  const pixelCount = imageData.width * imageData.height;
  const level = pixelCount > 1_500_000 ? 1 : 2;
  try {
    const oxipng = await getOxiPngCodec();
    return oxipng
      .optimiseRaw(
        new Uint8ClampedArray(imageData.data),
        imageData.width,
        imageData.height,
        level,
        false,
        true,
      )
      .slice();
  } catch {
    const fallback = await canvasEncodeImageData(imageData, "image/png");
    if (!fallback) throw new Error("PNG encoding failed");
    return fallback;
  }
}

/**
 * Encodes AVIF using native Canvas encoder when supported, falling back to
 * single-threaded `@jsquash/avif` WASM so AVIF works across all browsers.
 */
export async function encodeAvifUniversal(
  imageData: ImageData,
  quality01: number,
  hasAlpha: boolean,
): Promise<Uint8Array> {
  const clamped = Math.max(0.1, Math.min(1, quality01));
  if (await supportsNativeAvif()) {
    const nativeBytes = await canvasEncodeImageData(
      imageData,
      "image/avif",
      clamped,
    );
    if (nativeBytes) return nativeBytes;
  }

  const encode = await getAvifEncoder();
  const avifQuality = Math.max(20, Math.min(90, Math.round(clamped * 85)));
  const encoded = encode(
    new Uint8Array(
      imageData.data.buffer,
      imageData.data.byteOffset,
      imageData.data.byteLength,
    ),
    imageData.width,
    imageData.height,
    {
      quality: avifQuality,
      qualityAlpha: hasAlpha ? Math.max(65, avifQuality) : -1,
      denoiseLevel: 0,
      tileColsLog2: 0,
      tileRowsLog2: 0,
      speed: 7,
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
  return new Uint8Array(encoded).slice();
}
