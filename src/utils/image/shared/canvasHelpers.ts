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
