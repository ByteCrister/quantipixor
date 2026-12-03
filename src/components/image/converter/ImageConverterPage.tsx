import { Cpu, Lock, Repeat, ShieldCheck } from "lucide-react";
import { ToolPageHeader } from "@/components/image/shared/ToolPageHeader";
import { ToolSeoSection } from "@/components/image/shared/ToolSeoSection";
import ImageConverterWorkspace from "./client/ImageConverterWorkspace";
import {
  CONVERTER_CAPABILITIES,
  CONVERTER_FAQS,
  CONVERTER_WORKFLOW_STEPS,
} from "../../../data/converter-content";

const HEADER_BADGES = [
  { label: "Local", variant: "success" as const, showCheckIcon: true },
  {
    label: "JPEG · PNG · WebP · AVIF · BMP",
    variant: "outline" as const,
    mono: true,
  },
];

const FORMAT_CHIPS = [
  "JPEG",
  "PNG",
  "WebP",
  "GIF",
  "BMP",
  "AVIF",
  "TIFF",
  "ICO",
  "SVG",
] as const;

const GUARANTEES = [
  {
    icon: Lock,
    title: "100% client-side privacy",
    description:
      "Every decode, crop, format conversion, and Base64 export stays strictly in browser memory with zero server uploads.",
  },
  {
    icon: Repeat,
    title: "Format-specific WebAssembly codecs",
    description:
      "Uses MozJPEG, OxiPNG, libwebp Sharp YUV, and @jsquash/avif rather than lowest-common-denominator canvas encoding.",
  },
  {
    icon: ShieldCheck,
    title: "Alpha & EXIF safe",
    description:
      "Preserves full transparency for PNG/WebP/AVIF, prevents ugly black edges on JPEG/BMP with matte selection, and applies EXIF rotation.",
  },
  {
    icon: Cpu,
    title: "Non-blocking Web Worker",
    description:
      "Heavy encoding runs off the main UI thread with clean cancellation and automatic canvas memory release.",
  },
] as const;

export default function ImageConverterPage() {
  return (
    <main className="relative w-full overflow-x-clip">
      <div
        className="pointer-events-none absolute left-0 top-0 h-72 w-72 -translate-x-1/3 rounded-full bg-[#1856FF]/10 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute right-0 top-32 h-56 w-56 translate-x-1/4 rounded-full bg-[#3A344E]/15 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-5xl px-4 py-8 md:px-6 md:py-12">
        <ToolPageHeader
          categoryLabel="Image tools"
          titleLeading="Image"
          titleAccent="converter"
          description="Load a raster or SVG, pick a target format different from the source, then download or copy Base64. Powered by WebAssembly codecs inside your browser."
          badges={HEADER_BADGES}
          formatChips={FORMAT_CHIPS}
        />

        <ImageConverterWorkspace />

        <p className="mt-8 text-center text-xs text-[#141414]/50 dark:text-white/45">
          Supported inputs depend on browser decoding (JPEG, PNG, WebP, GIF, BMP,
          AVIF, ICO, SVG, and TIFF where supported). Outputs: MozJPEG, OxiPNG,
          libwebp, universal AVIF, and 24-bit BMP.
        </p>

        <ToolSeoSection
          idPrefix="converter"
          workflowHeading="How browser image conversion works"
          workflowDescription="Convert between modern and legacy image formats in four private steps with zero server uploads."
          workflowSteps={CONVERTER_WORKFLOW_STEPS}
          capabilitiesBadge="Codec pipeline"
          capabilitiesHeading="Dedicated encoders for every target format"
          capabilitiesDescription="Instead of forcing all formats through one generic canvas export, each target uses an optimized encoder tuned for visual fidelity."
          capabilities={CONVERTER_CAPABILITIES}
          capabilitiesActionLink={{
            label: "Need bulk size reduction? Open Batch Compressor",
            href: "/image/batch-compressor",
          }}
          guaranteesHeading="Engineered for quality, cross-browser AVIF, and speed"
          guarantees={GUARANTEES}
          calloutPrompt="Also need to resize images or generate favicons?"
          relatedLinks={[
            { label: "Image Resizer", href: "/image/resizer" },
            { label: "Favicon Generator", href: "/image/generate-favicon" },
            { label: "Read Converter Guide", href: "/help#converter" },
          ]}
          faqs={CONVERTER_FAQS}
        />
      </div>
    </main>
  );
}
