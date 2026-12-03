import { KeyRound, Lock, ShieldCheck, Terminal } from "lucide-react";
import { ToolPageHeader } from "@/components/image/shared/ToolPageHeader";
import { ToolSeoSection } from "@/components/image/shared/ToolSeoSection";
import StripeWorkspace from "./StripeWorkspace";
import {
  STRIPE_TEST_CAPABILITIES,
  STRIPE_TEST_FAQS,
  STRIPE_TEST_WORKFLOW_STEPS,
} from "../../../data/stripe-seo-content";

const HEADER_BADGES = [
  { label: "Test Mode Only", variant: "success" as const, showCheckIcon: true },
  {
    label: "Direct Browser -> Stripe.js",
    variant: "outline" as const,
    mono: true,
  },
] as const;

const FORMAT_CHIPS = [
  "pk_test_ Publishable Key",
  "PaymentMethod (pm_...)",
  "SetupIntent (seti_...)",
  "Stripe Elements PCI Iframe",
  "3DS Test Cards",
  "Stripe CLI & Node.js Snippets",
  "In-Memory Only",
] as const;

const GUARANTEES = [
  {
    icon: Lock,
    title: "Zero secret keys in browser or server",
    description:
      "Quantipixor blocks sk_* and rk_* keys outright and maintains zero backend Stripe routes. Only publishable test keys (pk_test_...) and single-session SetupIntent client secrets are used directly in the browser.",
  },
  {
    icon: ShieldCheck,
    title: "Direct Stripe.js & PCI Elements isolation",
    description:
      "Test card details are collected inside Stripe's hosted Elements iframe and sent directly from your browser to Stripe (js.stripe.com / api.stripe.com) with livemode: false enforcement.",
  },
  {
    icon: KeyRound,
    title: "Strict in-memory stateless privacy",
    description:
      "Credentials, customer billing inputs, and temporary session history remain strictly in browser memory—never persisted to databases, cookies, localStorage, sessionStorage, or IndexedDB.",
  },
  {
    icon: Terminal,
    title: "Honest cus_... creation workflow",
    description:
      "Because Stripe forbids creating Customer objects (POST /v1/customers) from publishable keys alone, Quantipixor pairs real pm_... creation with shell-escaped Stripe CLI and Node.js snippets you run locally.",
  },
] as const;

/**
 * Server-rendered Stripe Test Customers tool page wrapping the interactive
 * browser-only Stripe.js workbench with crawlable headings, security model
 * guidance, workflow documentation, and FAQs.
 */
export default function StripeTestCustomerPage() {
  return (
    <main className="relative w-full overflow-x-clip">
      <div
        className="pointer-events-none absolute left-0 top-0 h-72 w-72 -translate-x-1/3 rounded-full bg-[#1856FF]/10 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute right-0 top-32 h-56 w-56 translate-x-1/4 rounded-full bg-[#3A344E]/15 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-5xl px-4 py-8 md:px-6 md:py-12">
        <ToolPageHeader
          categoryLabel="Developer & Mock Tools"
          titleLeading="Stripe Test"
          titleAccent="Customers"
          description="Create Stripe test PaymentMethods, confirm SetupIntents with 3DS test cards, and generate ready-to-run customer creation commands directly from your browser using your own pk_test_... key."
          badges={HEADER_BADGES}
          formatChips={FORMAT_CHIPS}
          className="mb-8"
        />

        <StripeWorkspace />

        <ToolSeoSection
          idPrefix="stripe-test-customers"
          workflowBadge="Stripe test workflow"
          workflowHeading="How browser-safe Stripe customer & card testing works"
          workflowDescription="Follow Stripe's official security separation between browser-safe publishable keys and private server-side credentials while creating real test objects in your sandbox."
          workflowSteps={STRIPE_TEST_WORKFLOW_STEPS}
          capabilitiesBadge="Browser architecture"
          capabilitiesHeading="Built around Stripe's real client-side security model"
          capabilitiesDescription="Every operation supported directly by Stripe.js runs straight from your browser to Stripe, while server-only Customer creation is bridged safely via local CLI and SDK snippets."
          capabilities={STRIPE_TEST_CAPABILITIES}
          capabilitiesActionLink={{
            label: "Need mock JSON payloads or profiles? Open JSON Viewer",
            href: "/mock/json-viewer",
          }}
          acceptedFormatsLabel="Supported credentials, Stripe browser endpoints & privacy scope"
          acceptedFormatsText="Accepted Credentials: pk_test_... (Publishable Test Key), seti_..._secret_... (SetupIntent Client Secret) · Rejected for Safety: sk_test_*, sk_live_*, rk_test_*, rk_live_*, pk_live_* · Direct Browser Operations: stripe.createPaymentMethod (pm_...), stripe.confirmCardSetup, stripe.retrieveSetupIntent · Storage: 0 bytes persisted (in-memory only)"
          guaranteesBadge="Security & privacy"
          guaranteesHeading="Transparent privacy without secret-key compromises"
          guarantees={GUARANTEES}
          calloutPrompt="Explore more Quantipixor developer utilities:"
          relatedLinks={[
            { label: "Mock Profile Generator", href: "/mock/profile" },
            { label: "JSON Viewer", href: "/mock/json-viewer" },
            { label: "Diagram Studio", href: "/diagrams" },
            { label: "Read Stripe Test Guide", href: "/help#stripe" },
          ]}
          faqs={STRIPE_TEST_FAQS}
        />
      </div>
    </main>
  );
}
