import type { Metadata } from "next";
import RemoveBgPage from "@/components/image/remove-bg/RemoveBgPage";
import {
  REMOVE_BG_FAQS,
} from "@/components/image/remove-bg/removeBgContent";
import { buildToolJsonLd } from "@/utils/image/shared/seoJsonLd";

export const metadata: Metadata = {
  title: "AI Background Remover",
  description:
    "Remove image backgrounds cleanly at full resolution with private in-browser AI (WebGPU / WASM) or optional BRIA RMBG Cloud HD. Export crisp transparent PNGs.",
  keywords: [
    "background remover",
    "remove bg free",
    "transparent png maker",
    "BRIA RMBG",
    "local AI background removal",
    "cutout tool",
  ],
  alternates: { canonical: "/image/remove-bg" },
  openGraph: {
    url: "/image/remove-bg",
    title: "AI Background Remover | Quantipixor",
    description:
      "Instantly remove backgrounds from portraits and product photos in your browser using RMBG-1.4 WebGPU/WASM AI.",
    images: [
      {
        url: "/og-images/og-bg-remover.png",
        width: 1200,
        height: 630,
        alt: "Quantipixor AI Background Remover",
      },
    ],
  },
};

const jsonLd = buildToolJsonLd({
  name: "Quantipixor AI Background Remover",
  path: "/image/remove-bg",
  description:
    "Remove photo backgrounds privately in your browser at full original resolution using WebGPU/WASM AI segmentation and edge decontamination.",
  featureList: [
    "Private local briaai/RMBG-1.4 inference in a Web Worker (WebGPU + WASM fallback)",
    "Optional Cloud BRIA RMBG 2.0 endpoint",
    "Full-resolution bilinear alpha compositing and halo edge decontamination",
    "Pre-inference subject cropping preserving existing PNG transparency",
    "Interactive checkerboard, solid backdrop, and split comparison viewer",
  ],
  faqs: REMOVE_BG_FAQS,
});

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <RemoveBgPage />
    </>
  );
}
