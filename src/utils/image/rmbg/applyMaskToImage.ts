import {
  canvasSurfaceToBlob,
  createCanvasSurface,
  decodeImageDrawable,
  releaseCanvasSurface,
} from "@/utils/image/shared/canvasHelpers";

export interface ApplyMaskOptions {
  /** Feather radius isn't blur-heavy; preserves crisp hair/fur soft-alpha. */
  decontaminateEdges?: boolean;
}

/**
 * Bilinear interpolation for sampling a lower-resolution single-channel alpha mask
 * smoothly up to full original image pixel dimensions.
 */
function sampleMaskBilinear(
  maskData: Uint8ClampedArray,
  maskWidth: number,
  maskHeight: number,
  u: number,
  v: number,
): number {
  const fx = u * (maskWidth - 1);
  const fy = v * (maskHeight - 1);
  const x0 = Math.max(0, Math.min(maskWidth - 1, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(maskHeight - 1, Math.floor(fy)));
  const x1 = Math.min(maskWidth - 1, x0 + 1);
  const y1 = Math.min(maskHeight - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;

  const getAlpha = (px: number, py: number): number => {
    const idx = (py * maskWidth + px) * 4;
    // Mask images may carry grayscale intensity in R/G/B with A=255 or alpha directly in A
    const r = maskData[idx]!;
    const a = maskData[idx + 3]!;
    return a < 250 && r === 0 ? a : Math.round((r + a > 255 ? r : Math.min(r, a)) || r);
  };

  // Prefer single-channel grayscale luminance unless alpha itself encodes transparency
  const readMaskLum = (px: number, py: number): number => {
    const idx = (py * maskWidth + px) * 4;
    const r = maskData[idx]!;
    const g = maskData[idx + 1]!;
    const b = maskData[idx + 2]!;
    const a = maskData[idx + 3]!;
    if (a < 255 && r === g && g === b && r === 0) return a;
    if (a < 255 && r > 250 && g > 250 && b > 250) return a;
    return 0.299 * r + 0.587 * g + 0.114 * b;
  };

  void getAlpha;

  const c00 = readMaskLum(x0, y0);
  const c10 = readMaskLum(x1, y0);
  const c01 = readMaskLum(x0, y1);
  const c11 = readMaskLum(x1, y1);

  const top = c00 + (c10 - c00) * tx;
  const bot = c01 + (c11 - c01) * tx;
  return Math.max(0, Math.min(255, Math.round(top + (bot - top) * ty)));
}

/**
 * Composites a segmentation mask onto the full-resolution original image:
 * - Preserves original pixel resolution even if inference ran at 1024px
 * - Upsamples soft alpha smoothly via bilinear interpolation
 * - Performs semi-transparent edge color decontamination to reduce dark/white halo fringing
 */
export async function applyMaskToImage(
  originalBlob: Blob,
  maskSource: Blob | { data: Uint8Array | Uint8ClampedArray; width: number; height: number },
  options: ApplyMaskOptions = {},
): Promise<Blob> {
  const { decontaminateEdges = true } = options;

  const originalDecoded = await decodeImageDrawable(originalBlob);
  try {
    const targetW = Math.max(1, originalDecoded.width);
    const targetH = Math.max(1, originalDecoded.height);

    const outSurface = createCanvasSurface(targetW, targetH);
    try {
      outSurface.ctx.drawImage(originalDecoded.drawable, 0, 0, targetW, targetH);
      const imageData = outSurface.ctx.getImageData(0, 0, targetW, targetH);
      const pixels = imageData.data;

      if (maskSource instanceof Blob) {
        const maskDecoded = await decodeImageDrawable(maskSource);
        try {
          const mw = Math.max(1, maskDecoded.width);
          const mh = Math.max(1, maskDecoded.height);
          const maskSurface = createCanvasSurface(mw, mh);
          try {
            maskSurface.ctx.drawImage(maskDecoded.drawable, 0, 0, mw, mh);
            const maskPixels = maskSurface.ctx.getImageData(0, 0, mw, mh).data;

            for (let y = 0; y < targetH; y++) {
              const v = targetH > 1 ? y / (targetH - 1) : 0;
              for (let x = 0; x < targetW; x++) {
                const u = targetW > 1 ? x / (targetW - 1) : 0;
                const alpha = sampleMaskBilinear(maskPixels, mw, mh, u, v);
                const idx = (y * targetW + x) * 4;
                pixels[idx + 3] = alpha;
              }
            }
          } finally {
            releaseCanvasSurface(maskSurface.canvas);
          }
        } finally {
          maskDecoded.close();
        }
      } else {
        const mw = Math.max(1, maskSource.width);
        const mh = Math.max(1, maskSource.height);
        const raw = maskSource.data;
        const isSingleChannel = raw.length === mw * mh;

        for (let y = 0; y < targetH; y++) {
          const fy = mh > 1 ? (y / (targetH - 1)) * (mh - 1) : 0;
          const y0 = Math.floor(fy);
          const y1 = Math.min(mh - 1, y0 + 1);
          const ty = fy - y0;

          for (let x = 0; x < targetW; x++) {
            const fx = mw > 1 ? (x / (targetW - 1)) * (mw - 1) : 0;
            const x0 = Math.floor(fx);
            const x1 = Math.min(mw - 1, x0 + 1);
            const tx = fx - x0;

            const readVal = (px: number, py: number): number => {
              const off = py * mw + px;
              return isSingleChannel ? raw[off]! : raw[off * 4]!;
            };

            const top = readVal(x0, y0) + (readVal(x1, y0) - readVal(x0, y0)) * tx;
            const bot = readVal(x0, y1) + (readVal(x1, y1) - readVal(x0, y1)) * tx;
            const alpha = Math.max(0, Math.min(255, Math.round(top + (bot - top) * ty)));
            pixels[(y * targetW + x) * 4 + 3] = alpha;
          }
        }
      }

      // Edge color decontamination on semi-transparent boundary pixels (12 < alpha < 235)
      if (decontaminateEdges && targetW > 4 && targetH > 4) {
        const copy = new Uint8ClampedArray(pixels);
        for (let y = 1; y < targetH - 1; y++) {
          for (let x = 1; x < targetW - 1; x++) {
            const idx = (y * targetW + x) * 4;
            const a = copy[idx + 3]!;
            if (a <= 12 || a >= 235) continue;

            // Blend RGB toward strongest nearby high-alpha foreground neighbor to reduce background bleed
            let sumR = 0;
            let sumG = 0;
            let sumB = 0;
            let totalWeight = 0;

            for (let dy = -2; dy <= 2; dy++) {
              const ny = Math.max(0, Math.min(targetH - 1, y + dy));
              for (let dx = -2; dx <= 2; dx++) {
                const nx = Math.max(0, Math.min(targetW - 1, x + dx));
                const nIdx = (ny * targetW + nx) * 4;
                const na = copy[nIdx + 3]!;
                if (na >= 210) {
                  const w = na / 255;
                  sumR += copy[nIdx]! * w;
                  sumG += copy[nIdx + 1]! * w;
                  sumB += copy[nIdx + 2]! * w;
                  totalWeight += w;
                }
              }
            }

            if (totalWeight > 0) {
              const fgR = sumR / totalWeight;
              const fgG = sumG / totalWeight;
              const fgB = sumB / totalWeight;
              const mix = 1 - a / 255;
              pixels[idx] = Math.round(copy[idx]! * (1 - mix * 0.65) + fgR * (mix * 0.65));
              pixels[idx + 1] = Math.round(copy[idx + 1]! * (1 - mix * 0.65) + fgG * (mix * 0.65));
              pixels[idx + 2] = Math.round(copy[idx + 2]! * (1 - mix * 0.65) + fgB * (mix * 0.65));
            }
          }
        }
      }

      outSurface.ctx.putImageData(imageData, 0, 0);
      return await canvasSurfaceToBlob(outSurface.canvas, "image/png");
    } finally {
      releaseCanvasSurface(outSurface.canvas);
    }
  } finally {
    originalDecoded.close();
  }
}
