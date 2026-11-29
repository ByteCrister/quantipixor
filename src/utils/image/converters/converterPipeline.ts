import {
  createCanvasSurface,
  decodeImageDrawable,
  flattenImageDataBackground,
  hasAlphaInRgba,
  releaseCanvasSurface,
} from "@/utils/image/shared/canvasHelpers";
import {
  encodeAvifUniversal,
  encodeLibWebp,
  encodeLosslessPng,
  encodeMozJpeg,
} from "@/utils/image/shared/wasmCodecs";
import { imageDataToBmpBlob } from "./imageDataToBmpBlob";

export type ConverterOutputMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/avif"
  | "image/bmp";

export type MatteColorOption = "white" | "black";

export interface ConvertOptions {
  targetMime: ConverterOutputMime;
  quality?: number;
  matteColor?: MatteColorOption;
}

export interface ConvertOutcome {
  buffer: ArrayBuffer;
  mime: ConverterOutputMime;
  width: number;
  height: number;
  hadAlpha: boolean;
  strategy: string;
}

const MATTE_RGB: Record<MatteColorOption, readonly [number, number, number]> = {
  white: [255, 255, 255],
  black: [0, 0, 0],
};

/**
 * Decodes a raster `File` into upright sRGB `ImageData` (respecting EXIF orientation).
 * Works inside Web Workers when `createImageBitmap` + `OffscreenCanvas` are available.
 */
export async function decodeRasterFileToImageData(file: Blob): Promise<ImageData> {
  const { drawable, width, height, close } = await decodeImageDrawable(file);
  try {
    if (width <= 0 || height <= 0) {
      throw new Error("Image has invalid dimensions.");
    }
    const { canvas, ctx } = createCanvasSurface(width, height, {
      willReadFrequently: true,
    });
    try {
      ctx.drawImage(drawable, 0, 0, width, height);
      return ctx.getImageData(0, 0, width, height);
    } finally {
      releaseCanvasSurface(canvas);
    }
  } finally {
    close();
  }
}

/**
 * Encodes decoded `ImageData` into the requested output format using format-specific
 * codecs (MozJPEG, OxiPNG, libwebp, AVIF, or 24-bit BMP) with alpha compositing
 * for opaque formats.
 */
export async function encodeImageDataToFormat(
  imageData: ImageData,
  options: ConvertOptions,
): Promise<ConvertOutcome> {
  const quality = Math.max(0.1, Math.min(1, options.quality ?? 0.92));
  const matte = options.matteColor ?? "white";
  const hadAlpha = hasAlphaInRgba(imageData.data);
  const needsFlatten =
    hadAlpha &&
    (options.targetMime === "image/jpeg" || options.targetMime === "image/bmp");

  const workingData = needsFlatten
    ? flattenImageDataBackground(imageData, MATTE_RGB[matte])
    : imageData;

  if (options.targetMime === "image/bmp") {
    const bmpBlob = imageDataToBmpBlob(workingData);
    return {
      buffer: await bmpBlob.arrayBuffer(),
      mime: "image/bmp",
      width: imageData.width,
      height: imageData.height,
      hadAlpha,
      strategy: "bmp-24bit",
    };
  }

  let bytes: Uint8Array;
  let strategy: string;

  switch (options.targetMime) {
    case "image/jpeg":
      bytes = await encodeMozJpeg(workingData, quality);
      strategy = "mozjpeg";
      break;
    case "image/png":
      bytes = await encodeLosslessPng(workingData);
      strategy = "oxipng";
      break;
    case "image/webp":
      bytes = await encodeLibWebp(workingData, quality, {
        lossless: quality >= 0.99,
        hasAlpha: hadAlpha,
      });
      strategy = quality >= 0.99 ? "libwebp-lossless" : "libwebp";
      break;
    case "image/avif":
      bytes = await encodeAvifUniversal(workingData, quality, hadAlpha);
      strategy = "avif";
      break;
  }

  return {
    buffer: bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer,
    mime: options.targetMime,
    width: imageData.width,
    height: imageData.height,
    hadAlpha,
    strategy,
  };
}
