import type { Metadata } from "next";
import JsonViewerPage from "@/components/mock/json-viewer/JsonViewerPage";
import {
  JSON_VIEWER_FAQS,
  JSON_VIEWER_FEATURE_LIST,
} from "@/components/mock/json-viewer/jsonViewerSeoContent";
import { buildToolJsonLd } from "@/utils/image/shared/seoJsonLd";

const PAGE_TITLE = "JSON Viewer & Formatter — Free Online JSON Tree Explorer";
const PAGE_DESCRIPTION =
  "Inspect, validate, format, minify, search, diff, and convert JSON data in a fast browser-local workbench. View deeply nested trees, JSONPath queries, CSV/XML exports, and line-accurate syntax errors with zero uploads.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: { canonical: "/mock/json-viewer" },
  openGraph: {
    type: "website",
    url: "/mock/json-viewer",
    siteName: "Quantipixor",
    title: `${PAGE_TITLE} | Quantipixor`,
    description: PAGE_DESCRIPTION,
    images: [
      {
        url: "/og-images/og-mock-json-viewer.png",
        width: 1200,
        height: 630,
        alt: "Quantipixor JSON Viewer — Interactive Tree Explorer, Formatter, Diff & Converter",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${PAGE_TITLE} | Quantipixor`,
    description: PAGE_DESCRIPTION,
    images: ["/og-images/og-mock-json-viewer.png"],
  },
  keywords: [
    "JSON viewer",
    "JSON formatter",
    "JSON tree viewer",
    "JSON validator online",
    "JSON diff compare",
    "JSONPath evaluator",
    "JSON to CSV converter",
    "JSON to XML converter",
    "JSON schema validator",
  ],
};

export default function Page() {
  const jsonLd = buildToolJsonLd({
    name: "Quantipixor JSON Viewer & Formatter",
    path: "/mock/json-viewer",
    description: PAGE_DESCRIPTION,
    applicationCategory: "DeveloperApplication",
    image: "/og-images/og-mock-json-viewer.png",
    parentBreadcrumb: { name: "Mock & Dev Tools", path: "/#tools" },
    featureList: JSON_VIEWER_FEATURE_LIST,
    faqs: JSON_VIEWER_FAQS,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <JsonViewerPage />
    </>
  );
}
