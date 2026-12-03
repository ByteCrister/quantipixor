import {
  DOCUMENT_FORMAT_SPECS,
  MAX_DOCUMENT_SIZE_BYTES,
  MAX_DOCUMENT_SIZE_MB,
  SUPPORTED_DOCUMENT_FORMATS,
} from "@/const/documentCompressor.const";
import type { DocumentFormatId } from "@/types/document-compressor.types";
import { getFileExtension } from "@/utils/image/shared/filename";

export interface DocumentValidationResult {
  valid: boolean;
  format?: DocumentFormatId;
  mimeType?: string;
  error?: string;
}

const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // %PDF-
const ZIP_SIGNATURES: readonly (readonly number[])[] = [
  [0x50, 0x4b, 0x03, 0x04], // PK\x03\x04 (standard local file header)
  [0x50, 0x4b, 0x05, 0x06], // PK\x05\x06 (empty zip EOCD)
  [0x50, 0x4b, 0x07, 0x08], // PK\x07\x08 (spanned zip)
];
const OLE2_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1] as const;

function matchesSignatureAt(
  bytes: Uint8Array,
  sig: readonly number[],
  offset = 0,
): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

function findPdfHeader(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length - PDF_SIGNATURE.length, 1024);
  for (let i = 0; i <= limit; i++) {
    if (matchesSignatureAt(bytes, PDF_SIGNATURE, i)) return true;
  }
  return false;
}

function hasZipSignature(bytes: Uint8Array): boolean {
  return ZIP_SIGNATURES.some((sig) => matchesSignatureAt(bytes, sig, 0));
}

export function resolveDeclaredDocumentFormat(file: File): DocumentFormatId | null {
  const ext = getFileExtension(file.name);
  if (ext && (SUPPORTED_DOCUMENT_FORMATS as readonly string[]).includes(ext)) {
    return ext as DocumentFormatId;
  }

  const rawMime = file.type?.split(";")[0]?.trim().toLowerCase();
  if (rawMime) {
    for (const formatId of SUPPORTED_DOCUMENT_FORMATS) {
      if (DOCUMENT_FORMAT_SPECS[formatId].mimeTypes.includes(rawMime)) {
        return formatId;
      }
    }
  }

  return null;
}

/**
 * Validates an uploaded document by size, extension/MIME declaration, and
 * binary file signature (magic bytes) so renamed or legacy binary files fail
 * early with clear diagnostics.
 */
export async function validateDocumentFile(
  file: File,
): Promise<DocumentValidationResult> {
  const displayName = sanitizeDisplayFilename(file.name);

  if (file.size <= 0) {
    return {
      valid: false,
      error: `Empty file: “${displayName}” has 0 bytes.`,
    };
  }

  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    return {
      valid: false,
      error: `File too large: “${displayName}” is ${(file.size / (1024 * 1024)).toFixed(1)} MB (browser limit ${MAX_DOCUMENT_SIZE_MB} MB).`,
    };
  }

  const declaredExt = getFileExtension(file.name);
  if (declaredExt && ["doc", "ppt", "xls"].includes(declaredExt)) {
    return {
      valid: false,
      error: `Legacy binary Office format (.${declaredExt}) for “${displayName}” is unsupported. Save as .${declaredExt}x in Word/PowerPoint/Excel first.`,
    };
  }

  const format = resolveDeclaredDocumentFormat(file);
  if (!format) {
    return {
      valid: false,
      error: `Unsupported format for “${displayName}”. Accepted: PDF, DOCX, PPTX, XLSX, ODT, ODS, ODP.`,
    };
  }

  const headBytes = new Uint8Array(
    await file.slice(0, Math.min(1024, file.size)).arrayBuffer(),
  );

  if (format === "pdf") {
    if (!findPdfHeader(headBytes)) {
      return {
        valid: false,
        error: `Invalid PDF signature in “${displayName}” (missing %PDF- header).`,
      };
    }
    return {
      valid: true,
      format,
      mimeType: DOCUMENT_FORMAT_SPECS.pdf.mimeTypes[0],
    };
  }

  // OOXML / ODF must be ZIP containers; OLE2 header means password-encrypted OOXML or misnamed legacy .doc/.ppt/.xls.
  if (matchesSignatureAt(headBytes, OLE2_SIGNATURE, 0)) {
    return {
      valid: false,
      error: `“${displayName}” uses an encrypted or legacy OLE2 container. Password-protected Office files must be unlocked before browser compression.`,
    };
  }

  if (!hasZipSignature(headBytes)) {
    return {
      valid: false,
      error: `Invalid ${format.toUpperCase()} package signature in “${displayName}” (expected ZIP container).`,
    };
  }

  return {
    valid: true,
    format,
    mimeType: DOCUMENT_FORMAT_SPECS[format].mimeTypes[0],
  };
}

/**
 * Strips control characters, path separators, and bidi overrides from untrusted filenames.
 */
export function sanitizeDisplayFilename(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() ?? rawName;
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "")
    .trim();
  return cleaned || "document";
}

export function buildCompressedFilename(
  originalName: string,
  format: DocumentFormatId,
  suffix = "-compressed",
): string {
  const safeName = sanitizeDisplayFilename(originalName);
  const dotIdx = safeName.lastIndexOf(".");
  const stem = dotIdx > 0 ? safeName.slice(0, dotIdx) : safeName;
  const cleanSuffix = suffix.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "");
  return `${stem}${cleanSuffix}.${format}`;
}

/**
 * Computes accurate space saved & percentage without negative/misleading values.
 */
export function calculateCompressionStats(
  originalBytes: number,
  compressedBytes: number,
): {
  savedBytes: number;
  savedPercent: number;
  isSmaller: boolean;
} {
  if (originalBytes <= 0 || compressedBytes >= originalBytes) {
    return {
      savedBytes: 0,
      savedPercent: 0,
      isSmaller: false,
    };
  }
  const savedBytes = originalBytes - compressedBytes;
  const savedPercent = (savedBytes / originalBytes) * 100;
  return {
    savedBytes,
    savedPercent,
    isSmaller: true,
  };
}
