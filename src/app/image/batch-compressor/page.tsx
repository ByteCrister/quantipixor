import type { Metadata } from "next";
import BatchCompressorPage, {
  BATCH_COMPRESSOR_FAQS,
} from "@/components/image/batch-compressor/BatchCompressorPage";

const PAGE_TITLE = "Batch Image Compressor";
const PAGE_DESCRIPTION =
  "Compress hundreds of JPG, PNG, WebP, AVIF, and SVG images at once entirely in your browser using Web Workers and format-specific codecs. No uploads, 100% private, organized ZIP downloads.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  keywords: [
    "batch image compressor",
    "compress images online",
    "bulk image optimizer",
    "jpeg compressor",
    "mozjpeg online",
    "png optimizer",
    "oxipng browser",
    "webp compressor",
    "avif compressor",
    "client-side image compression",
    "private image compression",
    "compress images to zip",
  ],
  alternates: { canonical: "/image/batch-compressor" },
  openGraph: {
    type: "website",
    url: "/image/batch-compressor",
    siteName: "Quantipixor",
    title: `${PAGE_TITLE} | Quantipixor`,
    description: PAGE_DESCRIPTION,
    images: [
      {
        url: "/og-images/og-batch-compressor.png",
        width: 1200,
        height: 630,
        alt: "Quantipixor Batch Image Compressor — client-side JPG, PNG, WebP, and AVIF optimization",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${PAGE_TITLE} | Quantipixor`,
    description: PAGE_DESCRIPTION,
    images: ["/og-images/og-batch-compressor.png"],
  },
};

export default function Page() {
  const siteOrigin = (
    process.env.NEXT_PUBLIC_DOMAIN ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "https://quantipixor.vercel.app"
  ).replace(/\/$/, "");

  const pageUrl = `${siteOrigin}/image/batch-compressor`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: "Quantipixor Batch Image Compressor",
        url: pageUrl,
        applicationCategory: "MultimediaApplication",
        operatingSystem: "Any (browser-based)",
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        description: PAGE_DESCRIPTION,
        featureList: [
          "100% client-side Web Worker image compression with zero uploads",
          "Format-specific optimization for JPEG (MozJPEG), PNG (OxiPNG + palette), WebP (libwebp), AVIF, and SVG",
          "Preserves transparency, EXIF orientation, and animated GIF/APNG/WebP frames",
          "Organized batch-N ZIP archive and individual downloads",
          "Interactive crop and before-and-after comparison viewer",
        ],
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: siteOrigin,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Image Tools",
            item: `${siteOrigin}/image`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: "Batch Image Compressor",
            item: pageUrl,
          },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: BATCH_COMPRESSOR_FAQS.map((faq) => ({
          "@type": "Question",
          name: faq.q,
          acceptedAnswer: {
            "@type": "Answer",
            text: faq.a,
          },
        })),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <BatchCompressorPage />
    </>
  );
}
