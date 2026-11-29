import { ImageItem, CompressionConfig } from "@/types/index.types";
import { mimeToOutputExtension } from "@/const/image-extensions.const";

/**
 * Generates a ZIP archive containing all successfully compressed images.
 *
 * - Dynamically imports `jszip` only when downloading a ZIP archive so initial page
 *   bundles do not pay for ZIP code until requested.
 * - Uses `compression: "STORE"` because image payloads (JPEG, PNG, WebP, AVIF) are
 *   already compressed; skipping redundant DEFLATE makes archiving near-instant.
 */
export async function generateImagesZip(
  images: ImageItem[],
  config: CompressionConfig,
): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const batchSize = Math.max(1, config.batchSize);
  const baseName = config.baseName.trim() || "image";

  let exportedIndex = 0;
  for (const image of images) {
    if (!image.compressedBlob || image.status !== "completed") continue;

    const batchIndex = Math.floor(exportedIndex / batchSize) + 1;
    const sequenceWithinBatch = (exportedIndex % batchSize) + 1;
    exportedIndex++;

    const mimeType = image.compressedBlob.type || image.mimeType;
    const extension = mimeToOutputExtension(mimeType);
    const fileName = `${baseName}-${sequenceWithinBatch}.${extension}`;
    const folderPath = `batch-${batchIndex}`;

    zip.file(`${folderPath}/${fileName}`, image.compressedBlob);
  }

  return zip.generateAsync({
    type: "blob",
    compression: "STORE",
  });
}
