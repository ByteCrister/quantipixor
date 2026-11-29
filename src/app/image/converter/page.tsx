import type { Metadata } from "next";
import ImageConverterPage from "@/components/image/converter/ImageConverterPage";
import { CONVERTER_FAQS } from "@/components/image/converter/converterContent";
import { buildToolJsonLd } from "@/utils/image/shared/seoJsonLd";

const PAGE_TITLE = "Image Converter";
const PAGE_DESCRIPTION =
  "Convert images between JPG (MozJPEG), PNG (OxiPNG), WebP, AVIF, and 24-bit BMP or extract Base64 strings — free, fast, and 100% browser-local with zero uploads.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  keywords: [
    "image converter",
    "convert jpg to webp",
    "convert png to avif",
    "image to base64 converter",
    "online image format converter",
    "free private image converter",
  ],
  alternates: { canonical: "/image/converter" },
  openGraph: {
    type: "website",
    url: "/image/converter",
    siteName: "Quantipixor",
    title: `${PAGE_TITLE} | Quantipixor`,
    description: PAGE_DESCRIPTION,
    images: [
      {
        url: "/og-images/og-image-converter.png",
        width: 1200,
        height: 630,
        alt: "Quantipixor Image Converter — JPEG, PNG, WebP, AVIF, BMP and Base64",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${PAGE_TITLE} | Quantipixor`,
    description: PAGE_DESCRIPTION,
    images: ["/og-images/og-image-converter.png"],
  },
};

export default function Page() {
  const jsonLd = buildToolJsonLd({
    name: "Quantipixor Image Converter",
    path: "/image/converter",
    description: PAGE_DESCRIPTION,
    featureList: [
      "100% browser-local image conversion in a Web Worker with zero uploads",
      "MozJPEG, OxiPNG, libwebp Sharp YUV, universal AVIF, and 24-bit BMP encoders",
      "Transparent alpha preservation and white/black matte compositing for JPEG/BMP",
      "Interactive crop before conversion and copyable Source/Output Base64 data URIs",
    ],
    faqs: CONVERTER_FAQS,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ImageConverterPage />
    </>
  );
}