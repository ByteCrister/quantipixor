import type { Metadata } from "next";
import FaviconGeneratorPage from "@/components/image/generate-favicon/FaviconGeneratorPage";
import { FAVICON_FAQS } from "@/data/favicon-content";
import { buildToolJsonLd } from "@/utils/image/shared/seoJsonLd";

const PAGE_TITLE = "Favicon Generator — Free ICO, PNG & SVG Maker";
const PAGE_DESCRIPTION =
  "Create production-ready favicons locally in your browser: multi-resolution favicon.ico, PNG (16–1024px), SVG, Apple Touch Icon, PWA icons, site.webmanifest & HTML tags.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  keywords: [
    "favicon generator",
    "create favicon",
    "ico generator",
    "svg favicon generator",
    "apple touch icon generator",
    "pwa icon generator",
    "site webmanifest generator",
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
        alt: "Quantipixor Favicon Generator — ICO, PNG, SVG, Apple Touch, and Web Manifest pack",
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
    image: "/og-images/og-favicon-generator.png",
    description: PAGE_DESCRIPTION,
    featureList: [
      "100% browser-local favicon generation in a Web Worker with zero uploads",
      "Multi-resolution favicon.ico (16–256 px) with compliant 32-bit DIB + AND mask encoding",
      "OxiPNG-optimized standard & custom PNG sizes (8–1024 px), Apple Touch Icon (180x180), and Android PWA/maskable assets",
      "Interactive Contain/Cover framing, padding, corner shapes, iOS opaque backdrop, and light/dark tab previews",
      "Style-matched favicon.svg, customized site.webmanifest, browserconfig.xml, HTML tags, and Next.js Metadata snippets",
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
