import type { Metadata } from "next";
import OcrDocFormatterPage from "@/components/image/ocr-doc-formatter/OcrDocFormatterPage";
import {
  OCR_FAQS,
} from "@/components/image/ocr-doc-formatter/ocrContent";
import { buildToolJsonLd } from "@/utils/image/shared/seoJsonLd";

export const metadata: Metadata = {
  title: "OCR Document Formatter",
  description:
    "Extract and format text from scanned documents, screenshots, and multi-column images directly in your browser. Export clean DOCX, HTML, or plain text.",
  keywords: [
    "OCR online",
    "image to text",
    "image to docx",
    "extract text from image",
    "document formatter",
    "layout preserving OCR",
    "browser OCR",
  ],
  alternates: { canonical: "/image/ocr-doc-formatter" },
  openGraph: {
    url: "/image/ocr-doc-formatter",
    title: "OCR Document Formatter | Quantipixor",
    description:
      "Extract and reconstruct structured documents (headings, lists, tables, DOCX) from images using private local OCR or optional cloud engines.",
    images: [
      {
        url: "/og-images/og-ocr-formatter.png",
        width: 1200,
        height: 630,
        alt: "Quantipixor OCR Document Formatter",
      },
    ],
  },
};

const jsonLd = buildToolJsonLd({
  name: "Quantipixor OCR Document Formatter",
  path: "/image/ocr-doc-formatter",
  description:
    "Extract readable text and reconstruct multi-column paragraphs, lists, headings, and tables from images with DOCX, HTML, and plain text exports.",
  featureList: [
    "Private in-browser Tesseract v7 WASM OCR",
    "Adaptive contrast normalization and ±8° auto-deskew",
    "Multi-column, table, list, and heading layout reconstruction",
    "Formatted Microsoft Word (.docx), clean HTML, and TXT exports",
    "Multi-language recognition: English, Bengali, Arabic, Hindi, Spanish",
  ],
  faqs: OCR_FAQS,
});

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <OcrDocFormatterPage />
    </>
  );
}
