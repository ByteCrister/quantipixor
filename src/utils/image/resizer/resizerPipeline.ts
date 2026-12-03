import {
  getEffectiveImageMime,
  MIME_TO_EXTENSION,
} from "@/const/image-extensions.const";
import { inspectImageBinary } from "@/utils/image/compressors/engine/inspectImageBinary";
import {
  canvasSurfaceToBlob,
  createCanvasSurface,
  decodeImageDrawable,
  flattenImageDataBackground,
  hasAlphaInRgba,
  releaseCanvasSurface,
} from "@/utils/image/shared/canvasHelpers";
import { loadImageElement } from "@/utils/image/shared/loadImageElement";
import {
  encodeAvifUniversal,
  encodeLibWebp,
  encodeLosslessPng,
  encodeMozJpeg,
} from "@/utils/image/shared/wasmCodecs";

export type ResizerSizingMode = "dimensions" | "percent";
export type ResizerFitMode = "contain" | "cover" | "stretch" | "pad";
export type PadBackgroundMode = "transparent" | "white" | "black" | "custom";
export type AlphaMatteMode = "white" | "black";
export type CropAnchor =
  | "top-left"
  | "top"
  | "top-right"
  | "left"
  | "center"
  | "right"
  | "bottom-left"
  | "bottom"
  | "bottom-right";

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
  cropAnchor: CropAnchor;
  padBackground: PadBackgroundMode;
  padCustomColor: string;
  alphaMatte: AlphaMatteMode;
  outputFormat: ResizerOutputFormat;
  quality: number; // 15..100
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
  durationMs: number;
}

export interface TargetGeometry {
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
}

export interface ResizerFileProbe {
  width: number;
  height: number;
  canonicalMime: string;
  isAnimated: boolean;
  animationKind: "gif" | "apng" | "webp" | "avif" | null;
}

export const MIN_RESIZER_DIMENSION = 1;
export const MAX_RESIZER_DIMENSION = 10000;
export const MIN_SCALE_PERCENT = 5;
export const MAX_SCALE_PERCENT = 400;
export const MAX_RESIZER_PIXELS = 64_000_000; // 64 MP memory safety guard

const MIME_BY_FORMAT: Record<
  Exclude<ResizerOutputFormat, "auto" | "original">,
  { mime: string; ext: string }
> = {
  png: { mime: "image/png", ext: "png" },
  jpeg: { mime: "image/jpeg", ext: "jpg" },
  webp: { mime: "image/webp", ext: "webp" },
  avif: { mime: "image/avif", ext: "avif" },
};

function clampSide(value: number): number {
  if (!Number.isFinite(value)) return MIN_RESIZER_DIMENSION;
  return Math.max(
    MIN_RESIZER_DIMENSION,
    Math.min(MAX_RESIZER_DIMENSION, Math.round(value)),
  );
}

/**
 * Normalizes a user-provided CSS hex color (`#rgb` or `#rrggbb`) to `#rrggbb`.
 */
export function normalizeHexColor(
  raw: string | undefined,
  fallback = "#ffffff",
): string {
  const trimmed = (raw ?? "").trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase();
  const shortMatch = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(trimmed);
  if (shortMatch) {
    return `#${shortMatch[1]}${shortMatch[1]}${shortMatch[2]}${shortMatch[2]}${shortMatch[3]}${shortMatch[3]}`.toLowerCase();
  }
  return fallback;
}

