import {
  canvasSurfaceToBlob,
  createCanvasSurface,
  decodeImageDrawable,
  releaseCanvasSurface,
  type CanvasSurface,
} from "@/utils/image/shared/canvasHelpers";
import { encodeLosslessPng } from "@/utils/image/shared/wasmCodecs";
import { createClientIcoBlob, type ClientIcoFrameInput } from "./createClientIcoBlob";

export const FAVICON_PNG_FILES = [
  { size: 16, name: "favicon-16x16.png" },
  { size: 32, name: "favicon-32x32.png" },
  { size: 48, name: "favicon-48x48.png" },
  { size: 64, name: "favicon-64x64.png" },
  { size: 128, name: "favicon-128x128.png" },
  { size: 180, name: "apple-touch-icon.png" },
  { size: 192, name: "android-chrome-192x192.png" },
  { size: 512, name: "android-chrome-512x512.png" },
] as const;

export const FAVICON_ICO_SIZES = [16, 32, 48, 64, 128, 256] as const;
export const FAVICON_MSTILE_SIZE = 150;

export interface FaviconGenerateOptions {
  croppedBlob: Blob;
  originalSvgFile?: File | null;
  appName?: string;
  themeColor?: string;
}

export interface FaviconPreviewAsset {
  size: number;
  label: string;
  blob: Blob;
}

export interface FaviconPackageResult {
  zipBlob: Blob;
  previews: FaviconPreviewAsset[];
  htmlSnippet: string;
  fileCount: number;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Applies a subtle 3x3 unsharp contrast pass to RGB channels (leaving alpha
 * untouched) so 16x16 and 32x32 favicons stay crisp instead of muddy.
 */
function sharpenSmallIcon(imageData: ImageData, strength = 0.22): ImageData {
  const { width, height, data } = imageData;
  if (width < 4 || height < 4) return imageData;

  const out = new Uint8ClampedArray(data);
  const centerWeight = 1 + 4 * strength;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      // Skip fully transparent pixels to avoid edge ringing
      if (data[idx + 3]! === 0) continue;

      const top = ((y - 1) * width + x) * 4;
      const bottom = ((y + 1) * width + x) * 4;
      const left = (y * width + (x - 1)) * 4;
      const right = (y * width + (x + 1)) * 4;

      for (let c = 0; c < 3; c++) {
        const val =
          data[idx + c]! * centerWeight -
          (data[top + c]! +
            data[bottom + c]! +
            data[left + c]! +
            data[right + c]!) *
            strength;
        out[idx + c] = clampByte(val);
      }
    }
  }

  return new ImageData(out, width, height);
}

/**
 * Resizes a square source drawable to `targetSize x targetSize` using multi-step
 * 2x halving downscaling for crisp aliasing-free small icons.
 */
function renderSquareIcon(
  source: ImageBitmap | HTMLImageElement,
  srcW: number,
  srcH: number,
  targetSize: number,
): ImageData {
  // First normalize to square cover crop if source wasn't strictly 1:1
  const side = Math.min(srcW, srcH);
  const sx = Math.floor((srcW - side) / 2);
  const sy = Math.floor((srcH - side) / 2);

  let curSize = Math.max(targetSize, Math.min(1024, side));
  let { canvas: curCanvas, ctx: curCtx } = createCanvasSurface(curSize, curSize, {
    willReadFrequently: true,
  });
  curCtx.imageSmoothingEnabled = true;
  curCtx.imageSmoothingQuality = "high";
  curCtx.drawImage(source, sx, sy, side, side, 0, 0, curSize, curSize);

  while (curSize * 0.5 > targetSize) {
    const nextSize = Math.max(targetSize, Math.floor(curSize * 0.5));
    const { canvas: nextCanvas, ctx: nextCtx } = createCanvasSurface(
      nextSize,
      nextSize,
      { willReadFrequently: true },
    );
    nextCtx.imageSmoothingEnabled = true;
    nextCtx.imageSmoothingQuality = "high";
    nextCtx.drawImage(curCanvas as CanvasImageSource, 0, 0, nextSize, nextSize);
    releaseCanvasSurface(curCanvas);
    curCanvas = nextCanvas;
    curCtx = nextCtx;
    curSize = nextSize;
  }

  let finalCanvas: CanvasSurface = curCanvas;
  let finalCtx = curCtx;

  if (curSize !== targetSize) {
    const next = createCanvasSurface(targetSize, targetSize, {
      willReadFrequently: true,
    });
    next.ctx.imageSmoothingEnabled = true;
    next.ctx.imageSmoothingQuality = "high";
    next.ctx.drawImage(
      curCanvas as CanvasImageSource,
      0,
      0,
      targetSize,
      targetSize,
    );
    releaseCanvasSurface(curCanvas);
    finalCanvas = next.canvas;
    finalCtx = next.ctx;
  }

  try {
    const raw = finalCtx.getImageData(0, 0, targetSize, targetSize);
    return targetSize <= 48 ? sharpenSmallIcon(raw, 0.22) : raw;
  } finally {
    releaseCanvasSurface(finalCanvas);
  }
}

async function encodeIconPng(imageData: ImageData): Promise<Blob> {
  try {
    const bytes = await encodeLosslessPng(imageData);
    return new Blob(
      [
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ) as ArrayBuffer,
      ],
      { type: "image/png" },
    );
  } catch {
    const { canvas, ctx } = createCanvasSurface(
      imageData.width,
      imageData.height,
    );
    try {
      ctx.putImageData(imageData, 0, 0);
      return await canvasSurfaceToBlob(canvas, "image/png");
    } finally {
      releaseCanvasSurface(canvas);
    }
  }
}

