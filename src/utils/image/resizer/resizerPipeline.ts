import { getEffectiveImageMime, MIME_TO_EXTENSION } from "@/const/image-extensions.const";
import {
  canvasSurfaceToBlob,
  createCanvasSurface,
  decodeImageDrawable,
  flattenImageDataBackground,
  hasAlphaInRgba,
  releaseCanvasSurface,
} from "@/utils/image/shared/canvasHelpers";
import { replaceFileExtension } from "@/utils/image/shared/filename";
import {
  encodeAvifUniversal,
  encodeLibWebp,
  encodeLosslessPng,
  encodeMozJpeg,
} from "@/utils/image/shared/wasmCodecs";

export type ResizerSizingMode = "dimensions" | "percent";
export type ResizerFitMode = "contain" | "cover" | "stretch" | "pad";
export type PadBackgroundMode = "transparent" | "white" | "black";
export type ResizerOutputFormat =
  | "auto"
  | "original"
  | "png"
  | "jpeg"
  | "webp"
  | "avif";

export interface ResizeConfig {
  sizingMode: ResizerSizingMode;
  targetWidth: number;
  targetHeight: number;
  scalePercent: number;
  maintainAspect: boolean;
  fitMode: ResizerFitMode;
  padBackground: PadBackgroundMode;
  outputFormat: ResizerOutputFormat;
  quality: number; // 10..100
  preventUpscaling: boolean;
}

export interface ResizeOutcome {
  blob: Blob;
  filename: string;
  mimeType: string;
  outputWidth: number;
  outputHeight: number;
  sourceWidth: number;
  sourceHeight: number;
  hasAlpha: boolean;
}

const MIME_BY_FORMAT: Record<
  Exclude<ResizerOutputFormat, "auto" | "original">,
  { mime: string; ext: string }
> = {
  png: { mime: "image/png", ext: "png" },
  jpeg: { mime: "image/jpeg", ext: "jpg" },
  webp: { mime: "image/webp", ext: "webp" },
  avif: { mime: "image/avif", ext: "avif" },
};

function resolveOriginalMimeCategory(
  file: Blob,
  fileName: string,
): Exclude<ResizerOutputFormat, "auto" | "original"> {
  const mime = getEffectiveImageMime(
    new File([file.slice(0, 1)], fileName, { type: file.type }),
  )?.toLowerCase();

  if (mime === "image/webp") return "webp";
  if (mime === "image/avif") return "avif";
  if (
    mime === "image/png" ||
    mime === "image/apng" ||
    mime === "image/gif" ||
    mime === "image/svg+xml" ||
    mime === "image/x-icon" ||
    mime === "image/vnd.microsoft.icon" ||
    mime === "image/ico"
  ) {
    return "png";
  }
  return "jpeg";
}

function computeTargetGeometry(
  srcW: number,
  srcH: number,
  config: ResizeConfig,
): {
  canvasW: number;
  canvasH: number;
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
} {
  if (config.sizingMode === "percent") {
    const rawScale = Math.max(0.05, Math.min(4, config.scalePercent / 100));
    const scale = config.preventUpscaling ? Math.min(1, rawScale) : rawScale;
    const outW = Math.max(1, Math.round(srcW * scale));
    const outH = Math.max(1, Math.round(srcH * scale));
    return {
      canvasW: outW,
      canvasH: outH,
      drawX: 0,
      drawY: 0,
      drawW: outW,
      drawH: outH,
      cropX: 0,
      cropY: 0,
      cropW: srcW,
      cropH: srcH,
    };
  }

  let reqW = Math.max(1, Math.round(config.targetWidth || srcW));
  let reqH = Math.max(1, Math.round(config.targetHeight || srcH));

  if (config.maintainAspect && config.fitMode === "contain") {
    const ratio = Math.min(reqW / srcW, reqH / srcH);
    const clampedRatio = config.preventUpscaling ? Math.min(1, ratio) : ratio;
    const outW = Math.max(1, Math.round(srcW * clampedRatio));
    const outH = Math.max(1, Math.round(srcH * clampedRatio));
    return {
      canvasW: outW,
      canvasH: outH,
      drawX: 0,
      drawY: 0,
      drawW: outW,
      drawH: outH,
      cropX: 0,
      cropY: 0,
      cropW: srcW,
      cropH: srcH,
    };
  }

  if (config.preventUpscaling) {
    reqW = Math.min(srcW, reqW);
    reqH = Math.min(srcH, reqH);
  }

  if (config.fitMode === "cover") {
    const srcRatio = srcW / srcH;
    const dstRatio = reqW / reqH;
    let cropW = srcW;
    let cropH = srcH;
    let cropX = 0;
    let cropY = 0;

    if (srcRatio > dstRatio) {
      cropW = Math.max(1, Math.round(srcH * dstRatio));
      cropX = Math.floor((srcW - cropW) / 2);
    } else if (srcRatio < dstRatio) {
      cropH = Math.max(1, Math.round(srcW / dstRatio));
      cropY = Math.floor((srcH - cropH) / 2);
    }

    return {
      canvasW: reqW,
      canvasH: reqH,
      drawX: 0,
      drawY: 0,
      drawW: reqW,
      drawH: reqH,
      cropX,
      cropY,
      cropW,
      cropH,
    };
  }

  if (config.fitMode === "pad") {
    const ratio = Math.min(reqW / srcW, reqH / srcH);
    const drawW = Math.max(1, Math.round(srcW * ratio));
    const drawH = Math.max(1, Math.round(srcH * ratio));
    const drawX = Math.floor((reqW - drawW) / 2);
    const drawY = Math.floor((reqH - drawH) / 2);
    return {
      canvasW: reqW,
      canvasH: reqH,
      drawX,
      drawY,
      drawW,
      drawH,
      cropX: 0,
      cropY: 0,
      cropW: srcW,
      cropH: srcH,
    };
  }

  // "stretch" or contain with maintainAspect disabled
  return {
    canvasW: reqW,
    canvasH: reqH,
    drawX: 0,
    drawY: 0,
    drawW: reqW,
    drawH: reqH,
    cropX: 0,
    cropY: 0,
    cropW: srcW,
    cropH: srcH,
  };
}

