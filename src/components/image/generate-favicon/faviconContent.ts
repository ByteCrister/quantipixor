import type { ToolFaqItem } from "@/utils/image/shared/seoJsonLd";

export const FAVICON_WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Upload your brand mark",
    description:
      "Drop a PNG, JPEG, WebP, SVG, or AVIF logo or artwork (up to 10 MB). Transparency and vector SVG edges are preserved.",
  },
  {
    step: "02",
    title: "Crop to a centered square",
    description:
      "Pinch or use Ctrl+wheel zoom and drag inside the interactive square crop frame so your icon fills the frame cleanly.",
  },
  {
    step: "03",
    title: "Customize manifest metadata",
    description:
      "Optionally set your app name and theme color for site.webmanifest and browserconfig.xml, then generate the pack locally.",
  },
  {
    step: "04",
    title: "Inspect & download ZIP",
    description:
      "Verify crispness across 16px, 32px, 48px, and 180px previews, download favicons.zip, and copy the HTML <link> tags.",
  },
] as const;

export const FAVICON_CAPABILITIES = [
  {
    title: "Multi-Resolution favicon.ico",
    badge: "16px – 256px",
    summary:
      "Packs 16×16, 32×32, 48×48, 64×64, 128×128 (32-bit BGRA DIB), and 256×256 frames into a single universal favicon.ico.",
  },
  {
    title: "Standard PNG Favicon Sizes",
    badge: "OxiPNG Lossless",
    summary:
      "Generates favicon-16x16.png, 32x32, 48x48, 64x64, and 128x128 with multi-step downscaling and subtle edge sharpening below 48px.",
  },
  {
    title: "Apple & Android App Icons",
    badge: "PWA Ready",
    summary:
      "Includes apple-touch-icon.png (180×180), android-chrome-192x192.png, android-chrome-512x512.png, and mstile-150x150.png.",
  },
  {
    title: "SVG Vector Passthrough",
    badge: "Scalable SVG",
    summary:
      "When you upload an SVG logo, Quantipixor automatically includes crisp favicon.svg alongside raster fallbacks in your ZIP package.",
  },
  {
    title: "Manifest & Windows Tile Config",
    badge: "JSON + XML",
    summary:
      "Generates a ready-to-deploy site.webmanifest and browserconfig.xml customized with your app name and brand theme color.",
  },
  {
    title: "Ready-to-Paste HTML Tags",
    badge: "Copyable Snippet",
    summary:
      "Outputs the exact <link> and <meta> tags for your <head> plus live browser-tab preview verification before deployment.",
  },
] as const;

export const FAVICON_FAQS: readonly ToolFaqItem[] = [
  {
    q: "Are my logos or artwork uploaded to a server to generate favicons?",
    a: "No. Cropping, multi-step downscaling, small-icon sharpening, multi-resolution .ico packing, manifest generation, and ZIP packaging all run locally in your browser.",
  },
  {
    q: "What files are included inside the downloaded favicons.zip package?",
    a: "The archive contains favicon.ico (16, 32, 48, 64, 128, and 256 px), favicon-16x16.png, favicon-32x32.png, favicon-48x48.png, favicon-64x64.png, favicon-128x128.png, apple-touch-icon.png (180×180), android-chrome-192x192.png, android-chrome-512x512.png, mstile-150x150.png, site.webmanifest, browserconfig.xml, favicon-html-snippet.html, and favicon.svg when an SVG source is uploaded.",
  },
  {
    q: "Does the favicon generator preserve transparent backgrounds?",
    a: "Yes. Both the interactive cropper and the icon encoder keep full 8-bit alpha transparency across PNG and ICO outputs.",
  },
  {
    q: "How does Quantipixor keep 16×16 and 32×32 favicons sharp?",
    a: "Instead of a single blurry canvas downscale from a large image, Quantipixor performs progressive 2× halving passes with high-quality resampling followed by gentle edge-preserving sharpening on icons 48px and smaller.",
  },
  {
    q: "What source resolution works best for favicons?",
    a: "A square SVG or a high-resolution PNG/WebP at least 512×512 pixels gives the cleanest results across both 16px browser tabs and 512px PWA splash icons.",
  },
] as const;
