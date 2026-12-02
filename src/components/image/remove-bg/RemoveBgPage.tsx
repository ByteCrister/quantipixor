import { Layers, Lock, Scissors, ShieldCheck } from "lucide-react";
import { ToolPageHeader } from "@/components/image/shared/ToolPageHeader";
import { ToolSeoSection } from "@/components/image/shared/ToolSeoSection";
import RemoveBgWorkspace from "./client/RemoveBgWorkspace";
import {
  REMOVE_BG_CAPABILITIES,
  REMOVE_BG_FAQS,
  REMOVE_BG_WORKFLOW_STEPS,
} from "./removeBgContent";

const HEADER_BADGES = [
  { label: "Local AI + Cloud HD", variant: "success" as const, showCheckIcon: true },
  { label: "Transparent PNG · Full-Res", variant: "outline" as const, mono: true },
];

const FORMAT_CHIPS = [
  "PNG",
  "JPEG",
  "WebP",
  "AVIF",
  "WebGPU / WASM",
  "Full-Res Alpha Matte",
] as const;

const GUARANTEES = [
  {
    icon: Lock,
    title: "Local AI privacy by default",
    description:
      "Process personal portraits, documents, and unreleased product shots in browser WebGPU/WASM memory without server uploads.",
  },
  {
    icon: Scissors,
    title: "Crisp hair & edge decontamination",
    description:
      "Bilinear alpha upscaling preserves native dimensions while soft boundary color correction strips away fringe halos.",
  },
  {
    icon: Layers,
    title: "Interactive backdrop & comparison slider",
    description:
      "Inspect cutouts over checkerboard transparency, pure black, white, or a split before/after comparison before downloading.",
  },
  {
    icon: ShieldCheck,
    title: "Optional BRIA 2.0 Cloud fallback",
    description:
      "Switch cleanly between private in-device segmentation and optional cloud inference when configured on the deployment.",
  },
] as const;

export default function RemoveBgPage() {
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
          titleLeading="Background"
          titleAccent="remover"
          description="Remove image backgrounds cleanly at full resolution using private in-browser AI (RMBG-1.4) or optional Cloud HD. Crop, inspect alpha edges, and export transparent PNGs."
          badges={HEADER_BADGES}
          formatChips={FORMAT_CHIPS}
        />

        <RemoveBgWorkspace />

        <ToolSeoSection
          idPrefix="remove-bg"
          workflowHeading="How AI background removal works"
          workflowDescription="Create clean product cutouts, transparent logos, and profile portraits in seconds without leaving your browser."
          workflowSteps={REMOVE_BG_WORKFLOW_STEPS}
          capabilitiesHeading="Engineered for clean edges & native resolution"
          capabilitiesDescription="Separates foreground subjects accurately across hair, glass, furniture, and e-commerce photography."
          capabilities={REMOVE_BG_CAPABILITIES}
          capabilitiesActionLink={{
            label: "Convert transparent PNGs to WebP or AVIF in Image Converter",
            href: "/image/converter",
          }}
          acceptedFormatsLabel="Supported formats & limits"
          acceptedFormatsText="Accepts PNG, JPEG, WebP, BMP, and AVIF images up to 12 MB locally (5 MB on optional Cloud BRIA mode). Outputs full-resolution 32-bit RGBA PNG cutouts."
          guaranteesHeading="Privacy, edge accuracy, and transparency fidelity"
          guarantees={GUARANTEES}
          calloutPrompt="Need social or marketplace canvas dimensions after removing your background? Resize cutouts with transparent padding in Image Resizer."
          relatedLinks={[
            { label: "Image Resizer", href: "/image/resizer" },
            { label: "Image Converter", href: "/image/converter" },
            { label: "Favicon Generator", href: "/image/generate-favicon" },
          ]}
          faqs={REMOVE_BG_FAQS}
        />
      </div>
    </main>
  );
}
