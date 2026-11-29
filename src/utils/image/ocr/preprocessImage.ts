import {
  canvasSurfaceToBlob,
  createCanvasSurface,
  decodeImageDrawable,
  releaseCanvasSurface,
} from "@/utils/image/shared/canvasHelpers";

export interface OcrPreprocessOptions {
  enhanceScan?: boolean;
  autoDeskew?: boolean;
}

export interface PreprocessedOcrImage {
  blob: Blob;
  width: number;
  height: number;
  skewAngleDeg: number;
}

const MIN_TARGET_SIDE = 1200;
const MAX_TARGET_SIDE = 2400;

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Estimates skew angle (in degrees between -8° and +8°) via horizontal
 * projection-profile variance on a downsampled thresholded grayscale image.
 */
function estimateSkewAngle(
  gray: Uint8Array,
  width: number,
  height: number,
): number {
  const maxDim = 320;
  const scale = Math.min(1, maxDim / Math.max(width, height));
  const sw = Math.max(24, Math.round(width * scale));
  const sh = Math.max(24, Math.round(height * scale));

  // Downsample + compute mean luminance
  const small = new Uint8Array(sw * sh);
  let sum = 0;
  for (let y = 0; y < sh; y++) {
    const sy = Math.min(height - 1, Math.floor((y / sh) * height));
    for (let x = 0; x < sw; x++) {
      const sx = Math.min(width - 1, Math.floor((x / sw) * width));
      const val = gray[sy * width + sx]!;
      small[y * sw + x] = val;
      sum += val;
    }
  }
  const threshold = sum / small.length - 12;

  const scoreAngle = (deg: number): number => {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const cx = sw / 2;
    const cy = sh / 2;
    const rows = new Float64Array(sh);

    for (let y = 0; y < sh; y++) {
      const dy = y - cy;
      for (let x = 0; x < sw; x++) {
        if (small[y * sw + x]! >= threshold) continue;
        const ry = Math.round((x - cx) * sin + dy * cos + cy);
        if (ry >= 0 && ry < sh) {
          rows[ry]! += 1;
        }
      }
    }

    let mean = 0;
    for (let i = 0; i < sh; i++) mean += rows[i]!;
    mean /= sh;

    let variance = 0;
    for (let i = 0; i < sh; i++) {
      const diff = rows[i]! - mean;
      variance += diff * diff;
    }
    return variance;
  };

  const zeroScore = scoreAngle(0);
  if (zeroScore <= 0) return 0;

  let bestAngle = 0;
  let bestScore = zeroScore;

  // Coarse 1° sweep
  for (let deg = -8; deg <= 8; deg += 1) {
    if (deg === 0) continue;
    const s = scoreAngle(deg);
    if (s > bestScore) {
      bestScore = s;
      bestAngle = deg;
    }
  }

  // Fine 0.5° refinement around best candidate
  for (const delta of [-0.5, 0.5]) {
    const deg = bestAngle + delta;
    if (deg >= -8 && deg <= 8) {
      const s = scoreAngle(deg);
      if (s > bestScore) {
        bestScore = s;
        bestAngle = deg;
      }
    }
  }

  // Only deskew when variance improvement is clear (>= 7%) and tilt >= 0.8°
  if (Math.abs(bestAngle) < 0.8 || bestScore < zeroScore * 1.07) {
    return 0;
  }

  return bestAngle;
}

/**
 * Applies EXIF orientation, resolution normalization, percentile contrast
 * stretching, subtle sharpening, and conservative deskewing for higher OCR accuracy.
 */
