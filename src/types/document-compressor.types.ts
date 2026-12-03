export type DocumentFormatId =
  | "pdf"
  | "docx"
  | "pptx"
  | "xlsx"
  | "odt"
  | "ods"
  | "odp";

export type DocumentCompressionMode = "lossless" | "balanced" | "maximum";

export type DocumentMaxImageDimension = 0 | 2400 | 1800 | 1280 | 960;

export type DocumentQueueStatus =
  | "pending"
  | "processing"
  | "completed"
  | "password-required"
  | "error";

export type DocumentOutcomeKind =
  | "compressed"
  | "already-optimal"
  | "kept-original";

export interface DocumentCompressionOptions {
  mode: DocumentCompressionMode;
  /** 40..95 JPEG quality for embedded raster recompression in Balanced/Maximum modes. */
  imageQuality: number;
  /** Maximum longest side (px) for embedded images; 0 keeps original pixel dimensions. */
  maxImageDimension: DocumentMaxImageDimension;
  /** Strips XMP/Info metadata and preview thumbnails where safe. */
  stripMetadata: boolean;
  /** PDF-only: pack indirect objects into PDF 1.5+ compressed Object Streams. */
  pdfUseObjectStreams: boolean;
  /** PDF-only: re-deflate internal Flate streams at level 9. */
  pdfRecompressStreams: boolean;
}

export interface DocumentOptimizationReport {
  engineId: "pdf" | "ooxml" | "odf";
  modeApplied: DocumentCompressionMode;
  outcome: DocumentOutcomeKind;
  imagesInspected: number;
  imagesOptimized: number;
  imagesDownsampled: number;
  streamsRecompressed: number;
  metadataStripped: boolean;
  pageCount?: number;
  hasDigitalSignature?: boolean;
  wasDecrypted?: boolean;
  notes: string[];
}

export interface DocumentEngineInput {
  file: File;
  format: DocumentFormatId;
  options: DocumentCompressionOptions;
  password?: string;
  signal?: AbortSignal;
  onProgress?: (progress: DocumentProgressUpdate) => void;
}

export interface DocumentProgressUpdate {
  /** Null when the active step cannot determine exact completion percentage. */
  percent: number | null;
  stage: string;
}

export interface DocumentEngineResult {
  buffer: ArrayBuffer;
  mimeType: string;
  originalBytes: number;
  compressedBytes: number;
  keptOriginal: boolean;
  report: DocumentOptimizationReport;
}

export interface DocumentCompressionEngine {
  readonly id: "pdf" | "ooxml" | "odf";
  readonly supportedFormats: readonly DocumentFormatId[];
  validatePackage?: (bytes: Uint8Array, format: DocumentFormatId) => Promise<void> | void;
  compress: (
    bytes: Uint8Array,
    input: DocumentEngineInput,
  ) => Promise<DocumentEngineResult>;
}

export interface DocumentItem {
  id: string;
  file: File;
  originalName: string;
  format: DocumentFormatId;
  mimeType: string;
  size: number;
  hash: string;
  status: DocumentQueueStatus;
  progressPercent: number | null;
  progressStage?: string;
  compressedBlob?: Blob;
  compressedSize?: number;
  keptOriginal?: boolean;
  modeUsed?: DocumentCompressionMode;
  report?: DocumentOptimizationReport;
  error?: string;
  errorCode?: "PASSWORD_REQUIRED" | "INVALID_PASSWORD" | "CORRUPTED" | "UNSUPPORTED" | "MEMORY_LIMIT";
  passwordAttempted?: boolean;
}

export interface DocumentUploadStats {
  addedCount: number;
  duplicateCount: number;
  invalidCount: number;
  rejectedReasons: string[];
  truncatedCount?: number;
  lastUploadTimestamp: number;
}

export interface DocumentBatchProgress {
  done: number;
  total: number;
  activeNames: string[];
}

export interface DocumentOutputConfig {
  filenameSuffix: string;
  zipFolderGrouping: boolean;
  batchSize: number;
}