/**
 * Progressively scales an extracted source region via 2x downscale / 1.5x upscale
 * intermediate passes so downsampled lines stay sharp without aliasing shimmer.
 */
function progressiveRasterizeCrop(
  drawable: ImageBitmap | HTMLImageElement,
  cropX: number,
  cropY: number,
  cropW: number,
  cropH: number,
  targetW: number,
  targetH: number,
): ReturnType<typeof createCanvasSurface> {
  let curr = createCanvasSurface(cropW, cropH);
  curr.ctx.imageSmoothingEnabled = true;
  curr.ctx.imageSmoothingQuality = "high";
  curr.ctx.drawImage(drawable, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);

  let currW = cropW;
  let currH = cropH;

  // Step down in 2x hops when shrinking more than 2x
  while (currW / 2 > targetW || currH / 2 > targetH) {
    const nextW = currW / 2 > targetW ? Math.max(targetW, Math.round(currW / 2)) : currW;
    const nextH = currH / 2 > targetH ? Math.max(targetH, Math.round(currH / 2)) : currH;
    if (nextW === currW && nextH === currH) break;

    const next = createCanvasSurface(nextW, nextH);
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
      releaseCanvasSurface(curr.canvas);
      throw err;
    }
  }

  // Step up in 1.5x hops when enlarging significantly
  while (currW * 1.5 < targetW || currH * 1.5 < targetH) {
    const nextW = currW * 1.5 < targetW ? Math.min(targetW, Math.round(currW * 1.5)) : currW;
    const nextH = currH * 1.5 < targetH ? Math.min(targetH, Math.round(currH * 1.5)) : currH;
    if (nextW === currW && nextH === currH) break;

    const next = createCanvasSurface(nextW, nextH);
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
      releaseCanvasSurface(curr.canvas);
      throw err;
    }
  }

  if (currW === targetW && currH === targetH) {
    return curr;
  }

  const finalStep = createCanvasSurface(targetW, targetH);
  try {
    finalStep.ctx.imageSmoothingEnabled = true;
    finalStep.ctx.imageSmoothingQuality = "high";
    finalStep.ctx.drawImage(
      curr.canvas as CanvasImageSource,
      0,
      0,
      targetW,
      targetH,
    );
    return finalStep;
  } finally {
    releaseCanvasSurface(curr.canvas);
  }
}

/**
 * Resizes and encodes an image `Blob` using EXIF orientation, progressive
 * step scaling, transparency-aware pad fills, and MozJPEG/libwebp/OxiPNG/AVIF codecs.
 */
