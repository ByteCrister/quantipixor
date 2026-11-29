import { getEffectiveImageMime } from "@/const/image-extensions.const";

export type AnimationKind = "gif" | "apng" | "webp" | "avif" | null;

export interface ImageBinaryInfo {
  canonicalMime: string;
  isAnimated: boolean;
  animationKind: AnimationKind;
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  let out = "";
  const end = Math.min(bytes.length, start + length);
  for (let i = start; i < end; i++) {
    out += String.fromCharCode(bytes[i]!);
  }
  return out;
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset]! << 24) |
      (bytes[offset + 1]! << 16) |
      (bytes[offset + 2]! << 8) |
      bytes[offset + 3]!) >>>
    0
  );
}

function startsWithBytes(bytes: Uint8Array, sig: readonly number[]): boolean {
  if (bytes.length < sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[i] !== sig[i]) return false;
  }
  return true;
}

/**
 * Inspects PNG chunks via minimal slice reads to detect APNG (`acTL` before `IDAT`).
 */
async function detectApng(file: File): Promise<boolean> {
  let offset = 8;
  const maxChunks = 64;

  for (let i = 0; i < maxChunks && offset + 8 <= file.size; i++) {
    const chunkHeader = new Uint8Array(
      await file.slice(offset, offset + 8).arrayBuffer(),
    );
    if (chunkHeader.length < 8) break;
    const len = readUint32BE(chunkHeader, 0);
    const type = readAscii(chunkHeader, 4, 4);

    if (type === "acTL") return true;
    if (type === "IDAT" || type === "IEND") return false;

    // 4 bytes length + 4 bytes type + payload + 4 bytes CRC
    const nextOffset = offset + 12 + len;
    if (nextOffset <= offset) break;
    offset = nextOffset;
  }

  return false;
}

/**
 * Walks GIF blocks to detect whether there are 2+ image frames.
 */
function detectAnimatedGif(bytes: Uint8Array): boolean {
  if (bytes.length < 13) return false;
  let offset = 6; // Skip GIF87a / GIF89a
  const packed = bytes[offset + 4]!;
  offset += 7; // Logical Screen Descriptor

  // Skip Global Color Table if present
  if ((packed & 0x80) !== 0) {
    const gctSize = 3 * (1 << ((packed & 0x07) + 1));
    offset += gctSize;
  }

  let frameCount = 0;
  const skipSubBlocks = (pos: number): number => {
    let p = pos;
    while (p < bytes.length) {
      const blockLen = bytes[p++]!;
      if (blockLen === 0) break;
      p += blockLen;
    }
    return p;
  };

  while (offset < bytes.length) {
    const introducer = bytes[offset++]!;
    if (introducer === 0x3b) break; // Trailer
    if (introducer === 0x21) {
      // Extension block
      if (offset >= bytes.length) break;
      offset++; // extension label
      offset = skipSubBlocks(offset);
      continue;
    }
    if (introducer === 0x2c) {
      // Image Descriptor
      frameCount++;
      if (frameCount > 1) return true;
      if (offset + 9 > bytes.length) break;
      const imgPacked = bytes[offset + 8]!;
      offset += 9;
      if ((imgPacked & 0x80) !== 0) {
        offset += 3 * (1 << ((imgPacked & 0x07) + 1));
      }
      if (offset >= bytes.length) break;
      offset++; // LZW Minimum Code Size
      offset = skipSubBlocks(offset);
      continue;
    }
    // Unrecognized block byte; bail gracefully.
    break;
  }

  return false;
}

function detectAnimatedWebp(header: Uint8Array): boolean {
  if (header.length < 24) return false;
  if (readAscii(header, 0, 4) !== "RIFF" || readAscii(header, 8, 4) !== "WEBP") {
    return false;
  }
  if (readAscii(header, 12, 4) === "VP8X") {
    const flags = header[20]!;
    return (flags & 0x02) !== 0;
  }
  return false;
}

