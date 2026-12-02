import type {
  CapabilityCardItem,
  WorkflowStepItem,
} from "@/components/image/shared/ToolSeoSection";
import type { ToolFaqItem } from "@/utils/image/shared/seoJsonLd";

export const JSON_VIEWER_FEATURE_LIST = [
  "Split-pane JSON code editor with virtualized line numbers, syntax highlighting, and exact line/column error diagnostics",
  "Virtualized hierarchical JSON tree explorer supporting large and deeply nested payloads with collapse previews, guide lines, and keyboard navigation",
  "Beautify and minify JSON with configurable 2-space, 4-space, or tab indentation plus non-destructive A–Z / Z–A key sorting",
  "Interactive key/value search with case-sensitive, regular expression, and scope filters plus prev/next match jumping",
  "JSONPath query extractor, RFC 4180 JSON-to-CSV and JSON-to-XML converters, and browser-local JSON Schema validator",
  "Structural JSON diff comparison showing added, removed, modified, and type-changed nodes with exportable diff reports",
] as const;

export const JSON_VIEWER_WORKFLOW_STEPS: readonly WorkflowStepItem[] = [
  {
    step: "01",
    title: "Paste, drop, or fetch JSON",
    description:
      "Paste raw JSON into the line-numbered editor, drag-and-drop a .json file up to 10 MB, load sample payloads, or fetch a public CORS-enabled API URL.",
  },
  {
    step: "02",
    title: "Validate & format cleanly",
    description:
      "Background Web Worker parsing verifies syntax with exact line/column error snippets, flags duplicate keys, and formats or minifies with 2 spaces, 4 spaces, or tabs.",
  },
  {
    step: "03",
    title: "Explore tree, paths & diff",
    description:
      "Navigate collapsed previews, expand by depth, search keys/values with regex, inspect JSONPath/JSON Pointer breadcrumbs, or switch to structural Compare Diff mode.",
  },
  {
    step: "04",
    title: "Copy, query & export",
    description:
      "Copy individual keys, values, paths, or subtrees, evaluate JSONPath queries, validate against JSON Schema, or export clean .json, .min.json, .csv, and .xml files.",
  },
] as const;

export const JSON_VIEWER_CAPABILITIES: readonly CapabilityCardItem[] = [
  {
    title: "Virtualized JSON Tree",
    badge: "Large Payloads",
    summary:
      "Iterative flat-row tree projection and windowed rendering keep huge arrays and deeply nested objects smooth with guide lines, collapsed previews, color swatches, and full keyboard navigation.",
  },
  {
    title: "Precision Syntax & Duplicate Diagnostics",
    badge: "Line + Column",
    summary:
      "Cross-browser diagnostic scanner pinpoints exact syntax error line, column, and snippet—plus non-destructive duplicate-key detection so silent overwrites never slip through.",
  },
  {
    title: "Format, Minify & Non-Destructive Sort",
    badge: "2 / 4 / Tab",
    summary:
      "Prettify compressed API responses, strip whitespace for production payloads, or sort object keys A–Z / Z–A in the viewer without mutating your source document until you choose to apply it.",
  },
  {
    title: "JSONPath Query & Node Inspector",
    badge: "Path Explorer",
    summary:
      "Click any tree node for interactive breadcrumbs, JSONPath, JS path, and RFC 6901 JSON Pointer copy actions, or run JSONPath queries (wildcards, slices, recursive descent) to extract subsets.",
  },
  {
    title: "Structural JSON Diff Compare",
    badge: "Side-by-Side",
    summary:
      "Compare two JSON documents structurally—not just line-by-line text—highlighting added, removed, modified, and type-changed fields with a one-click diff report.",
  },
  {
    title: "CSV, XML & JSON Schema Tools",
    badge: "All-in-One",
    summary:
      "Flatten JSON arrays into RFC 4180 CSV spreadsheets, convert hierarchies to well-formed XML, or infer and validate JSON Schema Draft 2020-12 rules completely locally.",
  },
] as const;

export const JSON_VIEWER_FAQS: readonly ToolFaqItem[] = [
  {
    q: "Does Quantipixor upload my JSON data to any server?",
    a: "No. Parsing, validation, tree rendering, search, formatting, conversions, schema checks, and structural diff comparisons run 100% locally in your browser via Web Workers. Only explicit 'Load from URL' requests fetch the remote endpoint you specify.",
  },
  {
    q: "How large a JSON file can the viewer handle?",
    a: "You can paste or upload JSON files up to 10 MB. Heavy parsing and search run off the main thread in a dedicated Web Worker, while the tree viewer and formatted output use windowed virtualization so large documents stay smooth.",
  },
  {
    q: "Can I detect duplicate keys in JSON?",
    a: "Yes. While standard JSON.parse silently overwrites earlier duplicate keys, Quantipixor's token scanner inspects your input and warns you with the exact line, column, and JSONPath of every duplicate key.",
  },
  {
    q: "Does sorting keys alphabetically modify my original JSON input?",
    a: "No. Toggling key sorting in the viewer creates a non-destructive sorted representation for easier inspection. Your raw editor text remains untouched unless you explicitly click 'Apply to Editor'.",
  },
  {
    q: "What export and conversion formats are supported?",
    a: "You can copy individual keys, values, paths, or subtrees, download formatted (.json) or minified (.min.json) files, convert JSON into CSV (with comma, semicolon, or tab delimiters) or XML, and export JSONPath query results.",
  },
] as const;