export async function resizeImageBlob(
  sourceBlob: Blob,
  sourceName: string,
  config: ResizeConfig,
  signal?: AbortSignal,
): Promise<ResizeOutcome> {
  if (signal?.aborted) {
    throw new DOMException("Resize cancelled", "AbortError");
  }

  const decoded = await decodeImageDrawable(sourceBlob);
  try {
    const srcW = Math.max(1, decoded.width);
    const srcH = Math.max(1, decoded.height);
    const geom = computeTargetGeometry(srcW, srcH, config);

    const isSvg =
      sourceBlob.type === "image/svg+xml" || /\.svg$/i.test(sourceName);

    const outSurface = createCanvasSurface(geom.canvasW, geom.canvasH);
    try {
      // Pad fill before compositing resized subject
      if (config.fitMode === "pad" && config.padBackground !== "transparent") {
        outSurface.ctx.fillStyle =
          config.padBackground === "white" ? "#ffffff" : "#000000";
        outSurface.ctx.fillRect(0, 0, geom.canvasW, geom.canvasH);
      }

      if (isSvg) {
        // Vectors rasterize directly onto the exact target canvas cleanly
        outSurface.ctx.imageSmoothingEnabled = true;
        outSurface.ctx.imageSmoothingQuality = "high";
        outSurface.ctx.drawImage(
          decoded.drawable,
          geom.cropX,
          geom.cropY,
          geom.cropW,
          geom.cropH,
          geom.drawX,
          geom.drawY,
          geom.drawW,
          geom.drawH,
        );
      } else {
        const subject = progressiveRasterizeCrop(
          decoded.drawable,
          geom.cropX,
          geom.cropY,
          geom.cropW,
          geom.cropH,
          geom.drawW,
          geom.drawH,
        );
        try {
          outSurface.ctx.drawImage(
            subject.canvas as CanvasImageSource,
            geom.drawX,
            geom.drawY,
          );
        } finally {
          releaseCanvasSurface(subject.canvas);
        }
      }

      if (signal?.aborted) {
        throw new DOMException("Resize cancelled", "AbortError");
      }

      const rawImageData = outSurface.ctx.getImageData(
        0,
        0,
        geom.canvasW,
        geom.canvasH,
      );
      const hasAlpha = hasAlphaInRgba(rawImageData.data);

      // Determine final output format
      let resolvedFormat: Exclude<ResizerOutputFormat, "auto" | "original">;
      if (config.outputFormat === "original") {
        resolvedFormat = resolveOriginalMimeCategory(sourceBlob, sourceName);
      } else if (config.outputFormat === "auto") {
        resolvedFormat = hasAlpha ? "png" : "jpeg";
      } else {
        resolvedFormat = config.outputFormat;
      }

      const targetSpec = MIME_BY_FORMAT[resolvedFormat];
      const quality01 = Math.max(0.1, Math.min(1, (config.quality || 88) / 100));

      let encodedBytes: Uint8Array;
      if (resolvedFormat === "jpeg") {
        const bgRgb: readonly [number, number, number] =
          config.padBackground === "black" ? [0, 0, 0] : [255, 255, 255];
        const flattened = hasAlpha
          ? flattenImageDataBackground(rawImageData, bgRgb)
          : rawImageData;
        encodedBytes = await encodeMozJpeg(flattened, quality01);
      } else if (resolvedFormat === "webp") {
        encodedBytes = await encodeLibWebp(rawImageData, quality01, {
          hasAlpha,
          lossless: config.quality >= 100,
        });
      } else if (resolvedFormat === "avif") {
        encodedBytes = await encodeAvifUniversal(
          rawImageData,
          quality01,
          hasAlpha,
        );
      } else {
        // PNG lossless
        encodedBytes = await encodeLosslessPng(rawImageData);
      }

      const blob = new Blob([new Uint8Array(encodedBytes)], {
        type: targetSpec.mime,
      });

      const ext =
        config.outputFormat === "original" &&
        MIME_TO_EXTENSION[sourceBlob.type] === "png"
          ? "png"
          : targetSpec.ext;
      const outFilename = replaceFileExtension(
        sourceName.replace(/\.[^/.]+$/, "") + `-${geom.canvasW}x${geom.canvasH}`,
        ext,
      );

      // Fallback canvas blob check shouldn't trigger unless bytes are empty
      if (blob.size === 0) {
        const fallback = await canvasSurfaceToBlob(
          outSurface.canvas,
          targetSpec.mime,
          quality01,
        );
        return {
          blob: fallback,
          filename: outFilename,
          mimeType: targetSpec.mime,
          outputWidth: geom.canvasW,
          outputHeight: geom.canvasH,
          sourceWidth: srcW,
          sourceHeight: srcH,
          hasAlpha,
        };
      }

      return {
        blob,
        filename: outFilename,
        mimeType: targetSpec.mime,
        outputWidth: geom.canvasW,
        outputHeight: geom.canvasH,
        sourceWidth: srcW,
        sourceHeight: srcH,
        hasAlpha,
      };
    } finally {
      releaseCanvasSurface(outSurface.canvas);
    }
  } finally {
    decoded.close();
  }
}
