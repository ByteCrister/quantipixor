/**
 * Replaces the extension of a filename (or appends one if none exists).
 */
export function replaceFileExtension(name: string, ext: string): string {
  const cleanExt = ext.replace(/^\./, "");
  const stripped = name.replace(/\.[^/.]+$/, "");
  return `${stripped}.${cleanExt}`;
}

/**
 * Alias preserved for existing callers (`withExtension`).
 */
export function withExtension(name: string, ext: string): string {
  return replaceFileExtension(name, ext);
}

/**
 * Extracts the lowercase file extension without a leading dot, or `null`.
 */
export function getFileExtension(name: string): string | null {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return null;
  return name.slice(dot + 1).toLowerCase();
}

const ALPHA_CAPABLE_CROP_EXTENSIONS = new Set([
  "png",
  "apng",
  "webp",
  "svg",
  "gif",
  "ico",
  "cur",
  "avif",
]);

/**
 * Picks a canvas-friendly MIME type based on filename extension, preserving
 * PNG for formats that commonly carry alpha transparency.
 */
export function pickCanvasMimeFromName(name: string): "image/png" | "image/jpeg" {
  const ext = getFileExtension(name);
  if (ext && ALPHA_CAPABLE_CROP_EXTENSIONS.has(ext)) return "image/png";
  return "image/jpeg";
}
