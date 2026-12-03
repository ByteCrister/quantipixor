import {
  createCanvasSurface,
  decodeImageDrawable,
  releaseCanvasSurface,
  type Canvas2DContext,
  type CanvasSurface,
} from "@/utils/image/shared/canvasHelpers";
import { loadImageElement } from "@/utils/image/shared/loadImageElement";
import { encodeLosslessPng } from "@/utils/image/shared/wasmCodecs";
import {
  createClientIcoBytes,
  type ClientIcoFrameInput,
} from "./createClientIcoBlob";
import {
  buildComposedFaviconSvg,
  createHighResSvgBlob,
} from "./svgHelpers";

export type FaviconFitMode = "contain" | "cover";
export type FaviconShape = "square" | "rounded" | "squircle" | "circle";
export type FaviconBackgroundMode = "transparent" | "solid";
export type FaviconSharpenMode = "off" | "subtle" | "crisp";
export type FaviconPresetProfile = "complete" | "modern" | "custom";
export type WebManifestDisplay = "standalone" | "minimal-ui" | "browser";

export interface FaviconDesignSettings {
  fitMode: FaviconFitMode;
  zoom: number;
  offsetX: number;
  offsetY: number;
  paddingPercent: number;
  shape: FaviconShape;
  backgroundMode: FaviconBackgroundMode;
  backgroundColor: string;
  iosOpaqueBackground: boolean;
  iosBackgroundColor: string;
  sharpen: FaviconSharpenMode;
}

export interface FaviconPackageConfig {
  preset: FaviconPresetProfile;
  appName: string;
  shortName: string;
  themeColor: string;
  manifestBackgroundColor: string;
  manifestDisplay: WebManifestDisplay;
  pathPrefix: string;
  includeIco: boolean;
  icoExtendedSizes: boolean;
  pngSizes: number[];
  customSizes: number[];
  includeAppleTouchIcon: boolean;
  includeAndroidChromeIcons: boolean;
  includeMaskableIcon: boolean;
  includeMsTile: boolean;
  includeSvg: boolean;
}

export const DEFAULT_FAVICON_DESIGN: FaviconDesignSettings = {
  fitMode: "contain",
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  paddingPercent: 0,
  shape: "square",
  backgroundMode: "transparent",
  backgroundColor: "#ffffff",
  iosOpaqueBackground: true,
  iosBackgroundColor: "#ffffff",
  sharpen: "subtle",
};

export const DEFAULT_FAVICON_PACKAGE_CONFIG: FaviconPackageConfig = {
  preset: "complete",
  appName: "My App",
  shortName: "",
  themeColor: "#1856FF",
  manifestBackgroundColor: "#ffffff",
  manifestDisplay: "standalone",
  pathPrefix: "/",
  includeIco: true,
  icoExtendedSizes: true,
  pngSizes: [16, 32, 48, 64, 128],
  customSizes: [],
  includeAppleTouchIcon: true,
  includeAndroidChromeIcons: true,
  includeMaskableIcon: false,
  includeMsTile: true,
  includeSvg: true,
};

export const FAVICON_ICO_STANDARD_SIZES = [16, 32, 48] as const;
export const FAVICON_ICO_EXTENDED_SIZES = [16, 32, 48, 64, 128, 256] as const;
export const FAVICON_APPLE_TOUCH_SIZE = 180;
export const FAVICON_ANDROID_SIZES = [192, 512] as const;
export const FAVICON_MSTILE_SIZE = 150;
export const FAVICON_MASKABLE_SIZE = 512;
export const MASTER_ICON_SIZE = 1024;
export const PREVIEW_MASTER_SIZE = 256;

export interface FaviconGeneratedFile {
  name: string;
  kind: "ico" | "png" | "svg" | "manifest" | "xml" | "html";
  mimeType: string;
  dimensionsLabel: string;
  purposeLabel: string;
  blob: Blob;
  sizeBytes: number;
}

export interface FaviconPreviewAsset {
  size: number;
  label: string;
  blob: Blob;
}

export interface FaviconPackageResult {
  zipBlob: Blob;
  files: FaviconGeneratedFile[];
  previews: FaviconPreviewAsset[];
  iosPreviewBlob: Blob | null;
  htmlSnippet: string;
  manifestJson: string;
  browserConfigXml: string | null;
  nextjsSnippet: string;
  fileCount: number;
  durationMs: number;
}

export interface DecodedFaviconSource {
  drawable: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  close: () => void;
}

export function normalizeHexColor(
  raw: string | undefined,
  fallback = "#1856FF",
): string {
  const trimmed = (raw ?? "").trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(trimmed);
  if (short) {
    return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toLowerCase();
  }
  return fallback;
}

