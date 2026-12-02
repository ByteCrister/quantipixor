import { Info, Lock, ShieldCheck, Cpu, Layers } from "lucide-react";
import {
  FadeInUp,
  StaggerContainer,
  StaggerItem,
} from "@/components/global/MotionUiWrappers";
import { ToolPageHeader } from "@/components/image/shared/ToolPageHeader";
import { ToolSeoSection } from "@/components/image/shared/ToolSeoSection";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  MAX_DOCUMENTS_PER_UPLOAD,
  MAX_DOCUMENT_SIZE_MB,
  MAX_TOTAL_DOCUMENTS,
} from "@/const/documentCompressor.const";
import DocumentCompressorWorkspace from "./client/DocumentCompressorWorkspace";
import {
  DOCUMENT_COMPRESSOR_CAPABILITIES,
  DOCUMENT_COMPRESSOR_FAQS,
  DOCUMENT_COMPRESSOR_WORKFLOW_STEPS,
  DOCUMENT_FORMAT_LIMITATIONS,
} from "./documentCompressorContent";

const HEADER_BADGES = [
  { label: "100% Browser-Local", variant: "success" as const, showCheckIcon: true },
  { label: "Lossless + Smart Media", variant: "default" as const },
  { label: `Max ${MAX_DOCUMENT_SIZE_MB} MB/file`, variant: "outline" as const, mono: true },
] as const;

const FORMAT_CHIPS = [
  "PDF",
  "DOCX",
  "PPTX",
  "XLSX",
  "ODT",
  "ODS",
  "ODP",
  "Searchable Text Preserved",
  "Batch ZIP",
] as const;

const GUARANTEES = [
  {
    icon: Lock,
    title: "Zero-upload browser privacy",
    description:
      "Contracts, tax PDFs, slide decks, and spreadsheets never touch an external server. Processing executes locally in browser Web Workers.",
  },
  {
    icon: ShieldCheck,
    title: "Document integrity preserved",
    description:
      "Searchable PDF text, hyperlinks, tables, headers, footers, editable DOCX content, and Excel formulas remain intact—never flattened to screenshots.",
  },
  {
    icon: Layers,
    title: "Lossless vs. quality-aware modes",
    description:
      "Choose Lossless for exact bit-for-bit image preservation, or Balanced/Maximum to optimize oversized embedded photos via MozJPEG and OxiPNG.",
  },
  {
    icon: Cpu,
    title: "Memory-safe concurrent batching",
    description:
      `Process up to ${MAX_TOTAL_DOCUMENTS} documents (${MAX_DOCUMENTS_PER_UPLOAD} per add) with heavy-file concurrency throttling, honest progress, and instant cancellation.`,
  },
] as const;

export default function DocumentCompressorPage() {
  return (
    <main className="relative w-full overflow-x-clip">
      <div
        className="pointer-events-none absolute left-0 top-0 h-72 w-72 -translate-x-1/3 rounded-full bg-[#1856FF]/10 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute right-0 top-32 h-60 w-60 translate-x-1/4 rounded-full bg-[#07CA6B]/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12">
        <ToolPageHeader
          categoryLabel="Document Suite"
          titleLeading="Browser-based document"
          titleAccent="compressor"
          description="Compress PDF, Word (DOCX), PowerPoint (PPTX), Excel (XLSX), and OpenDocument (ODT, ODS, ODP) files directly in your browser—preserving searchable text, editable layouts, and formulas with zero uploads."
          badges={HEADER_BADGES}
          formatChips={FORMAT_CHIPS}
        />

        <DocumentCompressorWorkspace />

        {/* Format-specific capabilities & honest expectations (server-rendered) */}
        <section
          aria-labelledby="doc-format-expectations-heading"
          className="mt-16 border-t border-black/8 pt-12 dark:border-white/10"
        >
          <FadeInUp
            yOffset={16}
            duration={0.45}
            viewport={{ once: true, margin: "-40px" }}
            className="mb-6 max-w-2xl"
          >
            <Badge
              variant="outline"
              className="font-mono text-[10px] tracking-[0.16em]"
            >
              Format expectations
            </Badge>
            <h2
              id="doc-format-expectations-heading"
              className="mt-3 text-2xl font-bold tracking-tight text-[#141414] dark:text-white md:text-3xl"
            >
              Realistic savings &amp; format-specific behavior
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#141414]/70 dark:text-white/65">
              Document compression depends on what is inside each file. Files
              containing high-resolution photos or uncompressed streams shrink
              dramatically; text-only XML archives naturally have smaller
              lossless headroom.
            </p>
          </FadeInUp>

          <StaggerContainer
            as="ul"
            className="grid gap-4 md:grid-cols-2"
            staggerDelay={0.05}
            viewport={{ once: true, margin: "-40px" }}
          >
            {DOCUMENT_FORMAT_LIMITATIONS.map((item) => (
              <StaggerItem as="li" key={item.format} className="list-none">
                <Card className="h-full border-black/6 dark:border-white/10">
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="text-base">{item.format}</CardTitle>
                      <Badge variant="success" className="font-mono text-[10px]">
                        {item.bestSavings}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="flex items-start gap-2 text-sm leading-relaxed text-[#141414]/70 dark:text-white/65">
                      <Info
                        className="mt-0.5 size-4 shrink-0 text-[#1856FF]"
                        aria-hidden="true"
                      />
                      <span>{item.limitation}</span>
                    </p>
                  </CardContent>
                </Card>
              </StaggerItem>
            ))}
          </StaggerContainer>
        </section>

        <ToolSeoSection
          idPrefix="doc-compressor"
          workflowHeading="How browser document compression works"
          workflowDescription="Optimize PDFs and Office/OpenDocument packages locally in four straightforward steps."
          workflowSteps={DOCUMENT_COMPRESSOR_WORKFLOW_STEPS}
          capabilitiesBadge="Format-specific engines"
          capabilitiesHeading="Tailored compression per document format"
          capabilitiesDescription="Dedicated PDF, OOXML, and ODF engines handle each file structure safely instead of applying destructive page rasterization."
          capabilities={DOCUMENT_COMPRESSOR_CAPABILITIES}
          capabilitiesActionLink={{
            label: "Need to compress standalone images? Open Batch Image Compressor",
            href: "/image/batch-compressor",
          }}
          acceptedFormatsLabel="Supported formats & browser limits"
          acceptedFormatsText={`PDF (.pdf), Microsoft Word (.docx), PowerPoint (.pptx), Excel (.xlsx), and OpenDocument (.odt, .ods, .odp) — up to ${MAX_DOCUMENT_SIZE_MB} MB per file and ${MAX_TOTAL_DOCUMENTS} documents per queue.`}
          guaranteesHeading="Built for privacy, fidelity, and reliability"
          guarantees={GUARANTEES}
          calloutPrompt="Need to extract text from scanned document images into an editable DOCX or compress bulk image assets?"
          relatedLinks={[
            { label: "OCR Document Formatter", href: "/image/ocr-doc-formatter" },
            { label: "Batch Image Compressor", href: "/image/batch-compressor" },
            { label: "Image Resizer", href: "/image/resizer" },
          ]}
          faqs={DOCUMENT_COMPRESSOR_FAQS}
        />
      </div>
    </main>
  );
}
