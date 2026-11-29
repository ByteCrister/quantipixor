import type {
  CapabilityCardItem,
  WorkflowStepItem,
} from "@/components/image/shared/ToolSeoSection";
import type { ToolFaqItem } from "@/utils/image/shared/seoJsonLd";

export interface ResizerPresetItem {
  readonly id: string;
  readonly label: string;
  readonly width: number;
  readonly height: number;
  readonly category: string;
}

export const RESIZER_PRESETS: readonly ResizerPresetItem[] = [
  { id: "ig-square", label: "Instagram Square", width: 1080, height: 1080, category: "Social" },
  { id: "ig-portrait", label: "Instagram Portrait", width: 1080, height: 1350, category: "Social" },
  { id: "og-share", label: "Open Graph / Share", width: 1200, height: 630, category: "Web" },
  { id: "hd-720", label: "HD 720p", width: 1280, height: 720, category: "Video" },
  { id: "fhd-1080", label: "Full HD 1080p", width: 1920, height: 1080, category: "Web" },
  { id: "uhd-4k", label: "4K UHD", width: 3840, height: 2160, category: "Print/Display" },
  { id: "thumb-400", label: "Product Thumbnail", width: 400, height: 400, category: "E-commerce" },
] as const;

export const RESIZER_WORKFLOW_STEPS: readonly WorkflowStepItem[] = [
  {
    step: "01",
    title: "Add one or dozens of images",
    description:
      "Drag and drop batches of PNG, JPEG, WebP, AVIF, SVG, or GIF images—automatic content hashing deduplicates repeat files.",
  },
  {
    step: "02",
    title: "Pick pixel dimensions, preset, or % scale",
    description:
      "Enter exact pixel targets, choose a social/web preset, or switch to Percentage scaling with aspect-ratio lock and no-upscale safety.",
  },
  {
    step: "03",
    title: "Choose fit behavior & alpha-safe export",
    description:
      "Control Contain, Cover center-crop, Stretch, or Pad with Transparent, White, or Black fill, plus Auto/MozJPEG/OxiPNG/WebP/AVIF encoding.",
  },
  {
    step: "04",
    title: "Batch resize in Web Workers & export ZIP",
    description:
      "OffscreenCanvas workers process files concurrently off the UI thread so you can download individually or as one fast ZIP.",
  },
] as const;

export const RESIZER_CAPABILITIES: readonly CapabilityCardItem[] = [
  {
    title: "Progressive 2× Step Scaling",
    badge: "Sharp downsamples",
    summary:
      "Avoids blurry single-pass canvas shrinkage by stepping down in crisp 2× passes before final sampling and releasing intermediate memory immediately.",
  },
  {
    title: "Off-Main-Thread Worker Pool",
    badge: "OffscreenCanvas + WASM",
    summary:
      "Runs decoding, scaling, and MozJPEG/libwebp/OxiPNG encoding across bounded parallel workers while keeping UI scrolling silky at 60 fps.",
  },
  {
    title: "Transparent Pad & Alpha Control",
    badge: "PNG · WebP · AVIF safe",
    summary:
      "Fixed opaque black bar artifacts: pad transparent PNG product photos cleanly with full transparency or pick crisp white/black studio backgrounds.",
  },
  {
    title: "Instant STORE ZIP Packaging",
    badge: "Fast batch download",
    summary:
      "Packages already-compressed resized assets using zero-overhead STORE ZIP framing rather than burning CPU re-deflating compressed pixels.",
  },
] as const;

export const RESIZER_FAQS: readonly ToolFaqItem[] = [
  {
    q: "Why does multi-step downscaling look sharper than standard browser resizing?",
    a: "Standard single-pass canvas drawImage drops samples when shrinking large 4K photos down to thumbnails, causing aliasing shimmer and mushy typography. Stepping down in 2× increments preserves clean micro-contrast across edges and text.",
  },
  {
    q: "Can I pad product images to square dimensions while keeping transparency?",
    a: "Yes. Set Fit Mode to Pad, pick Transparent fill, and choose Auto (which selects PNG/WebP for alpha images), PNG, WebP, or AVIF. Only opaque formats like JPEG flatten transparency cleanly to white or black.",
  },
  {
    q: "How does percentage scaling work in batch mode?",
    a: "Switching to Percentage mode scales every queued image proportionally relative to its own natural width and height (for example, 50% halves every file's dimensions individually even across mixed landscape and portrait batches).",
  },
  {
    q: "Do resized batches get uploaded anywhere?",
    a: "No. Decoding, EXIF auto-orientation, step scaling, MozJPEG/OxiPNG/WebP/AVIF encoding, and ZIP archiving all execute inside local browser Web Workers with zero external network transfers.",
  },
] as const;
