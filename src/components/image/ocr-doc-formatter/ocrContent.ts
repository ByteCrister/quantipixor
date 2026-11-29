import type {
  CapabilityCardItem,
  WorkflowStepItem,
} from "@/components/image/shared/ToolSeoSection";
import type { ToolFaqItem } from "@/utils/image/shared/seoJsonLd";

export const OCR_WORKFLOW_STEPS: readonly WorkflowStepItem[] = [
  {
    step: "01",
    title: "Drop a scan, receipt, or document photo",
    description:
      "Load PNG, JPEG, WebP, or BMP files up to 15 MB locally—or switch to an optional cloud vision model when available.",
  },
  {
    step: "02",
    title: "Select languages & preprocessing",
    description:
      "Pick one or more script languages (English, Bengali, Arabic, Hindi, Spanish) and enable contrast normalization plus auto-deskew.",
  },
  {
    step: "03",
    title: "Reconstruct headings, lists & tables",
    description:
      "Bounding-box layout analysis detects multi-column flow, tables, bullet lists, and headings instead of dumping flat text.",
  },
  {
    step: "04",
    title: "Export clean DOCX, HTML, or text",
    description:
      "Copy sanitized semantic HTML or plain text directly, or download a formatted multi-block Microsoft Word .docx file.",
  },
] as const;

export const OCR_CAPABILITIES: readonly CapabilityCardItem[] = [
  {
    title: "Private Local Tesseract v7",
    badge: "Default · Offline capable",
    summary:
      "Runs WebAssembly OCR locally in a cached worker thread with EXIF orientation, contrast stretching, and ±8° deskewing.",
  },
  {
    title: "Layout Reconstruction Engine",
    badge: "Columns · Tables · Lists",
    summary:
      "Analyzes word bounding boxes, vertical spacing, and horizontal column gutters to emit clean paragraphs, lists, and tables.",
  },
  {
    title: "Sanitized Word & HTML Output",
    badge: "DOMPurify-style allowlist",
    summary:
      "Strips unsafe attributes from cloud or local markup before previewing and preserves multi-paragraph structure inside DOCX exports.",
  },
  {
    title: "Multi-Script Language Mixing",
    badge: "ENG · BEN · ARA · HIN · SPA",
    summary:
      "Combine Latin, Bengali, Arabic, Devanagari, and Spanish script packs inside the same document scan.",
  },
] as const;

export const OCR_FAQS: readonly ToolFaqItem[] = [
  {
    q: "Does OCR Document Formatter upload my sensitive documents?",
    a: "No by default. The default Local OCR mode downloads the WebAssembly language data once into your browser cache and runs recognition completely inside your browser without uploading your image.",
  },
  {
    q: "What makes layout-aware OCR better than raw text extraction?",
    a: "Instead of collapsing tables, multi-column sections, or bulleted checklists into one long paragraph, Quantipixor inspects word bounding boxes and column alignment to reconstruct semantic headings, lists, and tables.",
  },
  {
    q: "Why does the exported Word (.docx) file preserve headings and tables?",
    a: "Our DOCX generator walks every element inside the sanitized HTML tree recursively—including headings, nested list items, line breaks, and bordered table rows—so multi-section documents stay structured in Word or Google Docs.",
  },
  {
    q: "When should I enable Enhance scan & Auto-deskew?",
    a: "Keep both enabled for mobile photos, shadowed pages, low-contrast receipts, or slightly tilted scans. Turn them off only for ultra-crisp native UI screenshots where raw pixel edges already have clean black-on-white contrast.",
  },
] as const;
