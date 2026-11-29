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
 * Picks a canvas-friendly MIME type based on filename extension.
 */
export function pickCanvasMimeFromName(name: string): "image/png" | "image/jpeg" {
  const lower = name.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  return "image/jpeg";
}
