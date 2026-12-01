export interface ToolFaqItem {
  readonly q: string;
  readonly a: string;
}

export interface ToolJsonLdConfig {
  name: string;
  path: string;
  description: string;
  applicationCategory?: string;
  image?: string;
  parentBreadcrumb?: { name: string; path: string } | null;
  featureList: readonly string[];
  faqs: readonly ToolFaqItem[];
}

export function getSiteOrigin(): string {
  return (
    process.env.NEXT_PUBLIC_DOMAIN ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "https://quantipixor.vercel.app"
  ).replace(/\/$/, "");
}

/**
 * Builds valid Schema.org JSON-LD (`SoftwareApplication`, `BreadcrumbList`,
 * `FAQPage`) for tool routes.
 */
export function buildToolJsonLd(config: ToolJsonLdConfig) {
  const siteOrigin = getSiteOrigin();
  const pageUrl = `${siteOrigin}${config.path}`;
  const parent =
    config.parentBreadcrumb === undefined
      ? { name: "Image Tools", path: "/image" }
      : config.parentBreadcrumb;

  const breadcrumbItems = [
    {
      "@type": "ListItem",
      position: 1,
      name: "Home",
      item: siteOrigin,
    },
    ...(parent
      ? [
          {
            "@type": "ListItem",
            position: 2,
            name: parent.name,
            item: `${siteOrigin}${parent.path}`,
          },
        ]
      : []),
    {
      "@type": "ListItem",
      position: parent ? 3 : 2,
      name: config.name.replace(/^Quantipixor\s+/i, ""),
      item: pageUrl,
    },
  ];

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: config.name,
        url: pageUrl,
        applicationCategory:
          config.applicationCategory ?? "MultimediaApplication",
        operatingSystem: "Any (browser-based)",
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        description: config.description,
        ...(config.image ? { screenshot: `${siteOrigin}${config.image}` } : {}),
        featureList: [...config.featureList],
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: breadcrumbItems,
      },
      {
        "@type": "FAQPage",
        mainEntity: config.faqs.map((faq) => ({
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
}