export function normalizePathPrefix(raw: string | undefined): string {
  const cleaned = (raw ?? "")
    .trim()
    .replace(/[<>"'`\s]/g, "");
  if (!cleaned || cleaned === "/") return "/";
  if (/^https?:\/\//i.test(cleaned)) {
    return cleaned.endsWith("/") ? cleaned : `${cleaned}/`;
  }
  const withLead = cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
  return withLead.endsWith("/") ? withLead : `${withLead}/`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Traces the icon boundary path (square, rounded, continuous squircle, or circle)
 * on a 2D canvas context of `size x size`.
 */
export function traceIconShapePath(
  ctx: Canvas2DContext,
  size: number,
  shape: FaviconShape,
): void {
  ctx.beginPath();
  if (shape === "square") {
    ctx.rect(0, 0, size, size);
    ctx.closePath();
    return;
  }

  if (shape === "circle") {
    const r = size / 2;
    ctx.arc(r, r, r, 0, Math.PI * 2);
    ctx.closePath();
    return;
  }

  if (shape === "rounded") {
    const r = size * 0.18;
    ctx.moveTo(r, 0);
    ctx.lineTo(size - r, 0);
    ctx.quadraticCurveTo(size, 0, size, r);
    ctx.lineTo(size, size - r);
    ctx.quadraticCurveTo(size, size, size - r, size);
    ctx.lineTo(r, size);
    ctx.quadraticCurveTo(0, size, 0, size - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
    return;
  }

  // Smooth continuous squircle approximation (iOS/macOS style corner curve)
  const k = size * 0.25;
  const h = k * 0.32;
  ctx.moveTo(k, 0);
  ctx.lineTo(size - k, 0);
  ctx.bezierCurveTo(size - h, 0, size, h, size, k);
  ctx.lineTo(size, size - k);
  ctx.bezierCurveTo(size, size - h, size - h, size, size - k, size);
  ctx.lineTo(k, size);
  ctx.bezierCurveTo(h, size, 0, size - h, 0, size - k);
  ctx.lineTo(0, k);
  ctx.bezierCurveTo(0, h, h, 0, k, 0);
  ctx.closePath();
}

/**
 * Decodes an uploaded image or SVG into an upright high-resolution drawable
 * (`1024px` target max side for SVGs so vector curves never rasterize tiny).
 */
export async function decodeFaviconSource(
  file: Blob,
  isSvg: boolean,
): Promise<DecodedFaviconSource> {
  if (isSvg && typeof window !== "undefined") {
    const svgText = await file.text();
    const sized = createHighResSvgBlob(svgText, MASTER_ICON_SIZE);
    const targetBlob = sized?.blob ?? file;
    const url = URL.createObjectURL(targetBlob);
    try {
      const img = await loadImageElement(url);
      const w = img.naturalWidth > 0 ? img.naturalWidth : (sized?.width ?? MASTER_ICON_SIZE);
      const h = img.naturalHeight > 0 ? img.naturalHeight : (sized?.height ?? MASTER_ICON_SIZE);
      if (w <= 0 || h <= 0) {
        throw new Error("SVG has invalid or zero dimensions.");
      }
      return {
        drawable: img,
        width: w,
        height: h,
        close: () => URL.revokeObjectURL(url),
      };
    } catch (err) {
      URL.revokeObjectURL(url);
      throw err;
    }
  }

  return decodeImageDrawable(file);
}

/**
 * Renders the square composed master `ImageData` matching the interactive composer
 * pixel-for-pixel across `contain`/`cover`, zoom, pan, padding, shape, and backdrop.
 */
export function composeMasterIconImageData(
  drawable: ImageBitmap | HTMLImageElement,
  srcW: number,
  srcH: number,
  size: number,
  design: FaviconDesignSettings,
  options?: {
    overrideSolidBackground?: string;
    overrideShape?: FaviconShape;
    extraPaddingPercent?: number;
  },
): ImageData {
  const safeSize = Math.max(8, Math.round(size));
  const { canvas, ctx } = createCanvasSurface(safeSize, safeSize, {
    willReadFrequently: true,
  });

  try {
    const shape = options?.overrideShape ?? design.shape;
    const solidBg = options?.overrideSolidBackground
      ? normalizeHexColor(options.overrideSolidBackground, "#ffffff")
      : design.backgroundMode === "solid"
        ? normalizeHexColor(design.backgroundColor, "#ffffff")
        : null;

    ctx.clearRect(0, 0, safeSize, safeSize);
    ctx.save();
    if (shape !== "square") {
      traceIconShapePath(ctx, safeSize, shape);
      ctx.clip();
    }

    if (solidBg) {
      ctx.fillStyle = solidBg;
      ctx.fillRect(0, 0, safeSize, safeSize);
    }

    const totalPadding = clamp(
      design.paddingPercent + (options?.extraPaddingPercent ?? 0),
      0,
      45,
    );
    const padPx = (totalPadding / 100) * safeSize;
    const innerSize = Math.max(1, safeSize - 2 * padPx);

    const baseScale =
      design.fitMode === "cover"
        ? Math.max(innerSize / srcW, innerSize / srcH)
        : Math.min(innerSize / srcW, innerSize / srcH);

    const zoom = clamp(design.zoom, 1, 4);
    const drawW = srcW * baseScale * zoom;
    const drawH = srcH * baseScale * zoom;

    const cx = safeSize / 2 + (design.offsetX / 100) * safeSize;
    const cy = safeSize / 2 + (design.offsetY / 100) * safeSize;
    const drawX = cx - drawW / 2;
    const drawY = cy - drawH / 2;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(drawable, drawX, drawY, drawW, drawH);
    ctx.restore();

    return ctx.getImageData(0, 0, safeSize, safeSize);
  } finally {
    releaseCanvasSurface(canvas);
  }
}

/**
 * Applies a 3x3 unsharp contrast pass in **premultiplied alpha space** so
 * anti-aliased transparent edges never develop bright or dark halos.
 */
export function sharpenSmallIconPremultiplied(
  imageData: ImageData,
  strength: number,
): ImageData {
  const { width, height, data } = imageData;
  if (strength <= 0 || width < 4 || height < 4) return imageData;

  const totalPixels = width * height;
  const premul = new Float32Array(totalPixels * 3);

  for (let p = 0; p < totalPixels; p++) {
    const i = p * 4;
    const a = data[i + 3]! / 255;
    const o = p * 3;
    premul[o] = data[i]! * a;
    premul[o + 1] = data[i + 1]! * a;
    premul[o + 2] = data[i + 2]! * a;
  }

  const out = new Uint8ClampedArray(data);
  const centerWeight = 1 + 4 * strength;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      const idx = p * 4;
      const alphaByte = data[idx + 3]!;
      if (alphaByte === 0) continue;

      const cIdx = p * 3;
      const top = ((y - 1) * width + x) * 3;
      const bottom = ((y + 1) * width + x) * 3;
      const left = (y * width + (x - 1)) * 3;
      const right = (y * width + (x + 1)) * 3;

      const invAlpha = 255 / alphaByte;

      for (let c = 0; c < 3; c++) {
        const sharpPremul =
          premul[cIdx + c]! * centerWeight -
          (premul[top + c]! +
            premul[bottom + c]! +
            premul[left + c]! +
            premul[right + c]!) *
            strength;
        out[idx + c] = clampByte(sharpPremul * invAlpha);
      }
    }
  }

  return new ImageData(out, width, height);
}

/**
 * Builds a progressive 2x downscale mipmap pyramid from a square master `ImageData`
 * so extracting arbitrary icon sizes avoids redundant full-resolution redraws.
 */
export function buildSquareMipmapExtractor(master: ImageData): {
  extract: (targetSize: number, sharpen: FaviconSharpenMode) => ImageData;
  dispose: () => void;
} {
  const levels = new Map<number, { canvas: CanvasSurface; ctx: Canvas2DContext }>();
  const dataCache = new Map<number, ImageData>();

  const rootSurface = createCanvasSurface(master.width, master.height, {
    willReadFrequently: true,
  });
  rootSurface.ctx.putImageData(master, 0, 0);
  levels.set(master.width, rootSurface);
  dataCache.set(master.width, master);

  let curSize = master.width;
  let curSurface = rootSurface;

  while (curSize > 16) {
    const nextSize = Math.max(8, Math.floor(curSize / 2));
    if (nextSize === curSize) break;
    const next = createCanvasSurface(nextSize, nextSize, {
      willReadFrequently: true,
    });
    next.ctx.imageSmoothingEnabled = true;
    next.ctx.imageSmoothingQuality = "high";
    next.ctx.drawImage(
      curSurface.canvas as CanvasImageSource,
      0,
      0,
      nextSize,
      nextSize,
    );
    levels.set(nextSize, next);
    curSize = nextSize;
    curSurface = next;
  }

  const levelSizesDesc = Array.from(levels.keys()).sort((a, b) => b - a);
  const strengthFor = (mode: FaviconSharpenMode): number =>
    mode === "off" ? 0 : mode === "crisp" ? 0.36 : 0.2;

  const extractRaw = (targetSize: number): ImageData => {
    const cached = dataCache.get(targetSize);
    if (cached) return cached;

    const exactSurface = levels.get(targetSize);
    if (exactSurface) {
      const ctx = exactSurface.ctx;
      const imgData = ctx.getImageData(0, 0, targetSize, targetSize);
      dataCache.set(targetSize, imgData);
      return imgData;
    }

    // Pick smallest pyramid level >= targetSize (at most <2x step), or largest if upscaling
    let sourceLevel = levelSizesDesc[0]!;
    for (let i = levelSizesDesc.length - 1; i >= 0; i--) {
      const candidate = levelSizesDesc[i]!;
      if (candidate >= targetSize) {
        sourceLevel = candidate;
        break;
      }
    }

    const srcSurface = levels.get(sourceLevel)!;
    const targetSurface = createCanvasSurface(targetSize, targetSize, {
      willReadFrequently: true,
    });
    try {
      targetSurface.ctx.imageSmoothingEnabled = true;
      targetSurface.ctx.imageSmoothingQuality = "high";
      targetSurface.ctx.drawImage(
        srcSurface.canvas as CanvasImageSource,
        0,
        0,
        targetSize,
        targetSize,
      );
      const result = targetSurface.ctx.getImageData(0, 0, targetSize, targetSize);
      dataCache.set(targetSize, result);
      return result;
    } finally {
      releaseCanvasSurface(targetSurface.canvas);
    }
  };

  return {
    extract(targetSize: number, sharpen: FaviconSharpenMode): ImageData {
      const raw = extractRaw(targetSize);
      const strength = targetSize <= 48 ? strengthFor(sharpen) : 0;
      return strength > 0 ? sharpenSmallIconPremultiplied(raw, strength) : raw;
    },
    dispose() {
      for (const s of levels.values()) {
        releaseCanvasSurface(s.canvas);
      }
      levels.clear();
      dataCache.clear();
    },
  };
}

export async function encodePngBytesFromImageData(
  imageData: ImageData,
  useOxiPng = true,
): Promise<Uint8Array> {
  if (useOxiPng) {
    try {
      return await encodeLosslessPng(imageData);
    } catch {
      // Fallback to native Canvas PNG below
    }
  }
  const { canvas, ctx } = createCanvasSurface(imageData.width, imageData.height);
  try {
    ctx.putImageData(imageData, 0, 0);
    const blob = await (typeof OffscreenCanvas !== "undefined" &&
    canvas instanceof OffscreenCanvas
      ? canvas.convertToBlob({ type: "image/png" })
      : new Promise<Blob>((resolve, reject) => {
          (canvas as HTMLCanvasElement).toBlob(
            (b) => (b ? resolve(b) : reject(new Error("PNG encoding failed"))),
            "image/png",
          );
        }));
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    releaseCanvasSurface(canvas);
  }
}

export function uint8ToPngBlob(bytes: Uint8Array): Blob {
  return new Blob(
    [
      bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer,
    ],
    { type: "image/png" },
  );
}

export interface ResolvedPackagePlan {
  icoSizes: number[];
  standardPngSizes: number[];
  customPngSizes: number[];
  includeAppleTouch: boolean;
  includeAndroid192: boolean;
  includeAndroid512: boolean;
  includeMaskable512: boolean;
  includeMsTile: boolean;
  includeSvg: boolean;
  pathPrefix: string;
}

export function resolveFaviconPackagePlan(
  config: FaviconPackageConfig,
  hasSvgSource: boolean,
): ResolvedPackagePlan {
  const pathPrefix = normalizePathPrefix(config.pathPrefix);
  const dedupeSorted = (arr: number[]) =>
    Array.from(
      new Set(
        arr
          .map((n) => Math.round(n))
          .filter((n) => Number.isFinite(n) && n >= 8 && n <= 1024),
      ),
    ).sort((a, b) => a - b);

  if (config.preset === "modern") {
    return {
      icoSizes: config.includeIco ? [...FAVICON_ICO_STANDARD_SIZES] : [],
      standardPngSizes: [32],
      customPngSizes: dedupeSorted(config.customSizes).filter((s) => s !== 32),
      includeAppleTouch: true,
      includeAndroid192: true,
      includeAndroid512: true,
      includeMaskable512: config.includeMaskableIcon,
      includeMsTile: false,
      includeSvg: hasSvgSource && config.includeSvg,
      pathPrefix,
    };
  }

  if (config.preset === "complete") {
    return {
      icoSizes: config.includeIco
        ? config.icoExtendedSizes
          ? [...FAVICON_ICO_EXTENDED_SIZES]
          : [...FAVICON_ICO_STANDARD_SIZES]
        : [],
      standardPngSizes: [16, 32, 48, 64, 128],
      customPngSizes: dedupeSorted(config.customSizes).filter(
        (s) => ![16, 32, 48, 64, 128].includes(s),
      ),
      includeAppleTouch: true,
      includeAndroid192: true,
      includeAndroid512: true,
      includeMaskable512: config.includeMaskableIcon,
      includeMsTile: true,
      includeSvg: hasSvgSource && config.includeSvg,
      pathPrefix,
    };
  }

  // Custom profile
  const std = dedupeSorted(config.pngSizes);
  const custom = dedupeSorted(config.customSizes).filter(
    (s) => !std.includes(s),
  );

  return {
    icoSizes: config.includeIco
      ? config.icoExtendedSizes
        ? [...FAVICON_ICO_EXTENDED_SIZES]
        : [...FAVICON_ICO_STANDARD_SIZES]
      : [],
    standardPngSizes: std,
    customPngSizes: custom,
    includeAppleTouch: config.includeAppleTouchIcon,
    includeAndroid192: config.includeAndroidChromeIcons,
    includeAndroid512: config.includeAndroidChromeIcons,
    includeMaskable512: config.includeMaskableIcon,
    includeMsTile: config.includeMsTile,
    includeSvg: hasSvgSource && config.includeSvg,
    pathPrefix,
  };
}

export function buildSiteManifestJson(
  config: FaviconPackageConfig,
  plan: ResolvedPackagePlan,
): string {
  const appName = config.appName.trim() || "My App";
  const shortName = config.shortName.trim() || appName;
  const themeColor = normalizeHexColor(config.themeColor, "#1856FF");
  const bgColor = normalizeHexColor(config.manifestBackgroundColor, "#ffffff");
  const prefix = plan.pathPrefix;

  const icons: Array<{
    src: string;
    sizes: string;
    type: string;
    purpose?: string;
  }> = [];

  if (plan.includeAndroid192) {
    icons.push({
      src: `${prefix}android-chrome-192x192.png`,
      sizes: "192x192",
      type: "image/png",
      purpose: "any",
    });
  }
  if (plan.includeAndroid512) {
    icons.push({
      src: `${prefix}android-chrome-512x512.png`,
      sizes: "512x512",
      type: "image/png",
      purpose: "any",
    });
  }
  if (plan.includeMaskable512) {
    icons.push({
      src: `${prefix}icon-512-maskable.png`,
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    });
  }

  // If custom mode disabled android icons, fall back to largest selected PNGs >= 128px
  if (icons.length === 0) {
    const fallbackSizes = [...plan.standardPngSizes, ...plan.customPngSizes]
      .filter((s) => s >= 128)
      .sort((a, b) => a - b);
    for (const s of fallbackSizes) {
      const name = plan.standardPngSizes.includes(s)
        ? `favicon-${s}x${s}.png`
        : `icon-${s}x${s}.png`;
      icons.push({
        src: `${prefix}${name}`,
        sizes: `${s}x${s}`,
        type: "image/png",
      });
    }
  }

  const manifest = {
    name: appName,
    short_name: shortName,
    icons,
    theme_color: themeColor,
    background_color: bgColor,
    display: config.manifestDisplay,
  };

  return JSON.stringify(manifest, null, 2);
}

export function buildBrowserConfigXml(
  config: FaviconPackageConfig,
  plan: ResolvedPackagePlan,
): string | null {
  if (!plan.includeMsTile) return null;
  const themeColor = normalizeHexColor(config.themeColor, "#1856FF");
  return `<?xml version="1.0" encoding="utf-8"?>
<browserconfig>
  <msapplication>
    <tile>
      <square150x150logo src="${plan.pathPrefix}mstile-150x150.png"/>
      <TileColor>${themeColor}</TileColor>
    </tile>
  </msapplication>
</browserconfig>`;
}

export function buildFaviconHtmlSnippet(
  config: FaviconPackageConfig,
  plan: ResolvedPackagePlan,
): string {
  const themeColor = normalizeHexColor(config.themeColor, "#1856FF");
  const prefix = plan.pathPrefix;
  const lines: string[] = [];

  if (plan.icoSizes.length > 0) {
    lines.push(`<link rel="icon" href="${prefix}favicon.ico" sizes="any">`);
  }
  if (plan.includeSvg) {
    lines.push(
      `<link rel="icon" href="${prefix}favicon.svg" type="image/svg+xml">`,
    );
  }

  const allHeadPngs = new Set([...plan.standardPngSizes, ...plan.customPngSizes]);
  const preferredHeadSizes = [32, 16, 48, 96];
  const emittedHeadSizes = new Set<number>();

  for (const s of preferredHeadSizes) {
    if (allHeadPngs.has(s)) {
      const fileName = plan.standardPngSizes.includes(s)
        ? `favicon-${s}x${s}.png`
        : `icon-${s}x${s}.png`;
      lines.push(
        `<link rel="icon" type="image/png" sizes="${s}x${s}" href="${prefix}${fileName}">`,
      );
      emittedHeadSizes.add(s);
    }
  }

  // If user selected only custom sizes like 64 or 128 without 16/32/48, reference them too
  if (emittedHeadSizes.size === 0 && !plan.includeSvg && plan.icoSizes.length === 0) {
    for (const s of Array.from(allHeadPngs).sort((a, b) => a - b)) {
      const fileName = plan.standardPngSizes.includes(s)
        ? `favicon-${s}x${s}.png`
        : `icon-${s}x${s}.png`;
      lines.push(
        `<link rel="icon" type="image/png" sizes="${s}x${s}" href="${prefix}${fileName}">`,
      );
    }
  }

  if (plan.includeAppleTouch) {
    lines.push(
      `<link rel="apple-touch-icon" sizes="180x180" href="${prefix}apple-touch-icon.png">`,
    );
  }

  lines.push(`<link rel="manifest" href="${prefix}site.webmanifest">`);

  if (plan.includeMsTile) {
    lines.push(
      `<meta name="msapplication-TileColor" content="${themeColor}">`,
    );
    lines.push(
      `<meta name="msapplication-config" content="${prefix}browserconfig.xml">`,
    );
  }

  lines.push(`<meta name="theme-color" content="${themeColor}">`);

  return lines.join("\n");
}

export function buildNextjsMetadataSnippet(
  config: FaviconPackageConfig,
  plan: ResolvedPackagePlan,
): string {
  const prefix = plan.pathPrefix;
  const iconEntries: string[] = [];

  if (plan.icoSizes.length > 0) {
    iconEntries.push(`      { url: "${prefix}favicon.ico", sizes: "any" },`);
  }
  if (plan.includeSvg) {
    iconEntries.push(
      `      { url: "${prefix}favicon.svg", type: "image/svg+xml" },`,
    );
  }
  const allHeadPngs = new Set([...plan.standardPngSizes, ...plan.customPngSizes]);
  let emittedPng = false;
  for (const s of [32, 16, 48, 96]) {
    if (allHeadPngs.has(s)) {
      const fileName = plan.standardPngSizes.includes(s)
        ? `favicon-${s}x${s}.png`
        : `icon-${s}x${s}.png`;
      iconEntries.push(
        `      { url: "${prefix}${fileName}", sizes: "${s}x${s}", type: "image/png" },`,
      );
      emittedPng = true;
    }
  }
  if (!emittedPng && !plan.includeSvg && plan.icoSizes.length === 0) {
    for (const s of Array.from(allHeadPngs).sort((a, b) => a - b)) {
      const fileName = plan.standardPngSizes.includes(s)
        ? `favicon-${s}x${s}.png`
        : `icon-${s}x${s}.png`;
      iconEntries.push(
        `      { url: "${prefix}${fileName}", sizes: "${s}x${s}", type: "image/png" },`,
      );
    }
  }

  const lines = [
    `import type { Metadata } from "next";`,
    ``,
    `export const metadata: Metadata = {`,
    `  icons: {`,
    `    icon: [`,
    ...iconEntries,
    `    ],`,
    ...(plan.includeAppleTouch
      ? [
          `    apple: [`,
          `      { url: "${prefix}apple-touch-icon.png", sizes: "180x180", type: "image/png" },`,
          `    ],`,
        ]
      : []),
    `  },`,
    `  manifest: "${prefix}site.webmanifest",`,
    `};`,
  ];

  return lines.join("\n");
}

export interface MasterBuffersInput {
  masterRgba: ArrayBuffer;
  masterSize: number;
  iosMasterRgba?: ArrayBuffer | null;
  iosMasterSize?: number;
  maskableMasterRgba?: ArrayBuffer | null;
  maskableMasterSize?: number;
  originalSvgText?: string | null;
  design: FaviconDesignSettings;
  packageConfig: FaviconPackageConfig;
}

export interface SerializedGeneratedFile {
  name: string;
  kind: FaviconGeneratedFile["kind"];
  mimeType: string;
  dimensionsLabel: string;
  purposeLabel: string;
  buffer: ArrayBuffer;
}

export interface WorkerFaviconResultPayload {
  zipBuffer: ArrayBuffer;
  files: SerializedGeneratedFile[];
  previews: Array<{ size: number; label: string; buffer: ArrayBuffer }>;
  iosPreviewBuffer: ArrayBuffer | null;
  htmlSnippet: string;
  manifestJson: string;
  browserConfigXml: string | null;
  nextjsSnippet: string;
  durationMs: number;
}

function toTransferredBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}

export interface LiveFaviconPreviewsResult {
  previews: Array<{
    size: number;
    label: string;
    blob: Blob;
    unsharpenedBlob?: Blob;
  }>;
  iosPreviewBlob: Blob;
  maskablePreviewBlob: Blob | null;
}

/**
 * Generates fast live preview PNG blobs (`16`, `32`, `48`, `180`, plus iOS & optional
 * maskable previews) from an already-decoded drawable without invoking OxiPNG WASM or JSZip.
 */
export async function renderLiveFaviconPreviews(params: {
  drawable: ImageBitmap | HTMLImageElement;
  srcWidth: number;
  srcHeight: number;
  design: FaviconDesignSettings;
  packageConfig: FaviconPackageConfig;
  hasSvgSource: boolean;
}): Promise<LiveFaviconPreviewsResult> {
  const { drawable, srcWidth, srcHeight, design, packageConfig, hasSvgSource } =
    params;
  const plan = resolveFaviconPackagePlan(packageConfig, hasSvgSource);

  const master = composeMasterIconImageData(
    drawable,
    srcWidth,
    srcHeight,
    PREVIEW_MASTER_SIZE,
    design,
  );
  const pyramid = buildSquareMipmapExtractor(master);

  try {
    const previewDefs = [
      { size: 16, label: "Browser Tab", includeUnsharpened: true },
      { size: 32, label: "Standard PNG", includeUnsharpened: true },
      { size: 48, label: "Google / Shortcut", includeUnsharpened: false },
      { size: 180, label: "Apple Touch", includeUnsharpened: false },
    ] as const;

    const previews = await Promise.all(
      previewDefs.map(async (item) => {
        const processed = pyramid.extract(item.size, design.sharpen);
        const blob = uint8ToPngBlob(
          await encodePngBytesFromImageData(processed, false),
        );
        let unsharpenedBlob: Blob | undefined;
        if (item.includeUnsharpened && design.sharpen !== "off") {
          const raw = pyramid.extract(item.size, "off");
          unsharpenedBlob = uint8ToPngBlob(
            await encodePngBytesFromImageData(raw, false),
          );
        }
        return {
          size: item.size,
          label: item.label,
          blob,
          unsharpenedBlob,
        };
      }),
    );

    let iosPreviewBlob: Blob;
    if (
      design.iosOpaqueBackground &&
      (design.backgroundMode === "transparent" || design.shape !== "square")
    ) {
      const iosMaster = composeMasterIconImageData(
        drawable,
        srcWidth,
        srcHeight,
        FAVICON_APPLE_TOUCH_SIZE,
        design,
        {
          overrideSolidBackground: normalizeHexColor(
            design.iosBackgroundColor,
            "#ffffff",
          ),
          overrideShape: "square",
        },
      );
      iosPreviewBlob = uint8ToPngBlob(
        await encodePngBytesFromImageData(iosMaster, false),
      );
    } else {
      iosPreviewBlob = previews.find((p) => p.size === 180)!.blob;
    }

    let maskablePreviewBlob: Blob | null = null;
    if (plan.includeMaskable512) {
      const maskableBg =
        design.backgroundMode === "solid"
          ? design.backgroundColor
          : packageConfig.manifestBackgroundColor;
      const maskableMaster = composeMasterIconImageData(
        drawable,
        srcWidth,
        srcHeight,
        128,
        design,
        {
          overrideSolidBackground: normalizeHexColor(maskableBg, "#ffffff"),
          overrideShape: "square",
          extraPaddingPercent: 12,
        },
      );
      maskablePreviewBlob = uint8ToPngBlob(
        await encodePngBytesFromImageData(maskableMaster, false),
      );
    }

    return {
      previews,
      iosPreviewBlob,
      maskablePreviewBlob,
    };
  } finally {
    pyramid.dispose();
  }
}

/**
 * Pure worker-safe generation core: takes 1024px RGBA master buffers, builds a
 * progressive mipmap pyramid, applies premultiplied small-icon sharpening, runs
 * OxiPNG optimization, packs `favicon.ico`, builds config files, and packages ZIP.
 */
export async function generateFaviconArtifactsFromMasters(
  input: MasterBuffersInput,
): Promise<WorkerFaviconResultPayload> {
  const startedAt = performance.now();
  const hasSvgSource = Boolean(input.originalSvgText);
  const plan = resolveFaviconPackagePlan(input.packageConfig, hasSvgSource);

  const masterData = new ImageData(
    new Uint8ClampedArray(input.masterRgba),
    input.masterSize,
    input.masterSize,
  );
  const pyramid = buildSquareMipmapExtractor(masterData);

  const iosMaster =
    input.iosMasterRgba && input.iosMasterSize
      ? new ImageData(
          new Uint8ClampedArray(input.iosMasterRgba),
          input.iosMasterSize,
          input.iosMasterSize,
        )
      : null;
  const iosPyramid = iosMaster ? buildSquareMipmapExtractor(iosMaster) : null;

  const maskableMaster =
    input.maskableMasterRgba && input.maskableMasterSize
      ? new ImageData(
          new Uint8ClampedArray(input.maskableMasterRgba),
          input.maskableMasterSize,
          input.maskableMasterSize,
        )
      : null;
  const maskablePyramid = maskableMaster
    ? buildSquareMipmapExtractor(maskableMaster)
    : null;

  const generatedFiles: SerializedGeneratedFile[] = [];
  const encodedPngBySize = new Map<number, Uint8Array>();
  const imageDataBySize = new Map<number, ImageData>();

  try {
    const neededMainSizes = new Set<number>([
      ...plan.standardPngSizes,
      ...plan.customPngSizes,
      ...plan.icoSizes,
      ...(plan.includeAndroid192 ? [192] : []),
      ...(plan.includeAndroid512 ? [512] : []),
      ...(plan.includeMsTile ? [FAVICON_MSTILE_SIZE] : []),
      ...(!iosPyramid && plan.includeAppleTouch ? [FAVICON_APPLE_TOUCH_SIZE] : []),
      // Always generate 16/32/48/180 for live previews even if omitted from ZIP
      16,
      32,
      48,
      180,
    ]);

    const sortedSizes = Array.from(neededMainSizes).sort((a, b) => b - a);
    for (const size of sortedSizes) {
      const iconData = pyramid.extract(size, input.design.sharpen);
      imageDataBySize.set(size, iconData);
      const pngBytes = await encodePngBytesFromImageData(iconData, true);
      encodedPngBySize.set(size, pngBytes);
    }

    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    const textEncoder = new TextEncoder();

    const addFile = (file: SerializedGeneratedFile, compressText = false) => {
      generatedFiles.push(file);
      zip.file(file.name, file.buffer, {
        compression: compressText ? "DEFLATE" : "STORE",
      });
    };

    // 1. Standard PNGs
    for (const size of plan.standardPngSizes) {
      const bytes = encodedPngBySize.get(size);
      if (!bytes) continue;
      const purpose =
        size === 16
          ? "Browser tab (standard)"
          : size === 32
            ? "Browser tab (Retina) & desktop"
            : size === 48
              ? "Google Search & taskbar"
              : size === 64
                ? "Desktop shortcut"
                : "High-res desktop icon";
      addFile({
        name: `favicon-${size}x${size}.png`,
        kind: "png",
        mimeType: "image/png",
        dimensionsLabel: `${size}×${size}`,
        purposeLabel: purpose,
        buffer: toTransferredBuffer(bytes),
      });
    }

    // 2. Custom PNG sizes
    for (const size of plan.customPngSizes) {
      const bytes = encodedPngBySize.get(size);
      if (!bytes) continue;
      addFile({
        name: `icon-${size}x${size}.png`,
        kind: "png",
        mimeType: "image/png",
        dimensionsLabel: `${size}×${size}`,
        purposeLabel: "Custom PNG icon",
        buffer: toTransferredBuffer(bytes),
      });
    }

    // 3. Apple Touch Icon
    let iosPreviewBuffer: ArrayBuffer | null = null;
    if (plan.includeAppleTouch) {
      let appleBytes: Uint8Array | undefined;
      if (iosPyramid) {
        const iosData = iosPyramid.extract(FAVICON_APPLE_TOUCH_SIZE, input.design.sharpen);
        appleBytes = await encodePngBytesFromImageData(iosData, true);
      } else {
        appleBytes = encodedPngBySize.get(FAVICON_APPLE_TOUCH_SIZE);
      }
      if (appleBytes) {
        const copy = toTransferredBuffer(appleBytes);
        iosPreviewBuffer = copy.slice(0);
        addFile({
          name: "apple-touch-icon.png",
          kind: "png",
          mimeType: "image/png",
          dimensionsLabel: "180×180",
          purposeLabel: "iOS Safari & Home Screen",
          buffer: copy,
        });
      }
    }

    // 4. Android Chrome PWA icons
    if (plan.includeAndroid192) {
      const bytes = encodedPngBySize.get(192);
      if (bytes) {
        addFile({
          name: "android-chrome-192x192.png",
          kind: "png",
          mimeType: "image/png",
          dimensionsLabel: "192×192",
          purposeLabel: "Android Chrome & PWA",
          buffer: toTransferredBuffer(bytes),
        });
      }
    }
    if (plan.includeAndroid512) {
      const bytes = encodedPngBySize.get(512);
      if (bytes) {
        addFile({
          name: "android-chrome-512x512.png",
          kind: "png",
          mimeType: "image/png",
          dimensionsLabel: "512×512",
          purposeLabel: "PWA splash & install icon",
          buffer: toTransferredBuffer(bytes),
        });
      }
    }

    // 5. Optional Maskable PWA icon (512x512 safe-zone padded)
    if (plan.includeMaskable512) {
      const maskableData = maskablePyramid
        ? maskablePyramid.extract(FAVICON_MASKABLE_SIZE, input.design.sharpen)
        : pyramid.extract(FAVICON_MASKABLE_SIZE, input.design.sharpen);
      const maskableBytes = await encodePngBytesFromImageData(maskableData, true);
      addFile({
        name: "icon-512-maskable.png",
        kind: "png",
        mimeType: "image/png",
        dimensionsLabel: "512×512",
        purposeLabel: "Android adaptive maskable icon",
        buffer: toTransferredBuffer(maskableBytes),
      });
    }

    // 6. Windows Tile PNG
    if (plan.includeMsTile) {
      const bytes = encodedPngBySize.get(FAVICON_MSTILE_SIZE);
      if (bytes) {
        addFile({
          name: "mstile-150x150.png",
          kind: "png",
          mimeType: "image/png",
          dimensionsLabel: "150×150",
          purposeLabel: "Windows pinned tile",
          buffer: toTransferredBuffer(bytes),
        });
      }
    }

    // 7. Multi-resolution favicon.ico
    if (plan.icoSizes.length > 0) {
      const icoFrames: ClientIcoFrameInput[] = [];
      for (const size of plan.icoSizes) {
        const data = imageDataBySize.get(size);
        const pngBytes = encodedPngBySize.get(size);
        if (!data) continue;
        icoFrames.push({
          width: size,
          height: size,
          imageData: data,
          pngBytes: size >= 128 ? pngBytes : undefined,
        });
      }
      const icoBytes = createClientIcoBytes(icoFrames);
      addFile({
        name: "favicon.ico",
        kind: "ico",
        mimeType: "image/x-icon",
        dimensionsLabel: `${plan.icoSizes[0]}–${plan.icoSizes[plan.icoSizes.length - 1]}px (${plan.icoSizes.length} frames)`,
        purposeLabel: "Universal desktop & legacy browsers",
        buffer: toTransferredBuffer(icoBytes),
      });
    }

    // 8. Vector favicon.svg (when SVG source uploaded)
    if (plan.includeSvg && input.originalSvgText) {
      const composedSvg = buildComposedFaviconSvg(
        input.originalSvgText,
        input.design,
      );
      const svgBytes = textEncoder.encode(composedSvg);
      addFile(
        {
          name: "favicon.svg",
          kind: "svg",
          mimeType: "image/svg+xml",
          dimensionsLabel: "Vector",
          purposeLabel: "Scalable modern browser icon",
          buffer: toTransferredBuffer(svgBytes),
        },
        true,
      );
    }

    // 9. site.webmanifest
    const manifestJson = buildSiteManifestJson(input.packageConfig, plan);
    addFile(
      {
        name: "site.webmanifest",
        kind: "manifest",
        mimeType: "application/manifest+json",
        dimensionsLabel: "JSON",
        purposeLabel: "Web App / PWA manifest",
        buffer: toTransferredBuffer(textEncoder.encode(`${manifestJson}\n`)),
      },
      true,
    );

    // 10. browserconfig.xml
    const browserConfigXml = buildBrowserConfigXml(input.packageConfig, plan);
    if (browserConfigXml) {
      addFile(
        {
          name: "browserconfig.xml",
          kind: "xml",
          mimeType: "application/xml",
          dimensionsLabel: "XML",
          purposeLabel: "Windows tile configuration",
          buffer: toTransferredBuffer(textEncoder.encode(`${browserConfigXml}\n`)),
        },
        true,
      );
    }

    // 11. HTML snippet
    const htmlSnippet = buildFaviconHtmlSnippet(input.packageConfig, plan);
    addFile(
      {
        name: "favicon-html-snippet.html",
        kind: "html",
        mimeType: "text/html",
        dimensionsLabel: "HTML",
        purposeLabel: "Ready-to-paste <head> tags",
        buffer: toTransferredBuffer(textEncoder.encode(`${htmlSnippet}\n`)),
      },
      true,
    );

    const nextjsSnippet = buildNextjsMetadataSnippet(input.packageConfig, plan);

    const zipBytes = await zip.generateAsync({ type: "uint8array" });

    const previews = [
      { size: 16, label: "Browser Tab" },
      { size: 32, label: "Standard PNG" },
      { size: 48, label: "Google / Shortcut" },
      { size: 180, label: "Apple Touch" },
    ].map(({ size, label }) => ({
      size,
      label,
      buffer: toTransferredBuffer(encodedPngBySize.get(size)!),
    }));

    return {
      zipBuffer: toTransferredBuffer(zipBytes),
      files: generatedFiles,
      previews,
      iosPreviewBuffer,
      htmlSnippet,
      manifestJson,
      browserConfigXml,
      nextjsSnippet,
      durationMs: Math.round(performance.now() - startedAt),
    };
  } finally {
    pyramid.dispose();
    iosPyramid?.dispose();
    maskablePyramid?.dispose();
  }
}
