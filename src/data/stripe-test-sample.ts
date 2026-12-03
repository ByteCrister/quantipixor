import type { CustomerFormInput, StripeOperationResult } from "../types/stripe-test-types";

export interface TestCardPreset {
  readonly label: string;
  readonly number: string;
  readonly numberCompact: string;
  readonly note: string;
  readonly tone: "success" | "warning" | "danger";
}

export const STRIPE_TEST_CARDS: readonly TestCardPreset[] = [
  {
    label: "Visa Success",
    number: "4242 4242 4242 4242",
    numberCompact: "4242424242424242",
    note: "Always succeeds · any future date & 3-digit CVC",
    tone: "success",
  },
  {
    label: "3DS Auth",
    number: "4000 0027 6000 3184",
    numberCompact: "4000002760003184",
    note: "Triggers 3D Secure modal in SetupIntent mode",
    tone: "warning",
  },
  {
    label: "Declined",
    number: "4000 0000 0000 0002",
    numberCompact: "4000000000000002",
    note: "Tests generic card_declined handling",
    tone: "danger",
  },
] as const;

export const COMMON_ISO_COUNTRIES: readonly { code: string; name: string }[] = [
  { code: "US", name: "United States (US)" },
  { code: "GB", name: "United Kingdom (GB)" },
  { code: "CA", name: "Canada (CA)" },
  { code: "DE", name: "Germany (DE)" },
  { code: "FR", name: "France (FR)" },
  { code: "AU", name: "Australia (AU)" },
  { code: "NL", name: "Netherlands (NL)" },
  { code: "SG", name: "Singapore (SG)" },
  { code: "JP", name: "Japan (JP)" },
  { code: "IN", name: "India (IN)" },
  { code: "BR", name: "Brazil (BR)" },
  { code: "BD", name: "Bangladesh (BD)" },
] as const;

const SAMPLE_PROFILES: readonly Omit<CustomerFormInput, "metadata">[] = [
  {
    name: "Aria Vance",
    email: "aria.vance@example.com",
    phone: "+1 415 555 0142",
    description: "SaaS Pro tier QA test customer",
    address: {
      line1: "354 Oyster Point Blvd",
      line2: "Suite 400",
      city: "South San Francisco",
      state: "CA",
      postalCode: "94080",
      country: "US",
    },
  },
  {
    name: "Liam Holloway",
    email: "liam.holloway@example.org",
    phone: "+44 20 7946 0192",
    description: "UK billing & VAT checkout fixture",
    address: {
      line1: "42 Bishopsgate",
      line2: "Floor 8",
      city: "London",
      state: "Greater London",
      postalCode: "EC2N 4AH",
      country: "GB",
    },
  },
  {
    name: "Clara Lindqvist",
    email: "clara.lindqvist@example.net",
    phone: "+49 30 5557 9210",
    description: "EU SCA / 3DS sandbox test buyer",
    address: {
      line1: "Torstrasse 112",
      line2: "",
      city: "Berlin",
      state: "BE",
      postalCode: "10119",
      country: "DE",
    },
  },
  {
    name: "Kenji Takahashi",
    email: "kenji.takahashi@example.com",
    phone: "+1 212 555 0188",
    description: "Subscription webhook test account",
    address: {
      line1: "85 Broad Street",
      line2: "Apt 12B",
      city: "New York",
      state: "NY",
      postalCode: "10004",
      country: "US",
    },
  },
];

let sampleCursor = 0;

export function createEmptyCustomerForm(): CustomerFormInput {
  return {
    name: "",
    email: "",
    phone: "",
    description: "",
    address: {
      line1: "",
      line2: "",
      city: "",
      state: "",
      postalCode: "",
      country: "",
    },
    metadata: [],
  };
}

export function generateSampleCustomerForm(): CustomerFormInput {
  const base = SAMPLE_PROFILES[sampleCursor % SAMPLE_PROFILES.length];
  sampleCursor += 1;
  const suffix = Math.floor(100 + Math.random() * 900);
  const [localPart, domain] = base.email.split("@");

  return {
    name: base.name,
    email: `${localPart}+${suffix}@${domain}`,
    phone: base.phone,
    description: base.description,
    address: { ...base.address },
    metadata: [
      { id: `meta_${Date.now()}_1`, key: "environment", value: "test" },
      { id: `meta_${Date.now()}_2`, key: "source", value: "quantipixor" },
    ],
  };
}

