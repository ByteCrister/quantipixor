import type {
  CapabilityCardItem,
  WorkflowStepItem,
} from "@/components/image/shared/ToolSeoSection";
import type { ToolFaqItem } from "@/utils/image/shared/seoJsonLd";

export const REMOVE_BG_WORKFLOW_STEPS: readonly WorkflowStepItem[] = [
  {
    step: "01",
    title: "Upload your product or portrait",
    description:
      "Select or drag any PNG, JPEG, WebP, or AVIF photo up to 12 MB locally (or 5 MB for Cloud HD).",
  },
  {
    step: "02",
    title: "Optional precision frame crop",
    description:
      "Tighten around the subject before inference so edges, hair strands, and fine details fill more of the segmentation grid.",
  },
  {
    step: "03",
    title: "Choose Local AI or Cloud HD",
    description:
      "Run briaai/RMBG-1.4 privately in your browser (WebGPU with WASM fallback) or use the optional BRIA 2.0 cloud engine.",
  },
  {
    step: "04",
    title: "Inspect transparency & export PNG",
    description:
      "Verify hair and edge alpha against checkerboard, dark, or bright swatches, then download your full-resolution transparent PNG.",
  },
] as const;

export const REMOVE_BG_CAPABILITIES: readonly CapabilityCardItem[] = [
  {
    title: "WebGPU + WASM Local AI",
    badge: "Zero server uploads",
    summary:
      "Runs quantized RMBG-1.4 segmentation inside a dedicated Web Worker with Cache API model storage for fast repeat runs.",
  },
  {
    title: "Full-Resolution Alpha Compositing",
    badge: "Bilinear + Edge Decontam",
    summary:
      "Upsamples soft segmentation masks onto your original pixel grid and reduces background color bleed along hair and furry borders.",
  },
  {
    title: "Before / After Alpha Inspector",
    badge: "Checkerboard · White · Black · Blue",
    summary:
      "Compare the cutout side-by-side against your original photo or test edge cleanliness over dark and brand backgrounds.",
  },
  {
    title: "Cloud BRIA 2.0 Fallback",
    badge: "Optional Cloud HD",
    summary:
      "When configured, optionally offload complex shots to the server-side BRIA RMBG 2.0 pipeline with instant local fallback if busy.",
  },
] as const;

export const REMOVE_BG_FAQS: readonly ToolFaqItem[] = [
  {
    q: "Is background removal private on Quantipixor?",
    a: "Yes. Local Browser AI (the default mode) downloads the open RMBG-1.4 ONNX weights once into your browser cache and segments the image entirely on your device without sending pixels to any server.",
  },
  {
    q: "Does the exported cutout lose my photo's original resolution?",
    a: "No. Even though segmentation runs at neural-network resolution (~1024 px), Quantipixor bilinearly upscales the soft alpha matte back onto your full-resolution image and runs halo edge decontamination before exporting the final PNG.",
  },
  {
    q: "What happens if my browser does not support WebGPU?",
    a: "The worker automatically falls back to WebAssembly (WASM) ONNX execution so it works reliably across desktop and mobile browsers without failing.",
  },
  {
    q: "Why crop the subject before removing the background?",
    a: "If a product or person occupies only a small portion of a wide frame, cropping tightly before segmentation dedicates the full 1024×1024 mask budget to fine edges, jewelry, glasses, and hair.",
  },
] as const;
