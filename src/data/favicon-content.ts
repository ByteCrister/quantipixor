import type {
  CapabilityCardItem,
  WorkflowStepItem,
} from "@/components/image/shared/ToolSeoSection";
import type { ToolFaqItem } from "@/utils/image/shared/seoJsonLd";

export const FAVICON_WORKFLOW_STEPS: readonly WorkflowStepItem[] = [
  {
    step: "01",
    title: "Upload or paste your mark",
    description:
      "Drop, browse, or paste (Ctrl+V) a PNG, SVG, WebP, JPEG, AVIF, GIF, BMP, or ICO file up to 10 MB. Binary and SVG validation runs immediately.",
  },
  {
    step: "02",
    title: "Frame, pad & style live",
    description:
      "Choose Contain for full wordmarks or Cover to crop tight, add safe padding, adjust corners (square, rounded, squircle, circle), and pick transparent or solid backdrops.",
  },
  {
    step: "03",
    title: "Verify across real contexts",
    description:
      "Inspect real-time 16×16 light and dark browser tabs, Google Search snippets, iOS Home Screen tiles, and side-by-side sharpening before exporting.",
  },
  {
    step: "04",
    title: "Export ZIP or individual files",
    description:
      "Customize sizes, path prefix, and manifest metadata, build off-thread via OxiPNG WebAssembly, download favicons.zip or individual files, and copy your tags.",
  },
] as const;

export const FAVICON_CAPABILITIES: readonly CapabilityCardItem[] = [
  {
    title: "Multi-Resolution favicon.ico",
    badge: "16px – 256px",
    summary:
      "Encodes 16×16, 32×32, 48×48 (and optional 64, 128, 256 px) frames with spec-compliant 32-bit BGRA DIB + 1-bpp AND masks and compact PNG-in-ICO frames.",
  },
  {
    title: "Standard & Custom PNG Sizes",
    badge: "OxiPNG Lossless",
    summary:
      "Generates favicon-16x16 through 128x128 plus any custom PNG dimensions (8–1024 px) using a single 2× mipmap pyramid and premultiplied-alpha sharpening.",
  },
  {
    title: "iOS & Android PWA Icons",
    badge: "Apple + Maskable",
    summary:
      "Outputs apple-touch-icon.png (180×180) with optional opaque iOS backdrop protection, android-chrome-192x192.png, 512x512, and optional safe-zone maskable icons.",
  },
  {
    title: "Vector favicon.svg Export",
    badge: "Scalable SVG",
    summary:
      "Uploading an SVG logo rasterizes crisp 1024px masters for PNG/ICO and exports an optimized, style-matched vector favicon.svg.",
  },
  {
    title: "Manifest & Windows Tile Files",
    badge: "JSON + XML",
    summary:
      "Creates site.webmanifest (app name, short name, theme & splash colors, display mode, icon purposes) and optional browserconfig.xml + mstile-150x150.png.",
  },
  {
    title: "Synced HTML & Next.js Snippets",
    badge: "Path-Aware",
    summary:
      "Generates exact HTML <head> tags and Next.js App Router Metadata snippets reflecting your chosen icon set and custom deployment path prefix.",
  },
] as const;

export const FAVICON_FAQS: readonly ToolFaqItem[] = [
  {
    q: "Are my logos or brand artwork uploaded to a server?",
    a: "No. Image decoding, SVG vector composition, mipmap downscaling, premultiplied sharpening, OxiPNG WASM compression, ICO binary packing, and ZIP creation all run locally inside your browser using a Web Worker.",
  },
  {
    q: "How does Quantipixor handle non-square logos or wide wordmarks?",
    a: "Contain mode (default) centers your entire logo inside a square canvas without cropping off the sides, while Cover mode fills the square so you can pan and zoom into a specific symbol. Both update live across every preview.",
  },
  {
    q: "Why does Apple Touch Icon have a separate opaque background option?",
    a: "iOS automatically rounds apple-touch-icon.png and replaces any transparent pixels with solid black. Enabling an opaque iOS backdrop fills the 180×180 square cleanly with white or your brand color while keeping browser favicons transparent.",
  },
  {
    q: "What is included in the Complete Bundle vs Modern Minimal preset?",
    a: "Complete Bundle exports multi-resolution favicon.ico, PNGs (16, 32, 48, 64, 128), apple-touch-icon.png (180), android-chrome 192 & 512, mstile-150x150.png, browserconfig.xml, site.webmanifest, HTML snippet, and favicon.svg for SVG inputs. Modern Minimal trims legacy tiles and extra PNGs down to favicon.ico, 32px PNG, SVG, Apple 180, Android 192/512, and manifest.",
  },
  {
    q: "Can I add custom dimensions or download individual files instead of a ZIP?",
    a: "Yes. You can add any custom square PNG size from 8×8 to 1024×1024 px, generate an Android adaptive maskable 512×512 icon, and save any individual image, manifest, or HTML snippet directly without unpacking the ZIP.",
  },
] as const;
