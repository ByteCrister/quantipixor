export interface ToolFaqItem {
  readonly q: string;
  readonly a: string;
}

export interface ToolJsonLdConfig {
  name: string;
  path: string;
  description: string;
  applicationCategory?: string;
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
 * `FAQPage`) for an image-processing tool route.
 */
export function buildToolJsonLd(config: ToolJsonLdConfig) {
  const siteOrigin = getSiteOrigin();
  const pageUrl = `${siteOrigin}${config.path}`;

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
        featureList: [...config.featureList],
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
            name: config.name.replace(/^Quantipixor\s+/i, ""),
            item: pageUrl,
          },
        ],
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
