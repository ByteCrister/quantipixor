import type { Metadata } from "next";
import ImageResizerPage from "@/components/image/resizer/ImageResizerPage";
import {
  RESIZER_FAQS,
} from "@/components/image/resizer/resizerContent";
import { buildToolJsonLd } from "@/utils/image/shared/seoJsonLd";

export const metadata: Metadata = {
  title: "Batch Image Resizer",
  description:
    "Resize images in bulk by exact pixels, percentage scale, or presets directly in your browser. Features 2x step scaling, transparent pad studio fill, Web Worker parallelism, and ZIP download.",
  keywords: [
    "batch image resizer",
    "resize image online",
    "bulk photo resizer",
    "image scaler",
    "transparent pad resizer",
    "MozJPEG WebP resizer",
  ],
  alternates: { canonical: "/image/resizer" },
  openGraph: {
    url: "/image/resizer",
    title: "Batch Image Resizer | Quantipixor",
    description:
      "Bulk resize images in parallel Web Workers with progressive step scaling, percentage mode, transparent studio padding, and ZIP export.",
    images: [
      {
        url: "/og-images/og-resizer.png",
        width: 1200,
        height: 630,
        alt: "Quantipixor Batch Image Resizer",
      },
    ],
  },
};

const jsonLd = buildToolJsonLd({
  name: "Quantipixor Batch Image Resizer",
  path: "/image/resizer",
  description:
    "Resize single or batched images by exact pixel dimensions, social presets, or percentages in browser Web Workers with MozJPEG, OxiPNG, WebP, and AVIF output.",
  featureList: [
    "Bounded OffscreenCanvas Web Worker pool for responsive bulk resizing",
    "Exact pixel dimensions, percentage scaling, and social/web presets",
    "2x progressive step downscaling for crisp lines and logos",
    "Transparent, white, and black Pad studio backgrounds",
    "Smart Auto, PNG (OxiPNG), JPEG (MozJPEG), WebP, AVIF codecs and STORE ZIP download",
  ],
  faqs: RESIZER_FAQS,
});

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ImageResizerPage />
    </>
  );
}
