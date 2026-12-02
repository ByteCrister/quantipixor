import type { Metadata } from "next";
import DocumentCompressorPage from "@/components/compressions/DocumentCompressorPage";
import { DOCUMENT_COMPRESSOR_FAQS } from "@/components/compressions/documentCompressorContent";
import { buildToolJsonLd } from "@/utils/image/shared/seoJsonLd";

const PAGE_TITLE = "Document Compressor — Compress PDF, DOCX, PPTX & XLSX Online";
const PAGE_DESCRIPTION =
  "Compress PDF, DOCX, PPTX, XLSX, ODT, ODS, and ODP documents directly in your browser with Lossless, Balanced, or Maximum modes. Zero uploads, preserves text and formulas.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  keywords: [
    "document compressor",
    "compress pdf online",
    "compress docx online",
    "compress pptx browser",
    "compress xlsx free",
    "compress odt ods odp",
    "lossless pdf optimizer",
    "private pdf compressor",
    "client-side document compression",
    "Quantipixor",
  ],
  alternates: { canonical: "/document-compressor" },
  openGraph: {
    type: "website",
    url: "/document-compressor",
    siteName: "Quantipixor",
    title: `${PAGE_TITLE} | Quantipixor`,
    description: PAGE_DESCRIPTION,
    images: [
      {
        url: "/og-images/og-landing-page.png",
        width: 1200,
        height: 630,
        alt: "Quantipixor Document Compressor — private in-browser PDF, DOCX, PPTX, and XLSX optimization",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${PAGE_TITLE} | Quantipixor`,
    description: PAGE_DESCRIPTION,
    images: ["/og-images/og-landing-page.png"],
  },
};

const jsonLd = buildToolJsonLd({
  name: "Quantipixor Document Compressor",
  path: "/document-compressor",
  applicationCategory: "UtilitiesApplication",
  parentBreadcrumb: null,
  image: "/og-images/og-landing-page.png",
  description: PAGE_DESCRIPTION,
  featureList: [
    "100% client-side Web Worker processing with zero server uploads",
    "Lossless PDF Object Streams, level-9 Flate recompression, and embedded image optimization without flattening text",
    "OOXML (DOCX, PPTX, XLSX) and OpenDocument (ODT, ODS, ODP) media and DEFLATE-9 package optimization",
    "Digital signature detection, password-protected PDF unlocking, and strict non-inflation check",
    "Batch queue with individual and ZIP downloads",
  ],
  faqs: DOCUMENT_COMPRESSOR_FAQS,
});

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <DocumentCompressorPage />
    </>
  );
}
