import { Cpu, Lock, SearchCheck, ShieldCheck } from "lucide-react";
import { ToolPageHeader } from "@/components/image/shared/ToolPageHeader";
import { ToolSeoSection } from "@/components/image/shared/ToolSeoSection";
import JsonViewerWorkspace from "./JsonViewerWorkspace";
import {
  JSON_VIEWER_CAPABILITIES,
  JSON_VIEWER_FAQS,
  JSON_VIEWER_WORKFLOW_STEPS,
} from "./jsonViewerSeoContent";

export type { JsonValue } from "./lib/types";

const HEADER_BADGES = [
  { label: "100% Browser-Local", variant: "success" as const, showCheckIcon: true },
  {
    label: "Web Worker · Up to 10 MB",
    variant: "outline" as const,
    mono: true,
  },
];

const FORMAT_CHIPS = [
  "Tree Explorer",
  "Beautify / Minify",
  "Line & Col Errors",
  "JSONPath Query",
  "Structural Diff",
  "CSV / XML Export",
  "Schema Validator",
] as const;

const GUARANTEES = [
  {
    icon: Lock,
    title: "Strict client-side privacy",
    description:
      "Every parse, tree expansion, schema check, conversion, and structural diff runs locally in browser memory—sensitive API keys and payloads never leave your machine.",
  },
  {
    icon: Cpu,
    title: "Web Worker & virtualized speed",
    description:
      "Dedicated Web Worker parsing and windowed rendering keep scrolling, searching, and editing responsive even on multi-megabyte or deeply nested payloads.",
  },
  {
    icon: SearchCheck,
    title: "Accurate diagnostics & duplicate detection",
    description:
      "Cross-browser diagnostic scanning reports exact error line, column, and caret snippets while surfacing duplicate object keys before they cause subtle bugs.",
  },
  {
    icon: ShieldCheck,
    title: "Keyboard-first & accessible",
    description:
      "Full arrow-key tree navigation, interactive path breadcrumbs, accessible toolbars, high-contrast syntax colors, and one-click copy for keys, values, and paths.",
  },
] as const;

/**
 * Server-rendered JSON Viewer & Formatter page wrapping the interactive client workbench
 * with crawlable headings, workflow steps, technical capabilities, and FAQs.
 */
export default function JsonViewerPage() {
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

      <div className="relative mx-auto max-w-7xl px-4 py-8 md:px-6 md:py-10">
        <ToolPageHeader
          categoryLabel="Developer & Mock Tools"
          titleLeading="JSON Viewer &"
          titleAccent="formatter"
          description="Inspect, validate, format, query, diff, and convert JSON payloads in a split-pane workbench powered by Web Workers and virtualized tree exploration."
          badges={HEADER_BADGES}
          formatChips={FORMAT_CHIPS}
          className="mb-6"
        />

        <JsonViewerWorkspace />

        <ToolSeoSection
          idPrefix="json-viewer"
          workflowBadge="JSON workflow"
          workflowHeading="From raw payload to structured insights in seconds"
          workflowDescription="Paste, upload, or fetch JSON and work comfortably across code, interactive tree, cards, queries, and structural diffs."
          workflowSteps={JSON_VIEWER_WORKFLOW_STEPS}
          capabilitiesBadge="Workbench engine"
          capabilitiesHeading="Built for complex API responses and massive JSON dumps"
          capabilitiesDescription="Engineered for real developer debugging with non-blocking Web Worker parsing, exact syntax diagnostics, and zero-truncation tree exploration."
          capabilities={JSON_VIEWER_CAPABILITIES}
          capabilitiesActionLink={{
            label: "Need mock user payloads? Open Mock Profile Generator",
            href: "/mock/profile",
          }}
          acceptedFormatsLabel="Supported inputs, path notations & exports"
          acceptedFormatsText="Inputs: Raw Paste, .json / .txt Drop & Upload (up to 10 MB), Public CORS URLs · Paths: JSONPath ($..key), JS Dot/Bracket, RFC 6901 JSON Pointer · Exports: Formatted .json (2/4 spaces, tabs), Minified .min.json, RFC 4180 CSV, Indented XML, Structural Diff Report"
          guaranteesHeading="Designed for privacy, accuracy, and large-file speed"
          guarantees={GUARANTEES}
          calloutPrompt="Explore more Quantipixor developer and diagramming utilities:"
          relatedLinks={[
            { label: "Diagram Studio", href: "/diagrams" },
            { label: "Mock Profile Generator", href: "/mock/profile" },
            { label: "Stripe Test Customers", href: "/mock/stripe-test-customers" },
            { label: "Read JSON Viewer Guide", href: "/help#json" },
          ]}
          faqs={JSON_VIEWER_FAQS}
        />
      </div>
    </main>
  );
}