function hexToRgbTuple(hex: string): readonly [number, number, number] {
  const clean = normalizeHexColor(hex).slice(1);
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function getCropAnchorFactors(anchor: CropAnchor): { ax: number; ay: number } {
  const ax = anchor.includes("left") ? 0 : anchor.includes("right") ? 1 : 0.5;
  const ay = anchor.includes("top") ? 0 : anchor.includes("bottom") ? 1 : 0.5;
  return { ax, ay };
}

/**
 * Produces a deterministic signature of rendering-relevant config options
 * so completed queue items can detect when settings have changed.
 */
export function getConfigSignature(config: ResizeConfig): string {
  return JSON.stringify([
    config.sizingMode,
    config.sizingMode === "dimensions" ? clampSide(config.targetWidth) : null,
    config.sizingMode === "dimensions" ? clampSide(config.targetHeight) : null,
    config.sizingMode === "percent" ? config.scalePercent : null,
    config.sizingMode === "dimensions" ? config.fitMode : null,
    config.sizingMode === "dimensions" && config.fitMode === "cover"
      ? config.cropAnchor
      : null,
    config.sizingMode === "dimensions" && config.fitMode === "pad"
      ? config.padBackground
      : null,
    config.sizingMode === "dimensions" &&
    config.fitMode === "pad" &&
    config.padBackground === "custom"
      ? normalizeHexColor(config.padCustomColor)
      : null,
    config.outputFormat === "jpeg" ? config.alphaMatte : null,
    config.outputFormat,
    config.outputFormat === "png" ? null : config.quality,
    config.preventUpscaling,
  ]);
}

/**
 * Computes exact source crop, subject draw size, and canvas bounds for an image.
 */
export function computeTargetGeometry(
  srcW: number,
  srcH: number,
  config: ResizeConfig,
): TargetGeometry {
  const safeSrcW = Math.max(1, Math.round(srcW));
  const safeSrcH = Math.max(1, Math.round(srcH));

  if (config.sizingMode === "percent") {
    const pct = Number.isFinite(config.scalePercent) ? config.scalePercent : 100;
    const rawScale = Math.max(
      MIN_SCALE_PERCENT / 100,
      Math.min(MAX_SCALE_PERCENT / 100, pct / 100),
    );
    const scale = config.preventUpscaling ? Math.min(1, rawScale) : rawScale;
    const outW = clampSide(safeSrcW * scale);
    const outH = clampSide(safeSrcH * scale);
    return {
      canvasW: outW,
      canvasH: outH,
      drawX: 0,
      drawY: 0,
      drawW: outW,
      drawH: outH,
      cropX: 0,
      cropY: 0,
      cropW: safeSrcW,
      cropH: safeSrcH,
    };
  }

  const reqW = clampSide(
    Number.isFinite(config.targetWidth) && config.targetWidth > 0
      ? config.targetWidth
      : safeSrcW,
  );
  const reqH = clampSide(
    Number.isFinite(config.targetHeight) && config.targetHeight > 0
      ? config.targetHeight
      : safeSrcH,
  );

  // Contain always preserves source aspect ratio inside reqW x reqH bounds
  if (config.fitMode === "contain") {
    const rawRatio = Math.min(reqW / safeSrcW, reqH / safeSrcH);
    const ratio = config.preventUpscaling ? Math.min(1, rawRatio) : rawRatio;
    const outW = clampSide(safeSrcW * ratio);
    const outH = clampSide(safeSrcH * ratio);
    return {
      canvasW: outW,
      canvasH: outH,
      drawX: 0,
      drawY: 0,
      drawW: outW,
      drawH: outH,
      cropX: 0,
      cropY: 0,
      cropW: safeSrcW,
      cropH: safeSrcH,
    };
  }

  if (config.fitMode === "cover") {
    const srcRatio = safeSrcW / safeSrcH;
    const dstRatio = reqW / reqH;
    let cropW = safeSrcW;
    let cropH = safeSrcH;

    if (srcRatio > dstRatio) {
      cropW = Math.max(1, Math.min(safeSrcW, Math.round(safeSrcH * dstRatio)));
    } else if (srcRatio < dstRatio) {
      cropH = Math.max(1, Math.min(safeSrcH, Math.round(safeSrcW / dstRatio)));
    }

    const { ax, ay } = getCropAnchorFactors(config.cropAnchor ?? "center");
    const cropX = Math.max(
      0,
      Math.min(safeSrcW - cropW, Math.floor((safeSrcW - cropW) * ax)),
    );
    const cropY = Math.max(
      0,
      Math.min(safeSrcH - cropH, Math.floor((safeSrcH - cropH) * ay)),
    );

    let outW = reqW;
    let outH = reqH;
    if (config.preventUpscaling && (reqW > cropW || reqH > cropH)) {
      const capScale = Math.min(cropW / reqW, cropH / reqH);
      outW = clampSide(reqW * capScale);
      outH = clampSide(reqH * capScale);
    }

    return {
      canvasW: outW,
      canvasH: outH,
      drawX: 0,
      drawY: 0,
      drawW: outW,
      drawH: outH,
      cropX,
      cropY,
      cropW,
      cropH,
    };
  }

  if (config.fitMode === "pad") {
    const rawRatio = Math.min(reqW / safeSrcW, reqH / safeSrcH);
    const ratio = config.preventUpscaling ? Math.min(1, rawRatio) : rawRatio;
    const drawW = Math.max(1, Math.min(reqW, Math.round(safeSrcW * ratio)));
    const drawH = Math.max(1, Math.min(reqH, Math.round(safeSrcH * ratio)));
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
      cropW: safeSrcW,
      cropH: safeSrcH,
    };
  }

  // "stretch": exact pixel dimensions (clamped to source if preventUpscaling)
  const outW = config.preventUpscaling ? Math.min(safeSrcW, reqW) : reqW;
  const outH = config.preventUpscaling ? Math.min(safeSrcH, reqH) : reqH;
  return {
    canvasW: outW,
    canvasH: outH,
    drawX: 0,
    drawY: 0,
    drawW: outW,
    drawH: outH,
    cropX: 0,
    cropY: 0,
    cropW: safeSrcW,
    cropH: safeSrcH,
  };
}

