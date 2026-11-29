import { loadImageElement } from "./loadImageElement";

export type CanvasSurface = OffscreenCanvas | HTMLCanvasElement;
export type Canvas2DContext =
  | OffscreenCanvasRenderingContext2D
  | CanvasRenderingContext2D;

/**
 * Scans an RGBA pixel buffer for any non-opaque pixel (alpha < 255).
 * Checks the entire buffer rather than a corner subset so centered or edge
 * transparency is never missed.
 */
export function hasAlphaInRgba(data: Uint8ClampedArray | Uint8Array): boolean {
  for (let i = 3; i < data.length; i += 4) {
    if (data[i]! < 255) return true;
  }
  return false;
}

/**
 * Checks whether a 2D canvas context contains any transparent pixel.
 */
export function hasAlphaChannel(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  width: number,
  height: number,
): boolean {
  if (width <= 0 || height <= 0) return false;
  try {
    const { data } = ctx.getImageData(0, 0, width, height);
    return hasAlphaInRgba(data);
  } catch {
    return false;
  }
}

/**
 * Promisified wrapper for `HTMLCanvasElement.toBlob`.
 */
export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error(`canvas.toBlob returned null for ${mime}`)),
      mime,
      quality,
    );
  });
}

/**
 * Creates a 2D canvas surface preferring `OffscreenCanvas` (works in both
 * Workers and main thread) with automatic `HTMLCanvasElement` fallback.
 */
export function createCanvasSurface(
  width: number,
  height: number,
  options?: { willReadFrequently?: boolean },
): { canvas: CanvasSurface; ctx: Canvas2DContext } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));

  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(safeW, safeH);
    const ctx = canvas.getContext("2d", options) as OffscreenCanvasRenderingContext2D | null;
    if (!ctx) throw new Error("Failed to create 2D OffscreenCanvas context");
    return { canvas, ctx };
  }

  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = safeW;
    canvas.height = safeH;
    const ctx = canvas.getContext("2d", options) as CanvasRenderingContext2D | null;
    if (!ctx) throw new Error("Failed to create 2D canvas context");
    return { canvas, ctx };
  }

  throw new Error("Canvas API is unavailable in this environment");
}

/**
 * Encodes either an `OffscreenCanvas` or `HTMLCanvasElement` to a `Blob`.
 */
export async function canvasSurfaceToBlob(
  canvas: CanvasSurface,
  mime: string,
  quality?: number,
): Promise<Blob> {
  if (typeof OffscreenCanvas !== "undefined" && canvas instanceof OffscreenCanvas) {
    return canvas.convertToBlob({ type: mime, quality });
  }
  return canvasToBlob(canvas as HTMLCanvasElement, mime, quality);
}

/**
 * Zeroes canvas dimensions to release backing GPU/CPU memory immediately.
 */
export function releaseCanvasSurface(canvas: CanvasSurface | null | undefined): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Decodes an image `Blob` / `File` into upright `ImageBitmap` (respecting EXIF
 * orientation) when supported, or falls back to an `HTMLImageElement` on main thread.
 * Callers are responsible for invoking `close()` on returned `ImageBitmap`s.
 */
export async function decodeImageDrawable(
  blob: Blob,
): Promise<{
  drawable: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  close: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob, {
        imageOrientation: "from-image",
      });
      return {
        drawable: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      try {
        const bitmap = await createImageBitmap(blob);
        return {
          drawable: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          close: () => bitmap.close(),
        };
      } catch {
        // Fall through to HTMLImageElement fallback (e.g., SVG without size in Worker)
      }
    }
  }

  if (typeof window !== "undefined") {
    const url = URL.createObjectURL(blob);
    try {
      const img = await loadImageElement(url);
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      return {
        drawable: img,
        width,
        height,
        close: () => {
          URL.revokeObjectURL(url);
        },
      };
    } catch (err) {
      URL.revokeObjectURL(url);
      throw err;
    }
  }

  throw new Error("Could not decode image in this environment");
}

/**
 * Composites RGBA `ImageData` onto a solid opaque background color (e.g. `#ffffff`)
 * and returns a flattened `ImageData` buffer.
 */
export function flattenImageDataBackground(
  imageData: ImageData,
  bgRgb: readonly [number, number, number] = [255, 255, 255],
): ImageData {
  const out = new Uint8ClampedArray(imageData.data.length);
  const src = imageData.data;
  const [br, bg, bb] = bgRgb;

  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3]! / 255;
    const inv = 1 - a;
    out[i] = Math.round(src[i]! * a + br * inv);
    out[i + 1] = Math.round(src[i + 1]! * a + bg * inv);
    out[i + 2] = Math.round(src[i + 2]! * a + bb * inv);
    out[i + 3] = 255;
  }

  return new ImageData(out, imageData.width, imageData.height);
}