function shellEscape(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * Generates a ready-to-run Stripe CLI command that safely creates the Customer
 * object (`cus_...`) using the developer's local authenticated Stripe CLI session
 * and attaches the PaymentMethod (`pm_...`) already created in the browser.
 */
export function buildCustomerCliCommand(result: StripeOperationResult): string {
  const { customerProfile, paymentMethodId } = result;
  const args: string[] = [
    "stripe customers create",
    `  --name=${shellEscape(customerProfile.name)}`,
    `  --email=${shellEscape(customerProfile.email)}`,
  ];

  if (customerProfile.phone) {
    args.push(`  --phone=${shellEscape(customerProfile.phone)}`);
  }
  if (customerProfile.description) {
    args.push(`  --description=${shellEscape(customerProfile.description)}`);
  }

  const addr = customerProfile.address;
  if (addr?.line1) args.push(`  -d "address[line1]=${addr.line1.replace(/"/g, '\\"')}"`);
  if (addr?.line2) args.push(`  -d "address[line2]=${addr.line2.replace(/"/g, '\\"')}"`);
  if (addr?.city) args.push(`  -d "address[city]=${addr.city.replace(/"/g, '\\"')}"`);
  if (addr?.state) args.push(`  -d "address[state]=${addr.state.replace(/"/g, '\\"')}"`);
  if (addr?.postalCode) args.push(`  -d "address[postal_code]=${addr.postalCode.replace(/"/g, '\\"')}"`);
  if (addr?.country) args.push(`  -d "address[country]=${addr.country.replace(/"/g, '\\"')}"`);

  if (customerProfile.metadata) {
    for (const [k, v] of Object.entries(customerProfile.metadata)) {
      args.push(
        `  -d "metadata[${k.replace(/"/g, '\\"')}]"=${shellEscape(v)}`,
      );
    }
  }

  if (paymentMethodId) {
    args.push(`  --payment-method=${shellEscape(paymentMethodId)}`);
    args.push(
      `  -d "invoice_settings[default_payment_method]=${paymentMethodId}"`,
    );
  }

  return args.join(" \\\n");
}

/**
 * Generates a minimal Node.js Stripe SDK snippet for the developer's backend.
 */
export function buildCustomerNodeSnippet(result: StripeOperationResult): string {
  const { customerProfile, paymentMethodId } = result;
  const payload: Record<string, unknown> = {
    name: customerProfile.name,
    email: customerProfile.email,
    ...(customerProfile.phone ? { phone: customerProfile.phone } : {}),
    ...(customerProfile.description
      ? { description: customerProfile.description }
      : {}),
    ...(customerProfile.address &&
      Object.values(customerProfile.address).some(Boolean)
      ? {
        address: {
          ...(customerProfile.address.line1
            ? { line1: customerProfile.address.line1 }
            : {}),
          ...(customerProfile.address.line2
            ? { line2: customerProfile.address.line2 }
            : {}),
          ...(customerProfile.address.city
            ? { city: customerProfile.address.city }
            : {}),
          ...(customerProfile.address.state
            ? { state: customerProfile.address.state }
            : {}),
          ...(customerProfile.address.postalCode
            ? { postal_code: customerProfile.address.postalCode }
            : {}),
          ...(customerProfile.address.country
            ? { country: customerProfile.address.country }
            : {}),
        },
      }
      : {}),
    ...(customerProfile.metadata &&
      Object.keys(customerProfile.metadata).length > 0
      ? { metadata: customerProfile.metadata }
      : {}),
    ...(paymentMethodId
      ? {
        payment_method: paymentMethodId,
        invoice_settings: { default_payment_method: paymentMethodId },
      }
      : {}),
  };

  return `import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

const customer = await stripe.customers.create(${JSON.stringify(payload, null, 2)});`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  if (typeof document === "undefined") return false;
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
