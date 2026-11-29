import { Cpu, Layers, Lock, Sparkles } from "lucide-react";
import { ToolPageHeader } from "@/components/image/shared/ToolPageHeader";
import { ToolSeoSection } from "@/components/image/shared/ToolSeoSection";
import ResizerWorkspace from "./client/ResizerWorkspace";
import {
  RESIZER_CAPABILITIES,
  RESIZER_FAQS,
  RESIZER_WORKFLOW_STEPS,
} from "./resizerContent";

const HEADER_BADGES = [
  { label: "Worker Pool · Local", variant: "success" as const, showCheckIcon: true },
  { label: "px · % · Social Presets", variant: "outline" as const, mono: true },
];

const FORMAT_CHIPS = [
  "PNG (OxiPNG)",
  "JPEG (MozJPEG)",
  "WebP",
  "AVIF",
  "2× Step Scaling",
  "Transparent Pad",
  "Batch ZIP",
] as const;

const GUARANTEES = [
  {
    icon: Lock,
    title: "Zero server uploads",
    description:
      "All decoding, step scaling, WebAssembly encoding, and ZIP archiving remain completely inside local browser memory.",
  },
  {
    icon: Sparkles,
    title: "2× progressive step downscaling",
    description:
      "Multi-step resampling keeps icons, UI screenshots, and fine product textures crisp without moiré shimmer.",
  },
  {
    icon: Layers,
    title: "True transparency preservation",
    description:
      "Pad mode supports pure transparent margins alongside studio white or black—never corrupting PNG cutouts.",
  },
  {
    icon: Cpu,
    title: "Parallel OffscreenCanvas workers",
    description:
      "Processes large image batches cleanly across Web Workers while releasing intermediate canvas memory immediately.",
  },
] as const;

export default function ImageResizerPage() {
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

      <div className="relative mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12">
        <ToolPageHeader
          categoryLabel="Image tools"
          titleLeading="Batch image"
          titleAccent="resizer"
          description="Resize images in bulk by exact pixels, percentage scale, or social presets. Features 2× progressive sharpening, transparent studio padding, Web Worker processing, and fast ZIP export."
          badges={HEADER_BADGES}
          formatChips={FORMAT_CHIPS}
        />

        <ResizerWorkspace />

        <ToolSeoSection
          idPrefix="resizer"
          workflowHeading="How batch image resizing works"
          workflowDescription="Prepare social graphics, clean e-commerce thumbnails, and responsive web assets in four fast steps."
          workflowSteps={RESIZER_WORKFLOW_STEPS}
          capabilitiesHeading="Engineered for crispness, speed, and alpha control"
          capabilitiesDescription="Combines bounded Web Workers, progressive scaling, transparency-aware padding, and tuned WebAssembly encoders."
          capabilities={RESIZER_CAPABILITIES}
          capabilitiesActionLink={{
            label: "Need strict file-size budgets? Try Batch Image Compressor",
            href: "/image/batch-compressor",
          }}
          acceptedFormatsLabel="Supported inputs & codecs"
          acceptedFormatsText="Reads JPEG, PNG, WebP, GIF, BMP, AVIF, and SVG (up to 35 MB each). Exports smart Auto, PNG (OxiPNG), JPEG (MozJPEG), WebP (libwebp Sharp YUV), and AVIF."
          guaranteesHeading="Browser-native privacy and production output quality"
          guarantees={GUARANTEES}
          calloutPrompt="Also need background cutouts or multi-format conversions? Jump directly to Background Remover or Image Converter."
          relatedLinks={[
            { label: "Batch Compressor", href: "/image/batch-compressor" },
            { label: "Image Converter", href: "/image/converter" },
            { label: "Background Remover", href: "/image/remove-bg" },
          ]}
          faqs={RESIZER_FAQS}
        />
      </div>
    </main>
  );
}
