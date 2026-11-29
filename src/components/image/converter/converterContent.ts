import type { ToolFaqItem } from "@/utils/image/shared/seoJsonLd";

export const CONVERTER_WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Upload or drop image",
    description:
      "Select JPEG, PNG, WebP, GIF, BMP, AVIF, TIFF, ICO, or SVG files. Magic-byte inspection identifies the true source format automatically.",
  },
  {
    step: "02",
    title: "Optional crop & matte",
    description:
      "Trim the frame with touch or Ctrl+wheel zoom before converting, and pick a white or black matte background when exporting transparent art to JPEG or BMP.",
  },
  {
    step: "03",
    title: "Choose format & quality",
    description:
      "Convert to JPEG (MozJPEG), PNG (OxiPNG), WebP (libwebp), AVIF (universal WASM/native), or 24-bit BMP inside a background Web Worker.",
  },
  {
    step: "04",
    title: "Download or copy Base64",
    description:
      "Preview dimensions and output file size, save the converted image file locally, or copy raw or Data URI Base64 strings in one click.",
  },
] as const;

export const CONVERTER_CAPABILITIES = [
  {
    title: "JPEG (MozJPEG WASM)",
    badge: "Progressive + Trellis",
    summary:
      "Uses progressive Huffman coding and trellis quantization for sharper edges and smaller files than default canvas JPEG encoding, with clean matte compositing for transparent inputs.",
  },
  {
    title: "PNG (OxiPNG Lossless)",
    badge: "Alpha Preserved",
    summary:
      "Encodes lossless RGBA PNGs and applies structural zlib optimization so screenshots, logos, and transparent graphics remain pixel-accurate.",
  },
  {
    title: "WebP (libwebp Sharp YUV)",
    badge: "Lossy & Lossless",
    summary:
      "Encodes crisp WebP images with Sharp YUV subsampling and full alpha-channel compression; setting quality to 100% engages lossless WebP mode.",
  },
  {
    title: "AVIF (Universal Encoder)",
    badge: "Cross-Browser",
    summary:
      "Uses native hardware/browser AVIF encoding when available and automatically falls back to @jsquash/avif WebAssembly so AVIF conversion works in every modern browser.",
  },
  {
    title: "24-bit BMP",
    badge: "Uncompressed Bitmap",
    summary:
      "Generates specification-compliant uncompressed 24-bit Windows BMP files with 4-byte row alignment and solid matte compositing.",
  },
  {
    title: "Vector SVG & EXIF Safe",
    badge: "Orientation Aware",
    summary:
      "Rasterizes SVG graphics crisply with viewBox scaling and applies EXIF orientation tags automatically via createImageBitmap during decode.",
  },
] as const;

export const CONVERTER_FAQS: readonly ToolFaqItem[] = [
  {
    q: "Are images uploaded to a server during conversion?",
    a: "No. Decoding, cropping, WebAssembly encoding, and Base64 generation run 100% locally in your browser using Web Workers and OffscreenCanvas. No file bytes leave your device.",
  },
  {
    q: "Does the converter support AVIF on Safari and Firefox?",
    a: "Yes. When native browser canvas AVIF encoding is unavailable, Quantipixor dynamically loads the @jsquash/avif WebAssembly codec inside a Web Worker so AVIF export works across Chromium, Firefox, and Safari.",
  },
  {
    q: "What happens to transparent backgrounds when converting PNG or WebP to JPEG?",
    a: "Unlike raw canvas conversion that turns transparency black, Quantipixor lets you choose a white (default) or black matte background before encoding JPEG or 24-bit BMP.",
  },
  {
    q: "Does converting an image change its pixel dimensions or rotation?",
    a: "No. Original width and height are preserved unless you explicitly crop the image, and EXIF orientation metadata is applied automatically so rotated phone photos stay upright.",
  },
  {
    q: "Can I copy Base64 data URIs with or without the data:image prefix?",
    a: "Yes. Both the source file and converted output expose Base64 previews with a toggle to include or omit the data:image/...;base64, prefix.",
  },
] as const;
