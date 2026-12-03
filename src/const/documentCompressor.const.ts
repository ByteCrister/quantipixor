import type {
  DocumentCompressionMode,
  DocumentCompressionOptions,
  DocumentFormatId,
  DocumentMaxImageDimension,
  DocumentOutputConfig,
} from "@/types/document-compressor.types";

export const MAX_DOCUMENTS_PER_UPLOAD = 50;
export const MAX_TOTAL_DOCUMENTS = 100;
export const MAX_DOCUMENT_SIZE_MB = 100;
export const MAX_DOCUMENT_SIZE_BYTES = MAX_DOCUMENT_SIZE_MB * 1024 * 1024;

export interface DocumentFormatSpec {
  readonly id: DocumentFormatId;
  readonly label: string;
  readonly extension: string;
  readonly mimeTypes: readonly string[];
  readonly container: "pdf" | "ooxml" | "odf";
  readonly compressionCapability: string;
  readonly losslessSummary: string;
}

export const DOCUMENT_FORMAT_SPECS: Record<DocumentFormatId, DocumentFormatSpec> = {
  pdf: {
    id: "pdf",
    label: "PDF",
    extension: "pdf",
    mimeTypes: ["application/pdf", "application/x-pdf"],
    container: "pdf",
    compressionCapability: "Object streams, Flate-9 stream recompression & embedded image optimization",
    losslessSummary: "Packs PDF objects into compressed streams and re-deflates streams without altering text or images.",
  },
  docx: {
    id: "docx",
    label: "DOCX",
    extension: "docx",
    mimeTypes: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    container: "ooxml",
    compressionCapability: "Embedded media (JPEG/PNG/SVG) optimization & ZIP DEFLATE level 9",
    losslessSummary: "Recompresses XML/package parts at DEFLATE level 9 and optimizes embedded PNG/SVG losslessly.",
  },
  pptx: {
    id: "pptx",
    label: "PPTX",
    extension: "pptx",
    mimeTypes: [
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ],
    container: "ooxml",
    compressionCapability: "Slide media optimization & presentation package recompression",
    losslessSummary: "Optimizes slide XML deflation and embedded PNG/SVG media without modifying layouts or animations.",
  },
  xlsx: {
    id: "xlsx",
    label: "XLSX",
    extension: "xlsx",
    mimeTypes: [
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ],
    container: "ooxml",
    compressionCapability: "Embedded chart/sheet media optimization & workbook XML DEFLATE level 9",
    losslessSummary: "Recompresses worksheet XMLs and embedded images while keeping every formula and cell value intact.",
  },
  odt: {
    id: "odt",
    label: "ODT",
    extension: "odt",
    mimeTypes: ["application/vnd.oasis.opendocument.text"],
    container: "odf",
    compressionCapability: "OpenDocument media optimization & OCF-compliant DEFLATE level 9",
    losslessSummary: "Preserves uncompressed mimetype header first and optimizes XML and embedded PNG/SVG losslessly.",
  },
  ods: {
    id: "ods",
    label: "ODS",
    extension: "ods",
    mimeTypes: ["application/vnd.oasis.opendocument.spreadsheet"],
    container: "odf",
    compressionCapability: "Spreadsheet XML DEFLATE level 9 & embedded media optimization",
    losslessSummary: "Preserves formulas and OCF container spec while optimizing XML streams and embedded images.",
  },
  odp: {
    id: "odp",
    label: "ODP",
    extension: "odp",
    mimeTypes: ["application/vnd.oasis.opendocument.presentation"],
    container: "odf",
    compressionCapability: "Presentation Pictures/ media optimization & XML DEFLATE level 9",
    losslessSummary: "Optimizes presentation media and OpenDocument XML streams without altering slides.",
  },
};

export const SUPPORTED_DOCUMENT_FORMATS: readonly DocumentFormatId[] = [
  "pdf",
  "docx",
  "pptx",
  "xlsx",
  "odt",
  "ods",
  "odp",
] as const;

export const DOCUMENT_FILE_INPUT_ACCEPT = [
  ...SUPPORTED_DOCUMENT_FORMATS.map((f) => `.${f}`),
  ...SUPPORTED_DOCUMENT_FORMATS.flatMap((f) => DOCUMENT_FORMAT_SPECS[f].mimeTypes),
].join(",");

export const DOCUMENT_MODE_PRESETS: Record<
  DocumentCompressionMode,
  {
    readonly label: string;
    readonly badge: string;
    readonly summary: string;
    readonly defaults: Pick<
      DocumentCompressionOptions,
      "imageQuality" | "maxImageDimension" | "stripMetadata"
    >;
  }
> = {
  lossless: {
    label: "Lossless",
    badge: "Zero quality loss",
    summary:
      "Optimizes PDF object streams, ZIP DEFLATE-9 XML, and lossless PNG/SVG assets without reducing image pixel quality.",
    defaults: {
      imageQuality: 92,
      maxImageDimension: 0,
      stripMetadata: false,
    },
  },
  balanced: {
    label: "Balanced",
    badge: "Recommended",
    summary:
      "Combines structural compression with crisp MozJPEG optimization and smart 1800 px cap on oversized embedded photos.",
    defaults: {
      imageQuality: 76,
      maxImageDimension: 1800,
      stripMetadata: false,
    },
  },
  maximum: {
    label: "Maximum",
    badge: "Smallest size",
    summary:
      "Applies stronger JPEG compression (60%), 1280 px image downsampling, and strips non-essential metadata & thumbnails.",
    defaults: {
      imageQuality: 60,
      maxImageDimension: 1280,
      stripMetadata: true,
    },
  },
};

export const IMAGE_DIMENSION_OPTIONS: readonly {
  readonly value: DocumentMaxImageDimension;
  readonly label: string;
  readonly hint: string;
}[] = [
  { value: 0, label: "Original resolution", hint: "Keep exact pixel width & height" },
  { value: 2400, label: "2400 px max (~250 DPI)", hint: "High-detail print & zoom" },
  { value: 1800, label: "1800 px max (~180 DPI)", hint: "Crisp reading & sharing" },
  { value: 1280, label: "1280 px max (~120 DPI)", hint: "Compact web & email" },
  { value: 960, label: "960 px max (~96 DPI)", hint: "Smallest file size" },
] as const;

export const DEFAULT_DOCUMENT_OPTIONS: DocumentCompressionOptions = {
  mode: "balanced",
  imageQuality: DOCUMENT_MODE_PRESETS.balanced.defaults.imageQuality,
  maxImageDimension: DOCUMENT_MODE_PRESETS.balanced.defaults.maxImageDimension,
  stripMetadata: DOCUMENT_MODE_PRESETS.balanced.defaults.stripMetadata,
  pdfUseObjectStreams: true,
  pdfRecompressStreams: true,
};

export const DEFAULT_DOCUMENT_OUTPUT_CONFIG: DocumentOutputConfig = {
  filenameSuffix: "-compressed",
  zipFolderGrouping: false,
  batchSize: 25,
};
