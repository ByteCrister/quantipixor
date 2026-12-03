import type { PaymentMethod, SetupIntent } from "@stripe/stripe-js";

export type StripeWorkflowMode = "payment_method" | "setup_intent";

export interface CustomerAddressInput {
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface MetadataEntry {
  id: string;
  key: string;
  value: string;
}

export interface CustomerFormInput {
  name: string;
  email: string;
  phone: string;
  address: CustomerAddressInput;
  /** Customer-level fields prepared for the developer's CLI/server `customers.create` call. */
  description: string;
  metadata: MetadataEntry[];
}

export interface CredentialValidationResult {
  valid: boolean;
  kind:
    | "publishable_test"
    | "publishable_live"
    | "secret"
    | "restricted"
    | "setup_intent_secret"
    | "empty"
    | "invalid";
  normalized: string;
  error: string | null;
}

export interface StripeCardSummary {
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
  funding: string;
  country: string | null;
  cvcCheck: string | null;
  postalCheck: string | null;
}

export interface StripeOperationResult {
  recordId: string;
  createdAtIso: string;
  mode: StripeWorkflowMode;
  primaryId: string;
  paymentMethodId: string | null;
  setupIntentId: string | null;
  status: string;
  livemode: boolean;
  customerProfile: {
    name: string;
    email: string;
    phone?: string;
    address?: Partial<CustomerAddressInput>;
    description?: string;
    metadata?: Record<string, string>;
  };
  card: StripeCardSummary | null;
  rawStripeResponse: PaymentMethod | SetupIntent;
}

export interface NormalizedStripeError {
  code: string;
  type:
    | "validation_error"
    | "authentication_error"
    | "permission_error"
    | "card_error"
    | "rate_limit_error"
    | "network_error"
    | "invalid_request_error"
    | "api_error"
    | "environment_error";
  userMessage: string;
  hint: string;
}