function resolveMimeCategoryFromString(
  mime: string | null | undefined,
  hasAlpha: boolean,
): Exclude<ResizerOutputFormat, "auto" | "original"> {
  const lower = mime?.split(";")[0]?.trim().toLowerCase();
  if (lower === "image/webp") return "webp";
  if (lower === "image/avif") return "avif";
  if (
    lower === "image/png" ||
    lower === "image/apng" ||
    lower === "image/gif" ||
    lower === "image/svg+xml" ||
    lower === "image/x-icon" ||
    lower === "image/vnd.microsoft.icon" ||
    lower === "image/ico"
  ) {
    return "png";
  }
  if (hasAlpha) return "png";
  return "jpeg";
}

/**
 * Predicts the output codec format label for UI badges before resizing.
 */
export function predictOutputFormatLabel(
  outputFormat: ResizerOutputFormat,
  sourceMime: string | null | undefined,
): string {
  if (outputFormat === "png") return "PNG";
  if (outputFormat === "jpeg") return "JPEG";
  if (outputFormat === "webp") return "WebP";
  if (outputFormat === "avif") return "AVIF";
  if (outputFormat === "original") {
    const resolved = resolveMimeCategoryFromString(sourceMime, false);
    return resolved === "jpeg" ? "JPEG" : resolved.toUpperCase();
  }
  // Auto
  const lower = sourceMime?.toLowerCase() ?? "";
  if (
    lower === "image/png" ||
    lower === "image/apng" ||
    lower === "image/svg+xml" ||
    lower === "image/gif" ||
    lower === "image/x-icon"
  ) {
    return "Auto (PNG/JPG)";
  }
  return "Auto";
}

function parseSvgLength(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.endsWith("%")) return null;
  const match = /^([0-9]+(?:\.[0-9]+)?)(?:px)?$/i.exec(trimmed);
  if (!match) return null;
  const val = Number.parseFloat(match[1]!);
  return Number.isFinite(val) && val > 0 ? val : null;
}

function parseSvgDimensionsFromText(svgText: string): {
  width: number;
  height: number;
  hasViewBox: boolean;
  viewBoxAttr: string | null;
} {
  const openTagMatch = /<svg\b([^>]*)>/i.exec(svgText);
  const attrs = openTagMatch?.[1] ?? "";
  const wMatch = /\bwidth\s*=\s*["']([^"']+)["']/i.exec(attrs);
  const hMatch = /\bheight\s*=\s*["']([^"']+)["']/i.exec(attrs);
  const vbMatch = /\bviewBox\s*=\s*["']([^"']+)["']/i.exec(attrs);

  const parsedW = parseSvgLength(wMatch?.[1]);
  const parsedH = parseSvgLength(hMatch?.[1]);

  let vbW: number | null = null;
  let vbH: number | null = null;
  if (vbMatch?.[1]) {
    const parts = vbMatch[1]
      .trim()
      .split(/[\s,]+/)
      .map((n) => Number.parseFloat(n));
    if (parts.length === 4 && parts[2]! > 0 && parts[3]! > 0) {
      vbW = parts[2]!;
      vbH = parts[3]!;
    }
  }

  const width = Math.max(1, Math.round(parsedW ?? vbW ?? 300));
  const height = Math.max(1, Math.round(parsedH ?? vbH ?? 150));

  return {
    width,
    height,
    hasViewBox: Boolean(vbMatch?.[1]),
    viewBoxAttr: vbMatch?.[1] ?? null,
  };
}

