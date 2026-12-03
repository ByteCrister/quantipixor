import { loadStripe, type PaymentMethod, type SetupIntent, type Stripe, type StripeCardElement, type StripeError } from "@stripe/stripe-js";
import {
  buildBillingDetailsParam,
  buildCleanMetadataMap,
  sanitizeStripeText,
  validatePublishableTestKey,
  validateSetupIntentClientSecret,
} from "@/utils/stripe/stripeValidation";
import type {
  CustomerFormInput,
  NormalizedStripeError,
  StripeCardSummary,
  StripeOperationResult,
} from "../../../types/stripe-test-types";

function isStripeErrorLike(err: unknown): err is StripeError {
  return (
    typeof err === "object" &&
    err !== null &&
    "type" in err &&
    typeof (err as { type?: unknown }).type === "string"
  );
}

export function normalizeStripeError(
  err: unknown,
  sensitiveValues: readonly (string | null | undefined)[] = [],
): NormalizedStripeError {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return {
      code: "offline",
      type: "network_error",
      userMessage: "Your browser appears to be offline.",
      hint: "Reconnect to the internet so Stripe.js can reach api.stripe.com directly.",
    };
  }

  if (isStripeErrorLike(err)) {
    const rawMsg = sanitizeStripeText(
      err.message ?? "Stripe returned an error.",
      sensitiveValues,
    );
    const code = err.code ?? err.type;

    switch (err.type) {
      case "authentication_error":
        return {
          code,
          type: "authentication_error",
          userMessage: "Stripe rejected the publishable key.",
          hint: "Verify your pk_test_... key in Stripe Dashboard → Developers → API keys (Test mode).",
        };
      case "card_error":
        return {
          code: err.decline_code ?? code,
          type: "card_error",
          userMessage: rawMsg,
          hint: "Check the card number, future expiration date, CVC, or postal code — or try Stripe's 4242 test card.",
        };
      case "rate_limit_error":
        return {
          code,
          type: "rate_limit_error",
          userMessage: "Stripe rate limit reached. Please wait a moment and retry.",
          hint: "Avoid rapid repeated submissions against the same test key.",
        };
      case "api_connection_error":
        return {
          code,
          type: "network_error",
          userMessage:
            "Unable to reach Stripe from your browser (network interruption or blocked request).",
          hint: "Check whether an ad blocker, privacy extension, firewall, or CORS/CSP restriction is blocking js.stripe.com or api.stripe.com.",
        };
      case "validation_error":
        return {
          code,
          type: "validation_error",
          userMessage: rawMsg,
          hint: "Complete all required card fields in the Stripe Card element.",
        };
      case "invalid_request_error": {
        const lower = rawMsg.toLowerCase();
        if (lower.includes("permission") || lower.includes("not allowed") || lower.includes("unauthorized")) {
          return {
            code,
            type: "permission_error",
            userMessage: rawMsg,
            hint: "Ensure the SetupIntent client_secret belongs to the same Stripe test account as your pk_test_... key.",
          };
        }
        if (lower.includes("api key") || lower.includes("publishable")) {
          return {
            code,
            type: "authentication_error",
            userMessage: rawMsg,
            hint: "Double-check your pk_test_... key and make sure it has not been rolled or revoked.",
          };
        }
        return {
          code,
          type: "invalid_request_error",
          userMessage: rawMsg,
          hint: "Verify your form inputs and confirm the SetupIntent secret (if used) has not already succeeded or been canceled.",
        };
      }
      default:
        return {
          code,
          type: "api_error",
          userMessage: rawMsg,
          hint: "Retry the request or inspect Stripe's response status.",
        };
    }
  }

  if (err instanceof Error) {
    const msg = sanitizeStripeText(err.message, sensitiveValues);
    if (msg.toLowerCase().includes("failed to load stripe.js") || msg.toLowerCase().includes("network")) {
      return {
        code: "stripe_js_load_failed",
        type: "environment_error",
        userMessage: "Could not load Stripe.js from js.stripe.com.",
        hint: "Disable browser extensions blocking js.stripe.com or verify network connectivity.",
      };
    }
    return {
      code: "unexpected_error",
      type: "api_error",
      userMessage: msg,
      hint: "Review your inputs and try again.",
    };
  }

  return {
    code: "unknown_error",
    type: "api_error",
    userMessage: "An unexpected error occurred while communicating with Stripe.",
    hint: "Try again or reset the session.",
  };
}

/**
 * Loads Stripe.js safely in the browser using only a validated `pk_test_...` key.
 */
export async function initStripeBrowserClient(
  publishableKey: string,
): Promise<Stripe> {
  const check = validatePublishableTestKey(publishableKey);
  if (!check.valid) {
    throw new Error(check.error ?? "Invalid Stripe test publishable key.");
  }

  let stripe: Stripe | null = null;
  try {
    stripe = await loadStripe(check.normalized);
  } catch (err) {
    const normalized = normalizeStripeError(err, [publishableKey]);
    throw new Error(`${normalized.userMessage} ${normalized.hint}`);
  }

  if (!stripe) {
    throw new Error(
      "Stripe.js returned null — js.stripe.com may be blocked by a browser extension or offline connection.",
    );
  }

  return stripe;
}

function extractCardSummary(pm: PaymentMethod | null): StripeCardSummary | null {
  if (!pm?.card) return null;
  return {
    brand: pm.card.display_brand ?? pm.card.brand,
    last4: pm.card.last4,
    expMonth: pm.card.exp_month,
    expYear: pm.card.exp_year,
    funding: pm.card.funding,
    country: pm.card.country,
    cvcCheck: pm.card.checks?.cvc_check ?? null,
    postalCheck: pm.card.checks?.address_postal_code_check ?? null,
  };
}

