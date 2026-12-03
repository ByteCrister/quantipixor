import type {
  DocumentCompressionEngine,
  DocumentEngineInput,
  DocumentEngineResult,
  DocumentFormatId,
} from "@/types/document-compressor.types";
import { DocumentCompressionError } from "./errors";
import { odfCompressionEngine } from "./odfEngine";
import { ooxmlCompressionEngine } from "./ooxmlEngine";
import { pdfCompressionEngine } from "./pdfEngine";

const ENGINE_BY_FORMAT: Record<DocumentFormatId, DocumentCompressionEngine> = {
  pdf: pdfCompressionEngine,
  docx: ooxmlCompressionEngine,
  pptx: ooxmlCompressionEngine,
  xlsx: ooxmlCompressionEngine,
  odt: odfCompressionEngine,
  ods: odfCompressionEngine,
  odp: odfCompressionEngine,
};

export function getDocumentEngine(
  format: DocumentFormatId,
): DocumentCompressionEngine {
  const engine = ENGINE_BY_FORMAT[format];
  if (!engine) {
    throw new DocumentCompressionError(
      "UNSUPPORTED",
      `No compression engine registered for format "${format}".`,
    );
  }
  return engine;
}

/**
 * Executes the format-appropriate compression engine for a single document.
 * Runs cleanly inside either a Web Worker or main-thread fallback.
 */
export async function compressDocumentBytes(
  input: DocumentEngineInput,
): Promise<DocumentEngineResult> {
  const engine = getDocumentEngine(input.format);
  const rawBuffer = await input.file.arrayBuffer();
  const bytes = new Uint8Array(rawBuffer);
  return engine.compress(bytes, input);
}