function detectIsoBmffMimeAndAnimation(header: Uint8Array): {
  mime: string | null;
  isAnimated: boolean;
} {
  if (header.length < 16 || readAscii(header, 4, 4) !== "ftyp") {
    return { mime: null, isAnimated: false };
  }

  const boxSize = Math.min(header.length, readUint32BE(header, 0));
  const major = readAscii(header, 8, 4);
  const brands: string[] = [major];
  for (let pos = 16; pos + 4 <= boxSize; pos += 4) {
    brands.push(readAscii(header, pos, 4));
  }

  if (brands.includes("avis")) {
    return { mime: "image/avif", isAnimated: true };
  }
  if (brands.includes("avif")) {
    return { mime: "image/avif", isAnimated: false };
  }
  if (brands.some((b) => b === "heic" || b === "heix" || b === "mif1")) {
    return { mime: "image/heic", isAnimated: false };
  }
  if (brands.includes("heif")) {
    return { mime: "image/heif", isAnimated: false };
  }
  return { mime: null, isAnimated: false };
}

function looksLikeSvg(header: Uint8Array): boolean {
  const sample = new TextDecoder("utf-8", { fatal: false })
    .decode(header.subarray(0, Math.min(512, header.length)))
    .trimStart()
    .toLowerCase();
  return (
    sample.startsWith("<svg") ||
    (sample.startsWith("<?xml") && sample.includes("<svg")) ||
    sample.startsWith("<!doctype svg")
  );
}

/**
 * Inspects file magic bytes and animation headers without decoding full pixel buffers.
 */
export async function inspectImageBinary(
  file: File,
  fallbackMime?: string,
): Promise<ImageBinaryInfo> {
  const declaredMime =
    getEffectiveImageMime(file) ??
    (fallbackMime?.trim() || file.type?.split(";")[0]?.trim() || "image/png");

  const headSlice = new Uint8Array(
    await file.slice(0, Math.min(512, file.size)).arrayBuffer(),
  );

  // 1. JPEG
  if (startsWithBytes(headSlice, [0xff, 0xd8, 0xff])) {
    return { canonicalMime: "image/jpeg", isAnimated: false, animationKind: null };
  }

  // 2. PNG / APNG
  if (
    startsWithBytes(headSlice, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  ) {
    const isAnimated = await detectApng(file);
    return {
      canonicalMime: isAnimated ? "image/apng" : "image/png",
      isAnimated,
      animationKind: isAnimated ? "apng" : null,
    };
  }

  // 3. GIF87a / GIF89a
  if (
    readAscii(headSlice, 0, 6) === "GIF87a" ||
    readAscii(headSlice, 0, 6) === "GIF89a"
  ) {
    const fullBytes = new Uint8Array(await file.arrayBuffer());
    const isAnimated = detectAnimatedGif(fullBytes);
    return {
      canonicalMime: "image/gif",
      isAnimated,
      animationKind: isAnimated ? "gif" : null,
    };
  }

  // 4. WebP
  if (
    readAscii(headSlice, 0, 4) === "RIFF" &&
    readAscii(headSlice, 8, 4) === "WEBP"
  ) {
    const isAnimated = detectAnimatedWebp(headSlice);
    return {
      canonicalMime: "image/webp",
      isAnimated,
      animationKind: isAnimated ? "webp" : null,
    };
  }

  // 5. ISO BMFF (AVIF / HEIC / HEIF)
  const iso = detectIsoBmffMimeAndAnimation(headSlice);
  if (iso.mime) {
    return {
      canonicalMime: iso.mime,
      isAnimated: iso.isAnimated,
      animationKind: iso.isAnimated ? "avif" : null,
    };
  }

  // 6. BMP
  if (startsWithBytes(headSlice, [0x42, 0x4d])) {
    return { canonicalMime: "image/bmp", isAnimated: false, animationKind: null };
  }

  // 7. ICO / CUR
  if (
    startsWithBytes(headSlice, [0x00, 0x00, 0x01, 0x00]) ||
    startsWithBytes(headSlice, [0x00, 0x00, 0x02, 0x00])
  ) {
    return { canonicalMime: "image/x-icon", isAnimated: false, animationKind: null };
  }

  // 8. TIFF (II* or MM*)
  if (
    startsWithBytes(headSlice, [0x49, 0x49, 0x2a, 0x00]) ||
    startsWithBytes(headSlice, [0x4d, 0x4d, 0x00, 0x2a])
  ) {
    return { canonicalMime: "image/tiff", isAnimated: false, animationKind: null };
  }

  // 9. SVG
  if (declaredMime === "image/svg+xml" || looksLikeSvg(headSlice)) {
    return {
      canonicalMime: "image/svg+xml",
      isAnimated: false,
      animationKind: null,
    };
  }

  return {
    canonicalMime: declaredMime,
    isAnimated: false,
    animationKind: null,
  };
}