/**
 * Produces a resized SVG Blob with explicit `width`/`height` + preserved `viewBox`
 * so browsers rasterize vector curves directly at crisp target resolution.
 */
async function createSizedSvgBlob(
  sourceBlob: Blob,
  targetW: number,
  targetH: number,
  srcW: number,
  srcH: number,
): Promise<Blob | null> {
  try {
    const text = await sourceBlob.text();
    const openMatch = /<svg\b([^>]*)>/i.exec(text);
    if (!openMatch) return null;

    const info = parseSvgDimensionsFromText(text);
    let attrs = openMatch[1] ?? "";

    if (!info.hasViewBox) {
      attrs += ` viewBox="0 0 ${srcW} ${srcH}"`;
    }

    if (/\bwidth\s*=\s*["'][^"']*["']/i.test(attrs)) {
      attrs = attrs.replace(
        /\bwidth\s*=\s*["'][^"']*["']/i,
        `width="${targetW}"`,
      );
    } else {
      attrs += ` width="${targetW}"`;
    }

    if (/\bheight\s*=\s*["'][^"']*["']/i.test(attrs)) {
      attrs = attrs.replace(
        /\bheight\s*=\s*["'][^"']*["']/i,
        `height="${targetH}"`,
      );
    } else {
      attrs += ` height="${targetH}"`;
    }

    const updatedText =
      text.slice(0, openMatch.index) +
      `<svg${attrs}>` +
      text.slice(openMatch.index + openMatch[0].length);

    return new Blob([updatedText], { type: "image/svg+xml" });
  } catch {
    return null;
  }
}

/**
 * Inspects an uploaded file's binary header, animation state, and upright dimensions.
 * Handles EXIF orientation and viewBox-only SVGs cleanly across Chrome, Firefox, and Safari.
 */
