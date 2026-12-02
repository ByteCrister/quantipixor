import { Cpu, DraftingCompass, Lock, ShieldCheck } from "lucide-react";
import { DiagramStudio } from "@/components/diagrams/DiagramStudio";
import { ToolPageHeader } from "@/components/image/shared/ToolPageHeader";
import { ToolSeoSection } from "@/components/image/shared/ToolSeoSection";
import {
  DIAGRAM_CAPABILITIES,
  DIAGRAM_FAQS,
  DIAGRAM_WORKFLOW_STEPS,
} from "./diagramSeoContent";

const HEADER_BADGES = [
  { label: "Browser-Local", variant: "success" as const, showCheckIcon: true },
  {
    label: "Visual Canvas · Mermaid · PlantUML",
    variant: "outline" as const,
    mono: true,
  },
];

const FORMAT_CHIPS = [
  "61+ Shapes & Tech Symbols",
  "Vector PDF",
  "SVG",
  "PNG (1x–4x)",
  "JPG / WebP",
  ".QPX.JSON",
  "Mermaid",
  "PlantUML",
] as const;

const GUARANTEES = [
  {
    icon: Lock,
    title: "Local-first architecture & IndexedDB storage",
    description:
      "Visual diagrams, uploaded PNG/SVG assets, undo history, and SVG/PNG/PDF exports run directly in your browser with high-capacity IndexedDB persistence.",
  },
  {
    icon: DraftingCompass,
    title: "Zero-drift canonical vector geometry",
    description:
      "Every shape, technical symbol, connector, and wrapped text block renders from the same vector scene model for consistent live editing and exports.",
  },
  {
    icon: Cpu,
    title: "Engineered for large architecture diagrams",
    description:
      "Memoized node/connector items, RAF-throttled drag gestures, structural undo sharing, and viewport bounds culling keep 500+ node diagrams responsive.",
  },
  {
    icon: ShieldCheck,
    title: "Precision layout & keyboard workflow",
    description:
      "Includes smart alignment guides, snap-to-grid, distribute, grouping, locking, z-order layering, rotation, copy/paste, and right-click context menus.",
  },
] as const;

export default function DiagramStudioPage() {
  return (
    <main className="relative w-full overflow-x-clip">
      <section aria-label="Diagram Studio workspace">
        <DiagramStudio />
      </section>

      <div className="relative border-t border-black/8 bg-[var(--background)] dark:border-white/10">
        <div
          className="pointer-events-none absolute left-0 top-0 h-72 w-72 -translate-x-1/3 rounded-full bg-[#1856FF]/8 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute right-0 top-32 h-56 w-56 translate-x-1/4 rounded-full bg-[#3A344E]/12 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
          <ToolPageHeader
            categoryLabel="Developer & Architecture Tools"
            titleLeading="Diagram &"
            titleAccent="architecture studio"
            description="Create system architecture diagrams, flowcharts, ERDs, and sequence flows using 61+ editable vector shapes, smart connectors, images, or live Mermaid & PlantUML code — then export cleanly to SVG, PNG, JPG, WebP, Vector PDF, and editable .qpx.json."
            badges={HEADER_BADGES}
            formatChips={FORMAT_CHIPS}
            className="mb-4"
          />

          <ToolSeoSection
            idPrefix="diagrams"
            workflowBadge="Diagram workflow"
            workflowHeading="From system sketch to publication-ready vector diagram"
            workflowDescription="Build clean technical diagrams visually on the canvas or author structured diagrams as code in four straightforward steps."
            workflowSteps={DIAGRAM_WORKFLOW_STEPS}
            capabilitiesBadge="Diagramming engine"
            capabilitiesHeading="Built for software architecture, flowcharts, and documentation"
            capabilitiesDescription="Every general shape, cloud architecture symbol, connector route, and export format is unified around a strict, versioned diagram model."
            capabilities={DIAGRAM_CAPABILITIES}
            capabilitiesActionLink={{
              label: "Working with API payloads? Open JSON Viewer",
              href: "/mock/json-viewer",
            }}
            acceptedFormatsLabel="Supported shapes, engines & export formats"
            acceptedFormatsText="Visual Canvas (General, Flowchart, Frontend, Backend/API, Database/Storage, Infrastructure/Network, DevOps/CI-CD) · Mermaid (ERD, Flowchart, Sequence, Class) · PlantUML (Use Case, Activity) · Exports: SVG, Vector PDF 1.4, PNG (transparent/solid 1x–4x), JPG, WebP, .qpx.json, .mmd, .puml"
            guaranteesHeading="Designed for accuracy, speed, and editable longevity"
            guarantees={GUARANTEES}
            calloutPrompt="Need supporting image or developer utilities alongside your diagrams?"
            relatedLinks={[
              { label: "Image Converter", href: "/image/converter" },
              { label: "Batch Image Resizer", href: "/image/resizer" },
              { label: "JSON Viewer", href: "/mock/json-viewer" },
              { label: "Read Diagram Guide", href: "/help#diagrams" },
            ]}
            faqs={DIAGRAM_FAQS}
          />
        </div>
      </div>
    </main>
  );
}
