import { loadImageElement } from "./loadImageElement";

export interface ImageDimensions {
  width: number;
  height: number;
}

/**
 * Extracts natural upright pixel dimensions from an image `Blob`/`File`,
 * respecting EXIF orientation (`imageOrientation: "from-image"`).
 */
export async function getImageDimensions(blob: Blob): Promise<ImageDimensions> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob, {
        imageOrientation: "from-image",
      });
      try {
        return { width: bitmap.width, height: bitmap.height };
      } finally {
        bitmap.close();
      }
    } catch {
      try {
        const bitmap = await createImageBitmap(blob);
        try {
          return { width: bitmap.width, height: bitmap.height };
        } finally {
          bitmap.close();
        }
      } catch {
        // Fall back to DOM Image element (e.g. certain SVG files)
      }
    }
  }

  if (typeof window !== "undefined") {
    const url = URL.createObjectURL(blob);
    try {
      const img = await loadImageElement(url);
      return {
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  throw new Error("Could not read image dimensions");
}
