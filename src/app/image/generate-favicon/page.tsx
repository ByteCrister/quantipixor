import type { Metadata } from "next";
import FaviconGeneratorPage from "@/components/image/generate-favicon/FaviconGeneratorPage";
import { FAVICON_FAQS } from "@/components/image/generate-favicon/faviconContent";
import { buildToolJsonLd } from "@/utils/image/shared/seoJsonLd";

const PAGE_TITLE = "Favicon Generator";
const PAGE_DESCRIPTION =
  "Generate a complete favicon package locally in your browser — multi-resolution favicon.ico (16–256px), PNG sizes, Apple Touch Icon, Android Chrome icons, SVG, site.webmanifest, and HTML tags.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  keywords: [
    "favicon generator",
    "create favicon",
    "ico generator",
    "favicon from image",
    "apple touch icon generator",
    "free favicon maker",
  ],
  alternates: { canonical: "/image/generate-favicon" },
  openGraph: {
    type: "website",
    url: "/image/generate-favicon",
    siteName: "Quantipixor",
    title: `${PAGE_TITLE} | Quantipixor`,
    description: PAGE_DESCRIPTION,
    images: [
      {
        url: "/og-images/og-favicon-generator.png",
        width: 1200,
        height: 630,
        alt: "Quantipixor Favicon Generator — ICO, PNG, Apple Touch, and Web Manifest pack",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${PAGE_TITLE} | Quantipixor`,
    description: PAGE_DESCRIPTION,
    images: ["/og-images/og-favicon-generator.png"],
  },
};

export default function Page() {
  const jsonLd = buildToolJsonLd({
    name: "Quantipixor Favicon Generator",
    path: "/image/generate-favicon",
    description: PAGE_DESCRIPTION,
    featureList: [
      "100% browser-local favicon generation with zero uploads",
      "Multi-resolution favicon.ico (16, 32, 48, 64, 128, and 256 px)",
      "PNG icons (16–512 px), Apple Touch Icon (180x180), and Android Chrome PWA assets",
      "SVG passthrough, customized site.webmanifest, browserconfig.xml, and HTML head tags",
    ],
    faqs: FAVICON_FAQS,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <FaviconGeneratorPage />
    </>
  );
}