import { Cpu, Focus, Lock, ShieldCheck } from "lucide-react";
import { ToolPageHeader } from "@/components/image/shared/ToolPageHeader";
import { ToolSeoSection } from "@/components/image/shared/ToolSeoSection";
import FaviconGeneratorWorkspace from "./client/FaviconGeneratorWorkspace";
import {
  FAVICON_CAPABILITIES,
  FAVICON_FAQS,
  FAVICON_WORKFLOW_STEPS,
} from "../../../data/favicon-content";

const HEADER_BADGES = [
  { label: "100% Local · Worker", variant: "success" as const, showCheckIcon: true },
  { label: "Max 10 MB", variant: "outline" as const, mono: true },
];

const FORMAT_CHIPS = [
  "Multi-res favicon.ico",
  "PNG 16–1024",
  "Apple Touch 180",
  "PWA 192/512 + Maskable",
  "Vector favicon.svg",
  "site.webmanifest",
  "HTML & Next.js Tags",
] as const;

const GUARANTEES = [
  {
    icon: Lock,
    title: "Zero server uploads",
    description:
      "Every decode, square composition, OxiPNG WASM compression, ICO binary frame, and ZIP archive stays inside your local browser memory.",
  },
  {
    icon: Focus,
    title: "Halo-free micro-icon sharpness",
    description:
      "Progressive 2× mipmap downscaling paired with premultiplied-alpha edge sharpening keeps 16×16 and 32×32 icons crisp without edge halos.",
  },
  {
    icon: ShieldCheck,
    title: "iOS & dark-tab ready",
    description:
      "Preview transparency on both light and dark browser tabs simultaneously, and protect apple-touch-icon.png from black transparent fills on iOS.",
  },
  {
    icon: Cpu,
    title: "Responsive Web Worker pipeline",
    description:
      "Heavy OxiPNG encoding, ICO assembly, and ZIP packaging execute off the main UI thread with clean cancellation and instant live previews.",
  },
] as const;

export default function FaviconGeneratorPage() {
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
          titleLeading="Favicon"
          titleAccent="generator"
          description="Upload or paste any logo or SVG, frame and style your square icon with live light/dark tab & iOS previews, and export a production-ready favicon ZIP or individual assets — 100% locally in your browser."
          badges={HEADER_BADGES}
          formatChips={FORMAT_CHIPS}
        />

        <FaviconGeneratorWorkspace />

        <ToolSeoSection
          idPrefix="favicon"
          workflowHeading="How favicon generation works"
          workflowDescription="Transform any high-resolution logo, wordmark, or vector SVG into a verified multi-platform icon suite in four steps."
          workflowSteps={FAVICON_WORKFLOW_STEPS}
          capabilitiesBadge="Package & standards"
          capabilitiesHeading="Every icon format, manifest, and tag snippet in sync"
          capabilitiesDescription="Choose Complete Bundle, Modern Minimal, or custom PNG dimensions — generated snippets and manifests always match the exact files you export."
          capabilities={FAVICON_CAPABILITIES}
          capabilitiesActionLink={{
            label: "Need to convert or optimize source art? Open Image Converter",
            href: "/image/converter",
          }}
          acceptedFormatsLabel="Supported input formats & export outputs"
          acceptedFormatsText="Reads PNG, APNG, JPEG, WebP, SVG, AVIF, GIF, BMP, and ICO (up to 10 MB). Exports spec-compliant multi-resolution favicon.ico, OxiPNG-optimized PNGs (16–1024 px), Apple Touch Icon (180×180), Android Chrome PWA (192×192, 512×512, optional maskable), style-matched favicon.svg, site.webmanifest, optional browserconfig.xml, HTML <head> tags, and Next.js Metadata."
          guaranteesHeading="Engineered for crisp micro-icons and real-world browser compatibility"
          guarantees={GUARANTEES}
          calloutPrompt="Also need batch resizing, format conversions, or bulk compression?"
          relatedLinks={[
            { label: "Image Resizer", href: "/image/resizer" },
            { label: "Batch Compressor", href: "/image/batch-compressor" },
            { label: "Read Favicon Guide", href: "/help#favicon" },
          ]}
          faqs={FAVICON_FAQS}
        />
      </div>
    </main>
  );
}
