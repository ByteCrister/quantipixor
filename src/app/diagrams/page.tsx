// app/diagrams/page.tsx
import type { Metadata } from "next";
import DiagramStudioPage from "@/components/diagrams/DiagramStudioPage";
import {
  DIAGRAM_FAQS,
  DIAGRAM_FEATURE_LIST,
} from "@/components/diagrams/diagramSeoContent";
import { buildToolJsonLd } from "@/utils/image/shared/seoJsonLd";

const PAGE_TITLE = "Diagram Studio — Free Architecture & Flowchart Editor";
const PAGE_DESCRIPTION =
  "Create software architecture diagrams, flowcharts, ERDs, and sequence diagrams online. Drag 61+ shapes & cloud symbols, connect objects, or edit Mermaid & PlantUML, then export to Vector PDF, SVG, PNG, JPG, WebP, and JSON.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  keywords: [
    "diagram editor",
    "online diagram studio",
    "software architecture diagram tool",
    "system design diagram maker",
    "cloud architecture diagram",
    "flowchart maker online",
    "kubernetes architecture diagram",
    "microservices diagram tool",
    "mermaid editor",
    "plantuml online editor",
    "ERD diagram tool",
    "sequence diagram editor",
    "export diagram to pdf svg png",
  ],
  alternates: { canonical: "/diagrams" },
  openGraph: {
    type: "website",
    url: "/diagrams",
    siteName: "Quantipixor",
    title: `${PAGE_TITLE} | Quantipixor`,
    description: PAGE_DESCRIPTION,
    images: [
      {
        url: "/og-images/og-diagram-studio.png",
        width: 1200,
        height: 630,
        alt: "Quantipixor Diagram Studio — Visual Architecture Canvas, Mermaid & PlantUML Editor",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${PAGE_TITLE} | Quantipixor`,
    description: PAGE_DESCRIPTION,
    images: ["/og-images/og-diagram-studio.png"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function Page() {
  const jsonLd = buildToolJsonLd({
    name: "Quantipixor Diagram Studio",
    path: "/diagrams",
    description: PAGE_DESCRIPTION,
    applicationCategory: "DesignApplication",
    image: "/og-images/og-diagram-studio.png",
    parentBreadcrumb: null,
    featureList: DIAGRAM_FEATURE_LIST,
    faqs: DIAGRAM_FAQS,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <DiagramStudioPage />
    </>
  );
}
