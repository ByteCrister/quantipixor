import { FileText, Languages, Lock, ScanLine } from "lucide-react";
import { ToolPageHeader } from "@/components/image/shared/ToolPageHeader";
import { ToolSeoSection } from "@/components/image/shared/ToolSeoSection";
import OcrFormatterWorkspace from "./client/OcrFormatterWorkspace";
import {
  OCR_CAPABILITIES,
  OCR_FAQS,
  OCR_WORKFLOW_STEPS,
} from "./ocrContent";

const HEADER_BADGES = [
  { label: "Local Tesseract v7", variant: "success" as const, showCheckIcon: true },
  { label: "DOCX · HTML · TXT", variant: "outline" as const, mono: true },
];

const FORMAT_CHIPS = [
  "PNG",
  "JPEG",
  "WebP",
  "BMP",
  "Tables & Columns",
  "Auto-Deskew",
  "DOCX Export",
] as const;

const GUARANTEES = [
  {
    icon: Lock,
    title: "Private browser OCR by default",
    description:
      "Recognize receipts, IDs, contracts, and study notes directly in your browser using cached WebAssembly language packs.",
  },
  {
    icon: ScanLine,
    title: "Scan cleanup & ±8° deskew",
    description:
      "Automatic EXIF orientation, 1st–99th percentile contrast normalization, unsharp clarity boost, and tilt alignment.",
  },
  {
    icon: FileText,
    title: "True DOCX structure preservation",
    description:
      "Multi-paragraph prose, headings, lists, and bordered tables transfer cleanly into Microsoft Word (.docx) documents.",
  },
  {
    icon: Languages,
    title: "Multi-language combinations",
    description:
      "Mix English, Bengali, Arabic, Hindi, and Spanish recognition profiles for bilingual documents and forms.",
  },
] as const;

export default function OcrDocFormatterPage() {
  return (
    <main className="relative w-full overflow-x-clip">
      <div
        className="pointer-events-none absolute left-0 top-0 h-72 w-72 -translate-x-1/3 rounded-full bg-[#1856FF]/12 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute right-0 top-32 h-64 w-64 translate-x-1/4 rounded-full bg-[#07CA6B]/10 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute left-1/2 top-96 h-56 w-56 -translate-x-1/2 rounded-full bg-[#8b5cf6]/8 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-5xl px-4 py-8 md:px-6 md:py-12">
        <ToolPageHeader
          categoryLabel="Image & Document OCR"
          titleLeading="OCR document"
          titleAccent="formatter"
          description="Extract readable text from scanned pages, screenshots, and multi-column documents—then export clean HTML, plain text, or a formatted Word (.docx) file."
          badges={HEADER_BADGES}
          formatChips={FORMAT_CHIPS}
        />

        <OcrFormatterWorkspace />

        <ToolSeoSection
          idPrefix="ocr"
          workflowHeading="How OCR document extraction works"
          workflowDescription="Turn messy photos, screenshots, and multi-column PDFs into structured digital documents in seconds."
          workflowSteps={OCR_WORKFLOW_STEPS}
          capabilitiesHeading="Engineered for clean document structure"
          capabilitiesDescription="Goes beyond naive plain-text OCR by enhancing low-contrast scans and rebuilding headings, lists, and tables."
          capabilities={OCR_CAPABILITIES}
          capabilitiesActionLink={{
            label: "Need to convert or crop first? Open Image Converter",
            href: "/image/converter",
          }}
          acceptedFormatsLabel="Supported inputs & exports"
          acceptedFormatsText="Accepts PNG, JPEG, WebP, BMP, and GIF images (up to 15 MB in local mode). Exports formatted Word (.docx), standalone HTML, and UTF-8 plain text."
          guaranteesHeading="Accuracy, privacy, and document fidelity"
          guarantees={GUARANTEES}
          calloutPrompt="Have skewed receipts or bulky camera scans? Resize or optimize images in Image Resizer first for even faster processing."
          relatedLinks={[
            { label: "Image Resizer", href: "/image/resizer" },
            { label: "Image Converter", href: "/image/converter" },
            { label: "Batch Compressor", href: "/image/batch-compressor" },
          ]}
          faqs={OCR_FAQS}
        />
      </div>
    </main>
  );
}