function buildRecordCustomerProfile(input: CustomerFormInput): StripeOperationResult["customerProfile"] {
  const metadata = buildCleanMetadataMap(input.metadata);
  const phone = input.phone.trim();
  const description = input.description.trim();
  const billing = buildBillingDetailsParam(input);

  return {
    name: input.name.trim(),
    email: input.email.trim(),
    ...(phone ? { phone } : {}),
    ...(billing.address
      ? {
        address: {
          line1: billing.address.line1 ?? "",
          line2: billing.address.line2 ?? "",
          city: billing.address.city ?? "",
          state: billing.address.state ?? "",
          postalCode: billing.address.postal_code ?? "",
          country: billing.address.country ?? "",
        },
      }
      : {}),
    ...(description ? { description } : {}),
    ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
  };
}

function createRecordId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Creates a real test-mode PaymentMethod (`pm_...`) directly from the browser
 * via Stripe.js using the user's `pk_test_...` publishable key.
 */
export async function createBrowserTestPaymentMethod(params: {
  stripe: Stripe;
  cardElement: StripeCardElement;
  input: CustomerFormInput;
}): Promise<StripeOperationResult> {
  const { stripe, cardElement, input } = params;
  const billing_details = buildBillingDetailsParam(input);

  const response = await stripe.createPaymentMethod({
    type: "card",
    card: cardElement,
    billing_details,
  });

  if (response.error) {
    throw response.error;
  }

  const pm = response.paymentMethod;
  if (!pm?.id) {
    throw new Error("Stripe did not return a PaymentMethod ID.");
  }

  if (pm.livemode) {
    throw new Error(
      "Safety guard triggered: Stripe returned a livemode response. Switch immediately to test-mode credentials.",
    );
  }

  return {
    recordId: createRecordId(),
    createdAtIso: new Date().toISOString(),
    mode: "payment_method",
    primaryId: pm.id,
    paymentMethodId: pm.id,
    setupIntentId: null,
    status: "created",
    livemode: pm.livemode,
    customerProfile: buildRecordCustomerProfile(input),
    card: extractCardSummary(pm),
    rawStripeResponse: pm,
  };
}

/**
 * Confirms a user-provided test-mode SetupIntent (`seti_..._secret_...`)
 * directly from the browser via Stripe.js (`confirmCardSetup`).
 */
export async function confirmBrowserTestSetupIntent(params: {
  stripe: Stripe;
  cardElement: StripeCardElement;
  clientSecret: string;
  input: CustomerFormInput;
}): Promise<StripeOperationResult> {
  const { stripe, cardElement, clientSecret, input } = params;
  const secretCheck = validateSetupIntentClientSecret(clientSecret);
  if (!secretCheck.valid) {
    throw new Error(secretCheck.error ?? "Invalid SetupIntent client secret.");
  }

  const billing_details = buildBillingDetailsParam(input);

  const response = await stripe.confirmCardSetup(secretCheck.normalized, {
    payment_method: {
      card: cardElement,
      billing_details,
    },
  });

  if (response.error) {
    throw response.error;
  }

  const setupIntent = response.setupIntent;
  if (!setupIntent?.id) {
    throw new Error("Stripe did not return a SetupIntent response.");
  }

  if (setupIntent.livemode) {
    throw new Error(
      "Safety guard triggered: Stripe returned a livemode SetupIntent. Only test-mode SetupIntents are permitted.",
    );
  }

  const expandedPm =
    typeof setupIntent.payment_method === "object" && setupIntent.payment_method !== null
      ? setupIntent.payment_method
      : null;

  const paymentMethodId =
    typeof setupIntent.payment_method === "string"
      ? setupIntent.payment_method
      : expandedPm?.id ?? null;

  const sanitizedSetupIntent: SetupIntent = {
    ...setupIntent,
    client_secret: setupIntent.client_secret ? "[REDACTED_IN_OUTPUT]" : null,
  };

  return {
    recordId: createRecordId(),
    createdAtIso: new Date().toISOString(),
    mode: "setup_intent",
    primaryId: setupIntent.id,
    paymentMethodId,
    setupIntentId: setupIntent.id,
    status: setupIntent.status,
    livemode: setupIntent.livemode,
    customerProfile: buildRecordCustomerProfile(input),
    card: extractCardSummary(expandedPm),
    rawStripeResponse: sanitizedSetupIntent,
  };
}

/**
 * Retrieves the current live status of a SetupIntent directly from Stripe
 * using its client secret and the active publishable key.
 */
export async function retrieveBrowserSetupIntentStatus(
  stripe: Stripe,
  clientSecret: string,
): Promise<SetupIntent> {
  const secretCheck = validateSetupIntentClientSecret(clientSecret);
  if (!secretCheck.valid) {
    throw new Error(secretCheck.error ?? "Invalid SetupIntent client secret.");
  }

  const response = await stripe.retrieveSetupIntent(secretCheck.normalized);
  if (response.error) {
    throw response.error;
  }

  if (!response.setupIntent) {
    throw new Error("Stripe did not return SetupIntent details.");
  }

  if (response.setupIntent.livemode) {
    throw new Error("Live-mode SetupIntents are not permitted in this test tool.");
  }

  return {
    ...response.setupIntent,
    client_secret: response.setupIntent.client_secret ? "[REDACTED_IN_OUTPUT]" : null,
  };
}
