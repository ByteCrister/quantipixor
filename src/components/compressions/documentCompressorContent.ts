import type {
  CapabilityCardItem,
  WorkflowStepItem,
} from "@/components/image/shared/ToolSeoSection";
import type { ToolFaqItem } from "@/utils/image/shared/seoJsonLd";

export const DOCUMENT_COMPRESSOR_WORKFLOW_STEPS: readonly WorkflowStepItem[] = [
  {
    step: "01",
    title: "Drop & validate documents",
    description:
      "Add PDF, DOCX, PPTX, XLSX, ODT, ODS, or ODP files up to 100 MB each. Binary magic-byte inspection verifies container integrity while SHA-256 hashing skips duplicates.",
  },
  {
    step: "02",
    title: "Select Lossless, Balanced, or Max",
    description:
      "Pick zero-loss structural optimization or controlled embedded-image compression with optional metadata cleanup and custom pixel caps.",
  },
  {
    step: "03",
    title: "Process off-thread in Web Workers",
    description:
      "Each format routes through a dedicated engine inside memory-capped Web Workers so text, links, formulas, and editable structures stay intact.",
  },
  {
    step: "04",
    title: "Inspect metrics & download",
    description:
      "Review exact byte savings, optimization diagnostics, and save documents individually or bundled inside a fast STORE-framed ZIP archive.",
  },
] as const;

export const DOCUMENT_COMPRESSOR_CAPABILITIES: readonly CapabilityCardItem[] = [
  {
    title: "PDF Stream & Image Engine",
    badge: "@cantoo/pdf-lib + MozJPEG",
    summary:
      "Packs PDF objects into compressed Object Streams, re-deflates content/font streams at level 9, and optimizes embedded JPEG/Flate images without rasterizing searchable text or vectors.",
  },
  {
    title: "Word, PowerPoint & Excel (OOXML)",
    badge: "DOCX · PPTX · XLSX",
    summary:
      "Unpacks Open Packaging ZIP containers locally to optimize embedded media (MozJPEG, OxiPNG, SVG) and re-deflate XML parts while preserving tables, headers, hyperlinks, and Excel formulas.",
  },
  {
    title: "OpenDocument Suite (ODF)",
    badge: "ODT · ODS · ODP",
    summary:
      "Optimizes Pictures/ media and XML streams while strictly writing the uncompressed mimetype header first per the OASIS OCF packaging specification.",
  },
  {
    title: "Signature & Archive Protection",
    badge: "Integrity first",
    summary:
      "Detects digitally signed PDFs (/Sig /ByteRange) and PDF/A-1 archives automatically so cryptographic signatures and archival rules are never broken.",
  },
  {
    title: "Password-Protected PDF Flow",
    badge: "Local decrypt",
    summary:
      "Prompted inline password entry unlocks encrypted PDFs strictly in local browser memory without transmitting passwords or document contents anywhere.",
  },
  {
    title: "Strict Non-Inflation Guarantee",
    badge: "Never larger",
    summary:
      "Every compressed document is checked against the source byte size. Already-optimal files keep your exact original bytes untouched with honest 0% savings reporting.",
  },
] as const;

export interface DocumentLimitationRow {
  readonly format: string;
  readonly bestSavings: string;
  readonly limitation: string;
}

export const DOCUMENT_FORMAT_LIMITATIONS: readonly DocumentLimitationRow[] = [
  {
    format: "PDF (scanned or photo-heavy)",
    bestSavings: "35% – 85% in Balanced / Maximum",
    limitation:
      "Embedded CMYK, JBIG2, CCITT Fax, and JPEG2000 streams are kept untouched to prevent color shifts or quality degradation. Text-only PDFs see modest lossless savings (5% – 25%) via object streams and level-9 Flate.",
  },
  {
    format: "DOCX & ODT (Word / Writer)",
    bestSavings: "25% – 80% when containing images",
    limitation:
      "Text-only documents are already ZIP-deflated and typically compress by 1% – 10%. Significant reductions come from optimizing oversized embedded photos and PNG diagrams inside word/media/ or Pictures/.",
  },
  {
    format: "PPTX & ODP (Presentations)",
    bestSavings: "30% – 80% on media-rich decks",
    limitation:
      "Slide layouts, vector shapes, speaker notes, and embedded audio/video streams stay untouched; image optimization targets raster graphics inside ppt/media/ or Pictures/.",
  },
  {
    format: "XLSX & ODS (Spreadsheets)",
    bestSavings: "5% – 45% (higher with embedded images)",
    limitation:
      "Formulas, cell formatting, pivot caches, and charts are preserved intact. Purely numeric/text workbooks already use DEFLATE inside ZIP, so savings are naturally limited without embedded images.",
  },
] as const;

export const DOCUMENT_COMPRESSOR_FAQS: readonly ToolFaqItem[] = [
  {
    q: "Are my PDF or Word documents uploaded to a server?",
    a: "No. All file validation, decompression, embedded image encoding (MozJPEG and OxiPNG WebAssembly), PDF structural packing, and ZIP packaging happen exclusively inside your browser's Web Workers. Zero document bytes leave your device.",
  },
  {
    q: "What is the difference between Lossless, Balanced, and Maximum modes?",
    a: "Lossless mode keeps every pixel, text glyph, and vector identical while packing PDF Object Streams, applying level-9 DEFLATE to XML/PDF streams, and running lossless OxiPNG/SVG optimization. Balanced mode adds MozJPEG recompression (76% quality) and a 1800 px dimension cap on oversized embedded photos. Maximum mode lowers image quality to 60%, caps images at 1280 px, and strips non-essential metadata and thumbnails.",
  },
  {
    q: "Does PDF compression flatten pages or break searchable text and hyperlinks?",
    a: "No. Unlike tools that rasterize entire PDF pages into flat images, Quantipixor edits embedded image XObjects and structural streams directly inside the PDF object graph. Searchable text, vector graphics, hyperlinks, bookmarks, and form fields remain fully intact.",
  },
  {
    q: "Why did my document keep the original file with 0% saved?",
    a: "Documents that consist solely of already-compressed text/XML (such as a compact XLSX workbook) or PDFs already saved with tight JPEG streams and Object Streams cannot shrink further without destructive rasterization. Quantipixor compares byte sizes after compression and keeps your original file whenever the result is not smaller.",
  },
  {
    q: "Can I compress password-protected PDFs or encrypted Office documents?",
    a: "Password-protected PDFs prompt you for the user password so they can be decrypted locally in memory and compressed (the saved output is unencrypted). Encrypted Office files (.docx/.xlsx/.pptx protected with a password) use an OLE2 encrypted wrapper that cannot be unlocked in-browser—remove the password in Office first.",
  },
  {
    q: "What happens if I upload a digitally signed PDF?",
    a: "Modifying any stream or metadata in a signed PDF invalidates its cryptographic ByteRange signature. Quantipixor automatically detects /Sig signature dictionaries and preserves signed PDFs byte-for-byte untouched.",
  },
] as const;
