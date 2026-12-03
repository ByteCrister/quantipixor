import type {
  DocumentItem,
  DocumentOutputConfig,
} from "@/types/document-compressor.types";
import { buildCompressedFilename } from "@/utils/document/validation";

/**
 * Generates a ZIP archive containing completed documents.
 * Uses `STORE` framing because PDF, OOXML, and ODF files are already compressed.
 */
export async function generateDocumentsZip(
  documents: DocumentItem[],
  outputConfig: DocumentOutputConfig,
): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const usedPaths = new Set<string>();
  const batchSize = Math.max(1, outputConfig.batchSize);

  let exportIndex = 0;
  for (const doc of documents) {
    if (doc.status !== "completed") continue;
    const blobPayload = doc.keptOriginal ? doc.file : doc.compressedBlob;
    if (!blobPayload) continue;

    const batchFolder = outputConfig.zipFolderGrouping
      ? `batch-${Math.floor(exportIndex / batchSize) + 1}/`
      : "";
    exportIndex++;

    const desiredName = buildCompressedFilename(
      doc.originalName,
      doc.format,
      doc.keptOriginal ? "" : outputConfig.filenameSuffix,
    );

    let candidatePath = `${batchFolder}${desiredName}`;
    let counter = 2;
    while (usedPaths.has(candidatePath.toLowerCase())) {
      const dot = desiredName.lastIndexOf(".");
      const stem = dot > 0 ? desiredName.slice(0, dot) : desiredName;
      const ext = dot > 0 ? desiredName.slice(dot) : "";
      candidatePath = `${batchFolder}${stem} (${counter++})${ext}`;
    }
    usedPaths.add(candidatePath.toLowerCase());

    zip.file(candidatePath, blobPayload);
  }

  return zip.generateAsync({
    type: "blob",
    compression: "STORE",
  });
}
