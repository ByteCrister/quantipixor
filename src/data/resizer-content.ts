import type {
  CapabilityCardItem,
  WorkflowStepItem,
} from "@/components/image/shared/ToolSeoSection";
import type { ToolFaqItem } from "@/utils/image/shared/seoJsonLd";

export type ResizerPresetCategory =
  | "All"
  | "Social"
  | "Web"
  | "Video"
  | "E-commerce";

export interface ResizerPresetItem {
  readonly id: string;
  readonly label: string;
  readonly width: number;
  readonly height: number;
  readonly category: Exclude<ResizerPresetCategory, "All">;
}

export const RESIZER_PRESET_CATEGORIES: readonly ResizerPresetCategory[] = [
  "All",
  "Social",
  "Web",
  "Video",
  "E-commerce",
] as const;

export const RESIZER_PRESETS: readonly ResizerPresetItem[] = [
  { id: "ig-square", label: "Instagram Square", width: 1080, height: 1080, category: "Social" },
  { id: "ig-portrait", label: "Instagram Portrait", width: 1080, height: 1350, category: "Social" },
  { id: "ig-story", label: "Story / Reels", width: 1080, height: 1920, category: "Social" },
  { id: "x-header", label: "X / Twitter Header", width: 1500, height: 500, category: "Social" },
  { id: "li-banner", label: "LinkedIn Banner", width: 1584, height: 396, category: "Social" },
  { id: "og-share", label: "Open Graph / Share", width: 1200, height: 630, category: "Web" },
  { id: "blog-hero", label: "Blog Hero", width: 1600, height: 900, category: "Web" },
  { id: "hd-720", label: "HD 720p", width: 1280, height: 720, category: "Video" },
  { id: "fhd-1080", label: "Full HD 1080p", width: 1920, height: 1080, category: "Video" },
  { id: "uhd-4k", label: "4K UHD", width: 3840, height: 2160, category: "Video" },
  { id: "thumb-400", label: "Product Thumb", width: 400, height: 400, category: "E-commerce" },
  { id: "app-icon", label: "App Icon", width: 512, height: 512, category: "E-commerce" },
] as const;

export const RESIZER_WORKFLOW_STEPS: readonly WorkflowStepItem[] = [
  {
    step: "01",
    title: "Drop single or batched images",
    description:
      "Add one photo or up to 1,500 PNG, JPEG, WebP, AVIF, SVG, GIF, or BMP files—content hashing skips duplicates automatically.",
  },
  {
    step: "02",
    title: "Choose pixels, presets, or % scale",
    description:
      "Enter exact pixel bounds, pick a social/web preset, or scale proportionally by percentage with live output dimension previews.",
  },
  {
    step: "03",
    title: "Tune fit, anchor & transparency",
    description:
      "Pick Contain, Cover with 9-point focal anchor, Studio Pad (transparent, white, black, or custom hex), or Stretch, plus WebAssembly output codecs.",
  },
  {
    step: "04",
    title: "Inspect before/after & export",
    description:
      "Compare original vs resized output side-by-side or with a split slider, then download individually or as a zero-overhead STORE ZIP.",
  },
] as const;

export const RESIZER_CAPABILITIES: readonly CapabilityCardItem[] = [
  {
    title: "Progressive 2× Step Scaling",
    badge: "Sharp downsamples",
    summary:
      "Avoids blurry single-pass shrinkage by stepping down in 2× passes directly from the source bitmap while skipping redundant full-size copies.",
  },
  {
    title: "Off-Main-Thread Worker Pool",
    badge: "OffscreenCanvas + WASM",
    summary:
      "Runs decoding, scaling, and MozJPEG/libwebp/OxiPNG/AVIF encoding across bounded parallel workers with heavy-file RAM throttling.",
  },
  {
    title: "Focal Crop & Studio Padding",
    badge: "9-point + Alpha safe",
    summary:
      "Anchor Cover crops to Top, Center, or corners so portraits stay framed, or Pad transparent cutouts onto clean transparent, studio, or custom backdrops.",
  },
  {
    title: "Before/After Inspector",
    badge: "Pixel-accurate preview",
    summary:
      "Inspect any resized file in Side-by-Side, Split Slider, or Output mode over light, dark, or checkerboard transparency backdrops.",
  },
  {
    title: "Crisp SVG Vector Scaling",
    badge: "Resolution independent",
    summary:
      "Re-targets SVG root dimensions with preserved viewBox geometry before rasterization so vector logos stay razor-sharp at 4K or thumbnail sizes.",
  },
  {
    title: "Flexible Single & Batch Export",
    badge: "Direct or STORE ZIP",
    summary:
      "Save single files directly, export small batches individually or zipped, and package large batches cleanly without re-deflating compressed pixels.",
  },
] as const;

export const RESIZER_FAQS: readonly ToolFaqItem[] = [
  {
    q: "Why does multi-step downscaling look sharper than standard browser resizing?",
    a: "Standard single-pass canvas drawImage drops pixel samples when shrinking large 4K photos down to thumbnails, causing aliasing shimmer and soft edges. Stepping down in 2× increments preserves crisp micro-contrast across typography, UI screenshots, and product textures.",
  },
  {
    q: "What is the difference between Contain, Cover crop, Pad studio, and Stretch?",
    a: "Contain fits each image inside your target W×H box while preserving its original aspect ratio. Cover crop fills the exact W×H frame and trims excess edges using your selected 9-point focal anchor. Pad studio keeps the whole image centered inside exact W×H margins with transparent, white, black, or custom color fill. Stretch forces exact W×H dimensions without keeping proportions.",
  },
  {
    q: "Can I pad product images to square dimensions while keeping transparency?",
    a: "Yes. Set Fit Mode to Pad studio, pick Transparent fill, and choose Auto (which selects PNG when alpha is present), PNG, WebP, or AVIF. If you export as JPEG, an explicit White or Black transparency matte prevents black halo artifacts.",
  },
  {
    q: "How does percentage scaling work in batch mode?",
    a: "Switching to Scale % resizes every queued image proportionally relative to its own natural width and height—for example, 50% halves every file's dimensions individually across mixed landscape and portrait batches.",
  },
  {
    q: "Do my images or resized batches get uploaded anywhere?",
    a: "No. Binary inspection, EXIF orientation correction, step scaling, WebAssembly encoding, before/after previews, and ZIP archiving all execute inside local browser memory with zero network transfers.",
  },
] as const;
