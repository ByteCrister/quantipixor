import { optimizeSvgBytes } from "@/utils/image/compressors/engine/optimizeSvg";

export interface ParsedSvgInfo {
  width: number;
  height: number;
  minX: number;
  minY: number;
  viewBoxWidth: number;
  viewBoxHeight: number;
  hasViewBox: boolean;
  openTagStart: number;
  openTagEnd: number;
  rawAttrs: string;
}

export interface SvgFaviconDesignOptions {
  fitMode: "contain" | "cover";
  zoom: number;
  offsetX: number;
  offsetY: number;
  paddingPercent: number;
  shape: "square" | "rounded" | "squircle" | "circle";
  backgroundMode: "transparent" | "solid";
  backgroundColor: string;
}

function parseSvgNumericLength(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.endsWith("%")) return null;
  const match = /^([0-9]+(?:\.[0-9]+)?)(px|pt|pc|in|cm|mm)?$/i.exec(trimmed);
  if (!match) return null;
  const num = Number.parseFloat(match[1]!);
  if (!Number.isFinite(num) || num <= 0) return null;
  const unit = match[2]?.toLowerCase() ?? "px";
  switch (unit) {
    case "pt":
      return num * (96 / 72);
    case "pc":
      return num * 16;
    case "in":
      return num * 96;
    case "cm":
      return num * (96 / 2.54);
    case "mm":
      return num * (96 / 25.4);
    default:
      return num;
  }
}

/**
 * Extracts `<svg>` opening tag geometry (`width`, `height`, `viewBox`) safely.
 * Returns `null` if the text does not contain a valid `<svg>` element.
 */
export function parseSvgInfo(svgText: string): ParsedSvgInfo | null {
  const openMatch = /<svg\b([^>]*)>/i.exec(svgText);
  if (!openMatch) return null;

  const attrs = openMatch[1] ?? "";
  const wMatch = /\bwidth\s*=\s*["']([^"']+)["']/i.exec(attrs);
  const hMatch = /\bheight\s*=\s*["']([^"']+)["']/i.exec(attrs);
  const vbMatch = /\bviewBox\s*=\s*["']([^"']+)["']/i.exec(attrs);

  const parsedW = parseSvgNumericLength(wMatch?.[1]);
  const parsedH = parseSvgNumericLength(hMatch?.[1]);

  let minX = 0;
  let minY = 0;
  let vbW: number | null = null;
  let vbH: number | null = null;

  if (vbMatch?.[1]) {
    const parts = vbMatch[1]
      .trim()
      .split(/[\s,]+/)
      .map((n) => Number.parseFloat(n));
    if (
      parts.length === 4 &&
      parts.every((n) => Number.isFinite(n)) &&
      parts[2]! > 0 &&
      parts[3]! > 0
    ) {
      minX = parts[0]!;
      minY = parts[1]!;
      vbW = parts[2]!;
      vbH = parts[3]!;
    }
  }

  const width = Math.max(1, parsedW ?? vbW ?? 512);
  const height = Math.max(1, parsedH ?? vbH ?? (vbW ? vbW : 512));

  return {
    width,
    height,
    minX,
    minY,
    viewBoxWidth: vbW ?? width,
    viewBoxHeight: vbH ?? height,
    hasViewBox: vbW !== null && vbH !== null,
    openTagStart: openMatch.index,
    openTagEnd: openMatch.index + openMatch[0].length,
    rawAttrs: attrs,
  };
}

function setOrReplaceSvgAttr(attrs: string, name: string, value: string): string {
  const pattern = new RegExp(`\\b${name}\\s*=\\s*["'][^"']*["']`, "i");
  if (pattern.test(attrs)) {
    return attrs.replace(pattern, `${name}="${value}"`);
  }
  return `${attrs} ${name}="${value}"`;
}

/**
 * Creates a high-resolution sized SVG Blob (max side `targetMaxSide`, default 1024px)
 * with explicit `width`, `height`, and `viewBox` so Chrome, Firefox, and Safari all
 * rasterize vector artwork at crisp full resolution instead of 16px or 300x150.
 */
export function createHighResSvgBlob(
  svgText: string,
  targetMaxSide = 1024,
): { blob: Blob; width: number; height: number } | null {
  const info = parseSvgInfo(svgText);
  if (!info) return null;

  const longest = Math.max(info.width, info.height);
  const scale = longest > 0 ? targetMaxSide / longest : 1;
  const outW = Math.max(1, Math.round(info.width * scale));
  const outH = Math.max(1, Math.round(info.height * scale));

  let attrs = info.rawAttrs;
  if (!info.hasViewBox) {
    attrs += ` viewBox="${info.minX} ${info.minY} ${info.viewBoxWidth} ${info.viewBoxHeight}"`;
  }
  attrs = setOrReplaceSvgAttr(attrs, "width", String(outW));
  attrs = setOrReplaceSvgAttr(attrs, "height", String(outH));
  if (!/\bxmlns\s*=/i.test(attrs)) {
    attrs += ` xmlns="http://www.w3.org/2000/svg"`;
  }

  const updated =
    svgText.slice(0, info.openTagStart) +
    `<svg${attrs}>` +
    svgText.slice(info.openTagEnd);

  return {
    blob: new Blob([updated], { type: "image/svg+xml" }),
    width: outW,
    height: outH,
  };
}

