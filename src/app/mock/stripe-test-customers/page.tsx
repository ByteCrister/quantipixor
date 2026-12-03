import type { Metadata } from "next";
import StripeTestCustomerPage from "@/components/mock/stripe-test-customers/StripeTestCustomerPage";
import {
  STRIPE_TEST_FAQS,
  STRIPE_TEST_FEATURE_LIST,
} from "@/data/stripe-seo-content";
import { buildToolJsonLd } from "@/utils/image/shared/seoJsonLd";

const PAGE_TITLE = "Stripe Test Customers & PaymentMethod Generator";
const PAGE_DESCRIPTION =
  "Create Stripe test PaymentMethods (pm_...), confirm SetupIntents with 3DS test cards, and generate Stripe CLI customer creation commands directly in your browser using your pk_test_... key — zero server storage.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: { canonical: "/mock/stripe-test-customers" },
  keywords: [
    "Stripe test customers",
    "Stripe test payment method generator",
    "Stripe SetupIntent tester",
    "Stripe pk_test_ workbench",
    "Stripe 4242 test card",
    "Stripe CLI customer create",
    "browser Stripe Elements tester",
    "Stripe sandbox testing tool",
  ],
  openGraph: {
    type: "website",
    url: "/mock/stripe-test-customers",
    siteName: "Quantipixor",
    title: `${PAGE_TITLE} | Quantipixor`,
    description: PAGE_DESCRIPTION,
    images: [
      {
        url: "/og-images/stripe-test-og.png",
        width: 1200,
        height: 630,
        alt: "Quantipixor Stripe Test Customers & PaymentMethod Workbench",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${PAGE_TITLE} | Quantipixor`,
    description: PAGE_DESCRIPTION,
    images: ["/og-images/stripe-test-og.png"],
  },
};

export default function Page() {
  const jsonLd = buildToolJsonLd({
    name: "Quantipixor Stripe Test Customers",
    path: "/mock/stripe-test-customers",
    description: PAGE_DESCRIPTION,
    applicationCategory: "DeveloperApplication",
    image: "/og-images/stripe-test-og.png",
    parentBreadcrumb: { name: "Mock & Dev Tools", path: "/#tools" },
    featureList: STRIPE_TEST_FEATURE_LIST,
    faqs: STRIPE_TEST_FAQS,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <StripeTestCustomerPage />
    </>
  );
}
