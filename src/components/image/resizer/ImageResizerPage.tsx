import { Cpu, Layers, Lock, Scaling } from "lucide-react";
import { ToolPageHeader } from "@/components/image/shared/ToolPageHeader";
import { ToolSeoSection } from "@/components/image/shared/ToolSeoSection";
import ResizerWorkspace from "./client/ResizerWorkspace";
import {
  RESIZER_CAPABILITIES,
  RESIZER_FAQS,
  RESIZER_WORKFLOW_STEPS,
} from "../../../data/resizer-content";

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
  "9-Point Focal Crop",
  "Transparent Pad",
  "Before/After Compare",
] as const;

const GUARANTEES = [
  {
    icon: Lock,
    title: "Zero server uploads",
    description:
      "All binary inspection, step scaling, WebAssembly encoding, before/after previews, and ZIP archiving execute strictly inside local browser memory.",
  },
  {
    icon: Scaling,
    title: "2× progressive step downscaling",
    description:
      "Multi-step resampling keeps icons, UI screenshots, and fine product textures crisp without moiré shimmer or wasted intermediate canvas copies.",
  },
  {
    icon: Layers,
    title: "True transparency & focal crop control",
    description:
      "Pad mode supports pure transparent margins alongside studio white, black, or custom hex colors, while Cover crop lets you anchor any corner or edge.",
  },
  {
    icon: Cpu,
    title: "Parallel OffscreenCanvas workers",
    description:
      "Processes large image batches cleanly across bounded Web Workers with heavy-file RAM throttling and instant cancellation.",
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
          description="Resize single photos or up to 1,500 images by exact pixels, percentage scale, or social presets. Features 2× progressive sharpening, 9-point focal cropping, transparent studio padding, and before/after comparison."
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
          capabilitiesDescription="Combines bounded Web Workers, progressive scaling, focal-anchored cropping, transparency-aware padding, and tuned WebAssembly encoders."
          capabilities={RESIZER_CAPABILITIES}
          capabilitiesActionLink={{
            label: "Need strict file-size budgets? Try Batch Image Compressor",
            href: "/image/batch-compressor",
          }}
          acceptedFormatsLabel="Supported inputs & codecs"
          acceptedFormatsText="Reads PNG, JPEG, WebP, AVIF, GIF, BMP, ICO, and SVG (up to 35 MB each; up to 1,500 files per queue). Exports smart Auto, Keep Original, PNG (OxiPNG), JPEG (MozJPEG), WebP (libwebp Sharp YUV), and AVIF."
          guaranteesHeading="Browser-native privacy and production output quality"
          guarantees={GUARANTEES}
          calloutPrompt="Also need batch size compression, format conversions, or multi-size favicons?"
          relatedLinks={[
            { label: "Batch Compressor", href: "/image/batch-compressor" },
            { label: "Image Converter", href: "/image/converter" },
            { label: "Favicon Generator", href: "/image/generate-favicon" },
          ]}
          faqs={RESIZER_FAQS}
        />
      </div>
    </main>
  );
}
