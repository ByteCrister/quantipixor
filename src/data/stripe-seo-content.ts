import type {
  CapabilityCardItem,
  WorkflowStepItem,
} from "@/components/image/shared/ToolSeoSection";
import type { ToolFaqItem } from "@/utils/image/shared/seoJsonLd";

export const STRIPE_TEST_FEATURE_LIST = [
  "Direct browser-to-Stripe test PaymentMethod (pm_...) creation via official Stripe.js and Stripe Elements",
  "Browser-safe credential gating supporting test Publishable Keys (pk_test_...) and SetupIntent client secrets (seti_..._secret_...), while blocking live, secret (sk_*), and restricted (rk_*) keys",
  "Customer billing profile fields (name, email, phone, full address), payload preview, and one-click sample test customer generator",
  "SetupIntent confirmation (confirmCardSetup) with built-in 3D Secure test card simulation and live SetupIntent status retrieval",
  "Ready-to-run Stripe CLI and Node.js customers.create commands pre-populated with the returned pm_... ID, description, and metadata",
  "Strict zero-persistence architecture holding temporary test credentials and session results solely in browser memory",
] as const;

export const STRIPE_TEST_WORKFLOW_STEPS: readonly WorkflowStepItem[] = [
  {
    step: "01",
    title: "Enter your pk_test_ key",
    description:
      "Paste your Stripe test-mode publishable key (pk_test_...). Quantipixor blocks sk_*, rk_*, and pk_live_* keys so private credentials never enter the browser or touch our servers.",
  },
  {
    step: "02",
    title: "Fill or generate billing data",
    description:
      "Enter test customer name, email, phone, and billing address—or click Generate Sample—and optionally configure description and metadata for your customer creation command.",
  },
  {
    step: "03",
    title: "Create PaymentMethod or Setup",
    description:
      "Use Stripe Elements with test cards like 4242 4242 4242 4242 directly in the browser to mint a real test pm_... in Stripe, or confirm a SetupIntent client_secret attached to a customer.",
  },
  {
    step: "04",
    title: "Inspect JSON & attach Customer",
    description:
      "Copy the returned PaymentMethod or SetupIntent JSON, verify livemode is false, and run the generated Stripe CLI or Node.js command in your own trusted environment to create or bind cus_....",
  },
] as const;

export const STRIPE_TEST_CAPABILITIES: readonly CapabilityCardItem[] = [
  {
    title: "Browser-Safe Stripe.js Integration",
    badge: "pk_test_ Only",
    summary:
      "Loads official Stripe.js directly from js.stripe.com and executes PaymentMethod tokenization and SetupIntent confirmation straight from your browser to Stripe without routing credentials through Quantipixor.",
  },
  {
    title: "Secret & Restricted Key Protection",
    badge: "Security Guard",
    summary:
      "Per Stripe's security model, both secret keys (sk_*) and restricted keys (rk_*) are server-only credentials. Quantipixor actively blocks them client-side and maintains zero backend Stripe proxy routes.",
  },
  {
    title: "SetupIntent & 3DS Testing",
    badge: "confirmCardSetup",
    summary:
      "Paste a single-session SetupIntent client_secret (seti_..._secret_...) created by your backend or Stripe CLI to attach a test card to an existing Customer and test 3D Secure authentication modals.",
  },
  {
    title: "Customer Profile & Sample Generator",
    badge: "Billing Details",
    summary:
      "Capture structured billing_details (name, email, phone, street address, ISO country) or populate realistic RFC 2606 .example test profiles in one click, with pre-submission payload preview.",
  },
  {
    title: "Stripe CLI & SDK Customer Export",
    badge: "cus_... Bridge",
    summary:
      "Because Stripe forbids creating Customer objects (POST /v1/customers) with a publishable key alone, every created pm_... generates a shell-escaped Stripe CLI and Node.js snippet with description and metadata ready to run locally.",
  },
  {
    title: "Stateless In-Memory Session",
    badge: "Zero Storage",
    summary:
      "Credentials, billing inputs, and created session records live exclusively in React/Zustand memory—never written to localStorage, sessionStorage, cookies, IndexedDB, or Quantipixor databases.",
  },
] as const;

export const STRIPE_TEST_FAQS: readonly ToolFaqItem[] = [
  {
    q: "What are Stripe Test Customers and test PaymentMethods used for?",
    a: "Developers use Stripe test Customer records (cus_...) and PaymentMethods (pm_...) in Stripe Test Mode to test checkout flows, saved cards, subscriptions, webhooks, and 3D Secure authentication without processing real money or touching production accounts.",
  },
  {
    q: "Why does Quantipixor ask for a Publishable Key (pk_test_...) instead of a Secret Key (sk_test_...) or Restricted Key (rk_test_...)?",
    a: "In Stripe's security model, only Publishable Keys (pk_test_...) and single-session SetupIntent/PaymentIntent client secrets are safe for browser JavaScript. Both Secret Keys (sk_*) and Restricted Keys (rk_*) are private server credentials that must never be entered into third-party websites or exposed in client-side code.",
  },
  {
    q: "Can a browser create a Stripe Customer (cus_...) directly without a backend?",
    a: "No. Stripe restricts POST /v1/customers, GET /v1/customers, and POST /v1/setup_intents to server-side secret or restricted keys and rejects those calls with a secret_key_required error if attempted with a publishable key. Quantipixor executes every browser-supported Stripe step directly in your browser (creating real pm_... objects and confirming SetupIntents) and generates the exact Stripe CLI / Node.js command to create the cus_... record safely in your own terminal or backend.",
  },
  {
    q: "How does Quantipixor handle my credentials and test customer data?",
    a: "Quantipixor has no backend Stripe API routes and stores nothing in any database, cookie, localStorage, sessionStorage, or IndexedDB. When you submit the form, Stripe.js sends card and billing details directly from your browser to Stripe (js.stripe.com / api.stripe.com). Session history exists only in memory until you reset or close the tab.",
  },
  {
    q: "How can I attach a test card directly to an existing Stripe Customer from the browser?",
    a: "Create a Customer and SetupIntent using your own backend or the Stripe CLI (stripe setup_intents create --customer=cus_xxx --payment-method-types[]=card), switch Quantipixor to SetupIntent Mode, and paste the resulting seti_..._secret_... value along with your pk_test_... key. Stripe.js confirms the SetupIntent and attaches the card directly to that customer.",
  },
  {
    q: "What causes common errors like authentication_error, card_declined, or network failures?",
    a: "An authentication_error means your pk_test_... key is invalid or revoked. A card_declined error occurs when testing decline card numbers like 4000 0000 0000 0002. Network or Stripe.js load errors typically happen if a browser privacy extension or firewall blocks js.stripe.com or api.stripe.com, or if a SetupIntent client_secret belongs to a different Stripe account than your publishable key.",
  },
] as const;
