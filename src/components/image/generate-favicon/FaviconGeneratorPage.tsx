import { Layers, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { ToolPageHeader } from "@/components/image/shared/ToolPageHeader";
import { ToolSeoSection } from "@/components/image/shared/ToolSeoSection";
import FaviconGeneratorWorkspace from "./client/FaviconGeneratorWorkspace";
import {
  FAVICON_CAPABILITIES,
  FAVICON_FAQS,
  FAVICON_WORKFLOW_STEPS,
} from "./faviconContent";

const HEADER_BADGES = [
  { label: "100% Local", variant: "success" as const, showCheckIcon: true },
  { label: "Max 10 MB", variant: "outline" as const, mono: true },
];

const FORMAT_CHIPS = [
  "PNG 16–512",
  "Apple Touch 180",
  "Multi-res favicon.ico",
  "favicon.svg",
  "site.webmanifest",
  "browserconfig.xml",
] as const;

const GUARANTEES = [
  {
    icon: Lock,
    title: "Zero server uploads",
    description:
      "Your logo, brand assets, cropping, ICO packing, and ZIP creation remain entirely inside your browser.",
  },
  {
    icon: Sparkles,
    title: "Crisp 16×16 & 32×32 icons",
    description:
      "Multi-step 2× downscaling paired with subtle edge sharpening keeps tiny browser-tab icons legible instead of muddy.",
  },
  {
    icon: ShieldCheck,
    title: "Transparency & SVG preserved",
    description:
      "Full 8-bit alpha stays intact across all PNG and ICO frames, plus SVG inputs export favicon.svg alongside raster sizes.",
  },
  {
    icon: Layers,
    title: "Complete deployment bundle",
    description:
      "Includes desktop ICO, Apple Touch Icon, Android Chrome 192/512 icons, Windows tile config, webmanifest, and copyable HTML tags.",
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

      <div className="relative mx-auto max-w-4xl px-4 py-8 md:px-6 md:py-12">
        <ToolPageHeader
          categoryLabel="Image tools"
          titleLeading="Favicon"
          titleAccent="generator"
          description="Upload your logo or SVG, frame a crisp square crop, and generate a complete multi-resolution favicon ZIP package — processed 100% locally in your browser."
          badges={HEADER_BADGES}
          formatChips={FORMAT_CHIPS}
        />

        <FaviconGeneratorWorkspace />

        <ToolSeoSection
          idPrefix="favicon"
          workflowHeading="How favicon generation works"
          workflowDescription="Turn any high-resolution logo or vector SVG into a production-ready favicon suite in four quick steps."
          workflowSteps={FAVICON_WORKFLOW_STEPS}
          capabilitiesBadge="Package contents"
          capabilitiesHeading="Every icon size and manifest file your site needs"
          capabilitiesDescription="Exports desktop, iOS, Android, PWA, and Windows assets together with ready-to-paste HTML link tags."
          capabilities={FAVICON_CAPABILITIES}
          capabilitiesActionLink={{
            label: "Need to convert assets first? Open Image Converter",
            href: "/image/converter",
          }}
          guaranteesHeading="Designed for sharp micro-icons and modern browsers"
          guarantees={GUARANTEES}
          calloutPrompt="Need to strip a background or optimize PNGs first?"
          relatedLinks={[
            { label: "Background Remover", href: "/image/remove-bg" },
            { label: "Batch Compressor", href: "/image/batch-compressor" },
            { label: "Read Favicon Guide", href: "/help#favicon" },
          ]}
          faqs={FAVICON_FAQS}
        />
      </div>
    </main>
  );
}