export function buildFaviconHtmlSnippet(options: {
  includeSvg?: boolean;
  themeColor?: string;
}): string {
  const theme = options.themeColor || "#1856FF";
  const lines = [
    `<link rel="icon" href="/favicon.ico" sizes="any">`,
    options.includeSvg
      ? `<link rel="icon" href="/favicon.svg" type="image/svg+xml">`
      : null,
    `<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">`,
    `<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">`,
    `<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">`,
    `<link rel="manifest" href="/site.webmanifest">`,
    `<meta name="msapplication-TileColor" content="${theme}">`,
    `<meta name="theme-color" content="${theme}">`,
  ].filter((line): line is string => Boolean(line));

  return lines.join("\n");
}

/**
 * Generates a complete, browser-local favicon package (`.ico`, PNGs 16–512,
 * Apple Touch Icon, Android Chrome icons, mstile, `site.webmanifest`,
 * `browserconfig.xml`, and optional `favicon.svg`) and returns the ZIP `Blob`
 * plus live preview assets.
 */
export async function generateFaviconPackageClient(
  options: FaviconGenerateOptions,
): Promise<FaviconPackageResult> {
  const appName = options.appName?.trim() || "My App";
  const themeColor = options.themeColor?.trim() || "#1856FF";
  const allSizes = Array.from(
    new Set([
      ...FAVICON_PNG_FILES.map((s) => s.size),
      ...FAVICON_ICO_SIZES,
      FAVICON_MSTILE_SIZE,
    ]),
  ).sort((a, b) => b - a); // Largest first

  const { drawable, width, height, close } = await decodeImageDrawable(
    options.croppedBlob,
  );

  const imageDataBySize = new Map<number, ImageData>();
  const pngBlobBySize = new Map<number, Blob>();

  try {
    for (const size of allSizes) {
      const iconData = renderSquareIcon(drawable, width, height, size);
      imageDataBySize.set(size, iconData);
      const pngBlob = await encodeIconPng(iconData);
      pngBlobBySize.set(size, pngBlob);
    }
  } finally {
    close();
  }

  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  let fileCount = 0;

  for (const { size, name } of FAVICON_PNG_FILES) {
    const blob = pngBlobBySize.get(size);
    if (blob) {
      zip.file(name, blob);
      fileCount++;
    }
  }

  const mstileBlob = pngBlobBySize.get(FAVICON_MSTILE_SIZE);
  if (mstileBlob) {
    zip.file("mstile-150x150.png", mstileBlob);
    fileCount++;
  }

  const icoFrames: ClientIcoFrameInput[] = [];
  for (const size of FAVICON_ICO_SIZES) {
    const data = imageDataBySize.get(size);
    const pngBlob = pngBlobBySize.get(size);
    if (!data) continue;
    icoFrames.push({
      width: size,
      height: size,
      imageData: data,
      pngBytes:
        size >= 256 && pngBlob
          ? new Uint8Array(await pngBlob.arrayBuffer())
          : undefined,
    });
  }

  const icoBlob = createClientIcoBlob(icoFrames);
  zip.file("favicon.ico", icoBlob);
  fileCount++;

  const includeSvg = Boolean(
    options.originalSvgFile &&
      (options.originalSvgFile.type === "image/svg+xml" ||
        options.originalSvgFile.name.toLowerCase().endsWith(".svg")),
  );
  if (includeSvg && options.originalSvgFile) {
    zip.file("favicon.svg", options.originalSvgFile);
    fileCount++;
  }

  const manifest = {
    name: appName,
    short_name: appName,
    icons: [
      {
        src: "/android-chrome-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/android-chrome-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
    theme_color: themeColor,
    background_color: "#ffffff",
    display: "standalone",
  };
  zip.file("site.webmanifest", JSON.stringify(manifest, null, 2));
  fileCount++;

  const browserConfig = `<?xml version="1.0" encoding="utf-8"?>
<browserconfig>
  <msapplication>
    <tile>
      <square150x150logo src="/mstile-150x150.png"/>
      <TileColor>${themeColor.replace(/[<>&"']/g, "")}</TileColor>
    </tile>
  </msapplication>
</browserconfig>`;
  zip.file("browserconfig.xml", browserConfig);
  fileCount++;

  const htmlSnippet = buildFaviconHtmlSnippet({ includeSvg, themeColor });
  zip.file("favicon-html-snippet.html", `${htmlSnippet}\n`);
  fileCount++;

  const zipBlob = await zip.generateAsync({
    type: "blob",
    compression: "STORE",
  });

  const previews: FaviconPreviewAsset[] = [
    { size: 16, label: "Browser Tab", blob: pngBlobBySize.get(16)! },
    { size: 32, label: "Standard PNG", blob: pngBlobBySize.get(32)! },
    { size: 48, label: "Taskbar / Shortcut", blob: pngBlobBySize.get(48)! },
    { size: 180, label: "Apple Touch", blob: pngBlobBySize.get(180)! },
  ].filter((p) => Boolean(p.blob));

  return {
    zipBlob,
    previews,
    htmlSnippet,
    fileCount,
  };
}