export async function probeResizerImage(file: File): Promise<ResizerFileProbe> {
  const binary = await inspectImageBinary(file);
  const isSvg =
    binary.canonicalMime === "image/svg+xml" || /\.svg$/i.test(file.name);

  if (isSvg) {
    const svgText = await file.text();
    const parsed = parseSvgDimensionsFromText(svgText);
    if (typeof window !== "undefined") {
      const url = URL.createObjectURL(file);
      try {
        const img = await loadImageElement(url);
        const w = img.naturalWidth > 0 ? img.naturalWidth : parsed.width;
        const h = img.naturalHeight > 0 ? img.naturalHeight : parsed.height;
        return {
          width: Math.max(1, Math.round(w)),
          height: Math.max(1, Math.round(h)),
          canonicalMime: "image/svg+xml",
          isAnimated: false,
          animationKind: null,
        };
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    return {
      width: parsed.width,
      height: parsed.height,
      canonicalMime: "image/svg+xml",
      isAnimated: false,
      animationKind: null,
    };
  }

  const decoded = await decodeImageDrawable(file);
  try {
    if (decoded.width <= 0 || decoded.height <= 0) {
      throw new Error("Decoded image reported zero dimensions.");
    }
    return {
      width: decoded.width,
      height: decoded.height,
      canonicalMime: binary.canonicalMime,
      isAnimated: binary.isAnimated,
      animationKind: binary.animationKind,
    };
  } finally {
    decoded.close();
  }
}

/**
 * Draws a cropped source drawable directly onto `outSurface` using memory-efficient
 * 2x progressive downscaling / 1.5x progressive upscaling without allocating an
 * unnecessary full-resolution intermediate copy canvas.
 */
function drawProgressiveCropOntoSurface(
  drawable: ImageBitmap | HTMLImageElement,
  geom: TargetGeometry,
  outSurface: ReturnType<typeof createCanvasSurface>,
): void {
  const { cropX, cropY, cropW, cropH, drawX, drawY, drawW, drawH } = geom;

  const steps: Array<{ w: number; h: number }> = [];
  let w = cropW;
  let h = cropH;

  // Plan 2x progressive downscale hops (final hop lands directly on outSurface)
  while (w / 2 > drawW || h / 2 > drawH) {
    const nw = w / 2 > drawW ? Math.max(drawW, Math.round(w / 2)) : w;
    const nh = h / 2 > drawH ? Math.max(drawH, Math.round(h / 2)) : h;
    if ((nw === w && nh === h) || (nw === drawW && nh === drawH)) break;
    steps.push({ w: nw, h: nh });
    w = nw;
    h = nh;
  }

  // Plan 1.5x progressive upscale hops (final hop lands directly on outSurface)
  while (w * 1.5 < drawW || h * 1.5 < drawH) {
    const nw = w * 1.5 < drawW ? Math.min(drawW, Math.round(w * 1.5)) : w;
    const nh = h * 1.5 < drawH ? Math.min(drawH, Math.round(h * 1.5)) : h;
    if ((nw === w && nh === h) || (nw === drawW && nh === drawH)) break;
    steps.push({ w: nw, h: nh });
    w = nw;
    h = nh;
  }

  let curr: ReturnType<typeof createCanvasSurface> | null = null;
  try {
    for (const step of steps) {
      const next = createCanvasSurface(step.w, step.h);
      try {
        next.ctx.imageSmoothingEnabled = true;
        next.ctx.imageSmoothingQuality = "high";
        if (!curr) {
          next.ctx.drawImage(
            drawable,
            cropX,
            cropY,
            cropW,
            cropH,
            0,
            0,
            step.w,
            step.h,
          );
        } else {
          next.ctx.drawImage(curr.canvas as CanvasImageSource, 0, 0, step.w, step.h);
          releaseCanvasSurface(curr.canvas);
        }
        curr = next;
      } catch (err) {
        releaseCanvasSurface(next.canvas);
        throw err;
      }
    }

    outSurface.ctx.imageSmoothingEnabled = true;
    outSurface.ctx.imageSmoothingQuality = "high";
    if (!curr) {
      outSurface.ctx.drawImage(
        drawable,
        cropX,
        cropY,
        cropW,
        cropH,
        drawX,
        drawY,
        drawW,
        drawH,
      );
    } else {
      outSurface.ctx.drawImage(
        curr.canvas as CanvasImageSource,
        drawX,
        drawY,
        drawW,
        drawH,
      );
    }
  } finally {
    if (curr) {
      releaseCanvasSurface(curr.canvas);
    }
  }
}

async function resolveDetectedMime(
  sourceBlob: Blob,
  sourceName: string,
): Promise<string | null> {
  if (typeof File !== "undefined" && sourceBlob instanceof File) {
    try {
      const info = await inspectImageBinary(sourceBlob);
      return info.canonicalMime;
    } catch {
      // fall through
    }
  }
  const synthetic = new File([sourceBlob.slice(0, 512)], sourceName, {
    type: sourceBlob.type,
  });
  try {
    const info = await inspectImageBinary(synthetic);
    return info.canonicalMime;
  } catch {
    return getEffectiveImageMime(synthetic);
  }
}

/**
 * Resizes and encodes an image `Blob` using EXIF orientation, progressive
 * step scaling, transparency-aware studio padding, and MozJPEG/libwebp/OxiPNG/AVIF codecs.
 */
export async function resizeImageBlob(
  sourceBlob: Blob,
  sourceName: string,
  config: ResizeConfig,
  signal?: AbortSignal,
): Promise<ResizeOutcome> {
  const startedAt = performance.now();
  if (signal?.aborted) {
    throw new DOMException("Resize cancelled", "AbortError");
  }

  const detectedMime = await resolveDetectedMime(sourceBlob, sourceName);
  const isSvg =
    detectedMime === "image/svg+xml" ||
    sourceBlob.type === "image/svg+xml" ||
    /\.svg$/i.test(sourceName);

  let decodedWidth: number;
  let decodedHeight: number;
  let decodedDrawable: ImageBitmap | HTMLImageElement;
  let closeDecoded: () => void;

  if (isSvg) {
    const svgText = await sourceBlob.text();
    const parsed = parseSvgDimensionsFromText(svgText);
    const decoded = await decodeImageDrawable(sourceBlob);
    decodedDrawable = decoded.drawable;
    decodedWidth = decoded.width > 0 ? decoded.width : parsed.width;
    decodedHeight = decoded.height > 0 ? decoded.height : parsed.height;
    closeDecoded = decoded.close;
  } else {
    const decoded = await decodeImageDrawable(sourceBlob);
    decodedDrawable = decoded.drawable;
    decodedWidth = decoded.width;
    decodedHeight = decoded.height;
    closeDecoded = decoded.close;
  }

  try {
    const srcW = Math.max(1, Math.round(decodedWidth));
    const srcH = Math.max(1, Math.round(decodedHeight));
    const geom = computeTargetGeometry(srcW, srcH, config);

    if (geom.canvasW * geom.canvasH > MAX_RESIZER_PIXELS) {
      throw new Error(
        `Output size (${geom.canvasW}×${geom.canvasH}) exceeds the ${Math.round(MAX_RESIZER_PIXELS / 1_000_000)} MP browser memory limit.`,
      );
    }

    let outSurface: ReturnType<typeof createCanvasSurface>;
    try {
      outSurface = createCanvasSurface(geom.canvasW, geom.canvasH, {
        willReadFrequently: true,
      });
    } catch {
      throw new Error(
        `Unable to allocate ${geom.canvasW}×${geom.canvasH} canvas in browser memory.`,
      );
    }

    try {
      // Pad studio background fill before compositing resized subject
      if (config.fitMode === "pad" && config.padBackground !== "transparent") {
        outSurface.ctx.fillStyle =
          config.padBackground === "white"
            ? "#ffffff"
            : config.padBackground === "black"
              ? "#000000"
              : normalizeHexColor(config.padCustomColor);
        outSurface.ctx.fillRect(0, 0, geom.canvasW, geom.canvasH);
      }

      if (isSvg) {
        // Re-size root SVG attributes so browsers rasterize vector curves at exact target scale
        const fullSvgW = Math.max(
          geom.drawW,
          Math.round((srcW / geom.cropW) * geom.drawW),
        );
        const fullSvgH = Math.max(
          geom.drawH,
          Math.round((srcH / geom.cropH) * geom.drawH),
        );
        const sizedSvgBlob = await createSizedSvgBlob(
          sourceBlob,
          fullSvgW,
          fullSvgH,
          srcW,
          srcH,
        );

        let vectorDrawn = false;
        if (sizedSvgBlob && typeof window !== "undefined") {
          const sizedUrl = URL.createObjectURL(sizedSvgBlob);
          try {
            const sizedImg = await loadImageElement(sizedUrl);
            outSurface.ctx.imageSmoothingEnabled = true;
            outSurface.ctx.imageSmoothingQuality = "high";
            if (geom.cropW === srcW && geom.cropY === 0 && geom.cropX === 0 && geom.cropH === srcH) {
              outSurface.ctx.drawImage(
                sizedImg,
                geom.drawX,
                geom.drawY,
                geom.drawW,
                geom.drawH,
              );
            } else {
              const scaleX = fullSvgW / srcW;
              const scaleY = fullSvgH / srcH;
              outSurface.ctx.drawImage(
                sizedImg,
                geom.cropX * scaleX,
                geom.cropY * scaleY,
                geom.cropW * scaleX,
                geom.cropH * scaleY,
                geom.drawX,
                geom.drawY,
                geom.drawW,
                geom.drawH,
              );
            }
            vectorDrawn = true;
          } catch {
            vectorDrawn = false;
          } finally {
            URL.revokeObjectURL(sizedUrl);
          }
        }

        if (!vectorDrawn) {
          outSurface.ctx.imageSmoothingEnabled = true;
          outSurface.ctx.imageSmoothingQuality = "high";
          if (geom.cropW === srcW && geom.cropH === srcH && geom.cropX === 0 && geom.cropY === 0) {
            outSurface.ctx.drawImage(
              decodedDrawable,
              geom.drawX,
              geom.drawY,
              geom.drawW,
              geom.drawH,
            );
          } else {
            outSurface.ctx.drawImage(
              decodedDrawable,
              geom.cropX,
              geom.cropY,
              geom.cropW,
              geom.cropH,
              geom.drawX,
              geom.drawY,
              geom.drawW,
              geom.drawH,
            );
          }
        }
      } else {
        drawProgressiveCropOntoSurface(decodedDrawable, geom, outSurface);
      }

      if (signal?.aborted) {
        throw new DOMException("Resize cancelled", "AbortError");
      }

      let rawImageData: ImageData;
      try {
        rawImageData = outSurface.ctx.getImageData(
          0,
          0,
          geom.canvasW,
          geom.canvasH,
        );
      } catch {
        throw new Error(
          `Target resolution (${geom.canvasW}×${geom.canvasH}) exceeded browser memory limits.`,
        );
      }

      const hasAlpha = hasAlphaInRgba(rawImageData.data);

      // Determine final output format
      let resolvedFormat: Exclude<ResizerOutputFormat, "auto" | "original">;
      if (config.outputFormat === "original") {
        resolvedFormat = resolveMimeCategoryFromString(
          detectedMime ?? sourceBlob.type,
          hasAlpha,
        );
      } else if (config.outputFormat === "auto") {
        resolvedFormat = hasAlpha ? "png" : "jpeg";
      } else {
        resolvedFormat = config.outputFormat;
      }

      const targetSpec = MIME_BY_FORMAT[resolvedFormat];
      const clampedQuality = Math.max(
        10,
        Math.min(100, Number.isFinite(config.quality) ? config.quality : 88),
      );
      const quality01 = clampedQuality / 100;

      let encodedBytes: Uint8Array;
      if (resolvedFormat === "jpeg") {
        const bgRgb: readonly [number, number, number] =
          config.fitMode === "pad" && config.padBackground !== "transparent"
            ? config.padBackground === "black"
              ? [0, 0, 0]
              : config.padBackground === "custom"
                ? hexToRgbTuple(config.padCustomColor)
                : [255, 255, 255]
            : config.alphaMatte === "black"
              ? [0, 0, 0]
              : [255, 255, 255];

        const flattened = hasAlpha
          ? flattenImageDataBackground(rawImageData, bgRgb)
          : rawImageData;
        encodedBytes = await encodeMozJpeg(flattened, quality01);
      } else if (resolvedFormat === "webp") {
        encodedBytes = await encodeLibWebp(rawImageData, quality01, {
          hasAlpha,
          lossless: clampedQuality >= 99,
        });
      } else if (resolvedFormat === "avif") {
        encodedBytes = await encodeAvifUniversal(
          rawImageData,
          quality01,
          hasAlpha,
        );
      } else {
        encodedBytes = await encodeLosslessPng(rawImageData);
      }

      if (signal?.aborted) {
        throw new DOMException("Resize cancelled", "AbortError");
      }

      const blob = new Blob([new Uint8Array(encodedBytes)], {
        type: targetSpec.mime,
      });

      const originalExt =
        config.outputFormat === "original" &&
        MIME_TO_EXTENSION[sourceBlob.type] === "png"
          ? "png"
          : targetSpec.ext;
      const cleanBaseName = sourceName.replace(/\.[^/.]+$/, "") || "image";
      const outFilename = `${cleanBaseName}-${geom.canvasW}x${geom.canvasH}.${originalExt}`;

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
          durationMs: Math.round(performance.now() - startedAt),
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
        durationMs: Math.round(performance.now() - startedAt),
      };
    } finally {
      releaseCanvasSurface(outSurface.canvas);
    }
  } finally {
    closeDecoded();
  }
}