function escapeXmlAttr(value: string): string {
  return value.replace(/[<>&"']/g, "");
}

function buildSvgClipPathContent(
  shape: SvgFaviconDesignOptions["shape"],
  size = 512,
): string {
  if (shape === "circle") {
    const r = size / 2;
    return `<circle cx="${r}" cy="${r}" r="${r}"/>`;
  }
  if (shape === "rounded") {
    const r = Math.round(size * 0.18);
    return `<rect x="0" y="0" width="${size}" height="${size}" rx="${r}" ry="${r}"/>`;
  }
  if (shape === "squircle") {
    const r = Math.round(size * 0.24);
    return `<rect x="0" y="0" width="${size}" height="${size}" rx="${r}" ry="${r}"/>`;
  }
  return `<rect x="0" y="0" width="${size}" height="${size}"/>`;
}

/**
 * Generates the final `favicon.svg` string from an uploaded SVG.
 * - When framing is unstyled square 1:1 with no padding/bg/zoom/crop, preserves
 *   and minifies the original vector SVG cleanly (ensuring `viewBox` is present).
 * - When background fill, corner clipping, padding, or crop/zoom/pan are applied,
 *   wraps the original vector cleanly inside a square `viewBox="0 0 512 512"` SVG
 *   so `favicon.svg` matches the exported PNG and ICO icons.
 */
export function buildComposedFaviconSvg(
  svgText: string,
  design: SvgFaviconDesignOptions,
): string {
  const info = parseSvgInfo(svgText);
  if (!info) return svgText;

  const isNeutralFraming =
    Math.abs(design.zoom - 1) < 0.001 &&
    Math.abs(design.offsetX) < 0.01 &&
    Math.abs(design.offsetY) < 0.01 &&
    design.paddingPercent === 0 &&
    design.shape === "square" &&
    design.backgroundMode === "transparent" &&
    Math.abs(info.viewBoxWidth - info.viewBoxHeight) < 0.01;

  if (isNeutralFraming) {
    let normalized = svgText;
    if (!info.hasViewBox) {
      const attrs =
        info.rawAttrs +
        ` viewBox="${info.minX} ${info.minY} ${info.viewBoxWidth} ${info.viewBoxHeight}"`;
      normalized =
        svgText.slice(0, info.openTagStart) +
        `<svg${attrs}>` +
        svgText.slice(info.openTagEnd);
    }
    const rawBytes = new TextEncoder().encode(normalized);
    const optimized = optimizeSvgBytes(rawBytes);
    return optimized ? new TextDecoder().decode(optimized) : normalized;
  }

  const size = 512;
  const pad = (design.paddingPercent / 100) * size;
  const innerSize = Math.max(1, size - 2 * pad);
  const srcW = info.width;
  const srcH = info.height;

  const baseScale =
    design.fitMode === "cover"
      ? Math.max(innerSize / srcW, innerSize / srcH)
      : Math.min(innerSize / srcW, innerSize / srcH);

  const drawW = srcW * baseScale * design.zoom;
  const drawH = srcH * baseScale * design.zoom;
  const cx = size / 2 + (design.offsetX / 100) * size;
  const cy = size / 2 + (design.offsetY / 100) * size;
  const drawX = cx - drawW / 2;
  const drawY = cy - drawH / 2;

  const closeMatch = /<\/svg\s*>/gi;
  let closeIdx = -1;
  let match: RegExpExecArray | null;
  while ((match = closeMatch.exec(svgText)) !== null) {
    closeIdx = match.index;
  }
  const innerMarkup =
    closeIdx > info.openTagEnd
      ? svgText.slice(info.openTagEnd, closeIdx)
      : svgText.slice(info.openTagEnd);

  let nestedAttrs = info.rawAttrs;
  // Strip outer width/height/x/y so nested placement uses exact computed coordinates
  nestedAttrs = nestedAttrs
    .replace(/\s+\b(?:x|y|width|height)\s*=\s*["'][^"']*["']/gi, "")
    .trim();
  if (!info.hasViewBox) {
    nestedAttrs = `${nestedAttrs} viewBox="${info.minX} ${info.minY} ${info.viewBoxWidth} ${info.viewBoxHeight}"`.trim();
  }

  const useClip = design.shape !== "square";
  const clipId = "qx-favicon-shape-clip";
  const clipShape = buildSvgClipPathContent(design.shape, size);
  const bgColor = escapeXmlAttr(design.backgroundColor || "#ffffff");

  const bgRect =
    design.backgroundMode === "solid"
      ? `<rect x="0" y="0" width="${size}" height="${size}" fill="${bgColor}"/>`
      : "";

  const nestedSvg = `<svg ${nestedAttrs} x="${drawX.toFixed(2)}" y="${drawY.toFixed(2)}" width="${drawW.toFixed(2)}" height="${drawH.toFixed(2)}">${innerMarkup}</svg>`;

  const wrapped = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">`,
    useClip ? `<defs><clipPath id="${clipId}">${clipShape}</clipPath></defs>` : "",
    useClip ? `<g clip-path="url(#${clipId})">${bgRect}${nestedSvg}</g>` : `${bgRect}${nestedSvg}`,
    `</svg>`,
  ]
    .filter(Boolean)
    .join("");

  const bytes = new TextEncoder().encode(wrapped);
  const optimized = optimizeSvgBytes(bytes);
  return optimized ? new TextDecoder().decode(optimized) : wrapped;
}