export async function preprocessImageForOcr(
  file: File,
  options: OcrPreprocessOptions = {},
): Promise<PreprocessedOcrImage> {
  const enhanceScan = options.enhanceScan ?? true;
  const autoDeskew = options.autoDeskew ?? true;

  const { drawable, width: srcW, height: srcH, close } =
    await decodeImageDrawable(file);

  try {
    const longest = Math.max(srcW, srcH);
    let targetW = srcW;
    let targetH = srcH;

    if (longest < MIN_TARGET_SIDE && longest > 0) {
      const scale = Math.min(2, MIN_TARGET_SIDE / longest);
      targetW = Math.round(srcW * scale);
      targetH = Math.round(srcH * scale);
    } else if (longest > MAX_TARGET_SIDE) {
      const scale = MAX_TARGET_SIDE / longest;
      targetW = Math.round(srcW * scale);
      targetH = Math.round(srcH * scale);
    }

    const { canvas, ctx } = createCanvasSurface(targetW, targetH, {
      willReadFrequently: true,
    });

    try {
      // Composite onto white paper background in case source has transparent alpha
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(drawable, 0, 0, targetW, targetH);

      if (!enhanceScan) {
        const blob = await canvasSurfaceToBlob(canvas, "image/png");
        return { blob, width: targetW, height: targetH, skewAngleDeg: 0 };
      }

      const imageData = ctx.getImageData(0, 0, targetW, targetH);
      const pixels = imageData.data;
      const totalPixels = targetW * targetH;
      const gray = new Uint8Array(totalPixels);
      const hist = new Uint32Array(256);

      // 1. Grayscale conversion + histogram
      for (let p = 0, i = 0; p < totalPixels; p++, i += 4) {
        const lum = clampByte(
          0.299 * pixels[i]! + 0.587 * pixels[i + 1]! + 0.114 * pixels[i + 2]!,
        );
        gray[p] = lum;
        hist[lum]! += 1;
      }

      // 2. Percentile black/white point contrast stretch (1st .. 99th percentile)
      const lowTarget = Math.floor(totalPixels * 0.01);
      const highTarget = Math.floor(totalPixels * 0.99);
      let acc = 0;
      let blackPoint = 0;
      let whitePoint = 255;

      for (let v = 0; v < 256; v++) {
        acc += hist[v]!;
        if (acc >= lowTarget) {
          blackPoint = v;
          break;
        }
      }
      acc = 0;
      for (let v = 255; v >= 0; v--) {
        acc += hist[v]!;
        if (totalPixels - acc <= highTarget) {
          whitePoint = v;
          break;
        }
      }

      const range = Math.max(24, whitePoint - blackPoint);
      const stretched = new Uint8Array(totalPixels);
      for (let p = 0; p < totalPixels; p++) {
        const normalized = ((gray[p]! - blackPoint) * 255) / range;
        stretched[p] = clampByte(normalized);
      }

      // 3. Mild unsharp contrast boost for crisp character edges
      const sharpStrength = 0.25;
      const centerW = 1 + 4 * sharpStrength;
      for (let y = 0; y < targetH; y++) {
        for (let x = 0; x < targetW; x++) {
          const p = y * targetW + x;
          let lum = stretched[p]!;
          if (x > 0 && x < targetW - 1 && y > 0 && y < targetH - 1) {
            lum = clampByte(
              lum * centerW -
                (stretched[p - targetW]! +
                  stretched[p + targetW]! +
                  stretched[p - 1]! +
                  stretched[p + 1]!) *
                  sharpStrength,
            );
          }
          const idx = p * 4;
          pixels[idx] = lum;
          pixels[idx + 1] = lum;
          pixels[idx + 2] = lum;
          pixels[idx + 3] = 255;
        }
      }

      ctx.putImageData(imageData, 0, 0);

      // 4. Conservative skew correction
      const skewAngle = autoDeskew
        ? estimateSkewAngle(stretched, targetW, targetH)
        : 0;

      if (skewAngle !== 0) {
        const rot = createCanvasSurface(targetW, targetH);
        try {
          rot.ctx.fillStyle = "#ffffff";
          rot.ctx.fillRect(0, 0, targetW, targetH);
          rot.ctx.translate(targetW / 2, targetH / 2);
          rot.ctx.rotate((-skewAngle * Math.PI) / 180);
          rot.ctx.drawImage(
            canvas as CanvasImageSource,
            -targetW / 2,
            -targetH / 2,
          );
          const blob = await canvasSurfaceToBlob(rot.canvas, "image/png");
          return {
            blob,
            width: targetW,
            height: targetH,
            skewAngleDeg: skewAngle,
          };
        } finally {
          releaseCanvasSurface(rot.canvas);
        }
      }

      const blob = await canvasSurfaceToBlob(canvas, "image/png");
      return { blob, width: targetW, height: targetH, skewAngleDeg: 0 };
    } finally {
      releaseCanvasSurface(canvas);
    }
  } finally {
    close();
  }
}
