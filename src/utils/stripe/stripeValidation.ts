import type { PaymentMethodCreateParams } from "@stripe/stripe-js";
import type {
  CredentialValidationResult,
  CustomerFormInput,
  MetadataEntry,
} from "@/types/stripe-test-types";

const PK_TEST_REGEX = /^pk_test_[A-Za-z0-9]{16,}$/;
const PK_LIVE_REGEX = /^pk_live_[A-Za-z0-9]{16,}$/;
const SECRET_KEY_PREFIX_REGEX = /^(sk|rk)_(test|live)_/;
const SETUP_INTENT_SECRET_REGEX = /^seti_[A-Za-z0-9]+_secret_[A-Za-z0-9]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^[+\d\s().-]{4,32}$/;
const ISO_COUNTRY_REGEX = /^[A-Za-z]{2}$/;

/**
 * Validates a user-provided Stripe publishable key for browser-only use.
 * Explicitly rejects secret keys (`sk_*`), restricted keys (`rk_*`), and
 * live publishable keys (`pk_live_*`) to match Stripe's client security model.
 */
export function validatePublishableTestKey(
  raw: string,
): CredentialValidationResult {
  const normalized = raw.trim();
  if (!normalized) {
    return {
      valid: false,
      kind: "empty",
      normalized,
      error: "Enter your Stripe test publishable key (pk_test_...).",
    };
  }

  if (normalized.startsWith("sk_")) {
    return {
      valid: false,
      kind: "secret",
      normalized,
      error:
        "Secret keys (sk_*) must never be entered into browser JavaScript or sent to third-party servers. Enter a test publishable key (pk_test_...) instead.",
    };
  }

  if (normalized.startsWith("rk_") || SECRET_KEY_PREFIX_REGEX.test(normalized)) {
    return {
      valid: false,
      kind: "restricted",
      normalized,
      error:
        "Restricted keys (rk_*) are private server-side credentials under Stripe's security model and must never be used in browser code. Use a test publishable key (pk_test_...).",
    };
  }

  if (normalized.startsWith("pk_live_") || PK_LIVE_REGEX.test(normalized)) {
    return {
      valid: false,
      kind: "publishable_live",
      normalized,
      error:
        "Live publishable keys (pk_live_...) are blocked here for safety. Switch to a test-mode key starting with pk_test_.",
    };
  }

  if (!PK_TEST_REGEX.test(normalized)) {
    return {
      valid: false,
      kind: "invalid",
      normalized,
      error:
        "Invalid publishable key format. Expected a Stripe test key starting with pk_test_ followed by alphanumeric characters (no spaces).",
    };
  }

  return {
    valid: true,
    kind: "publishable_test",
    normalized,
    error: null,
  };
}

/**
 * Validates a single-session Stripe SetupIntent client secret (`seti_..._secret_...`).
 */
export function validateSetupIntentClientSecret(
  raw: string,
): CredentialValidationResult {
  const normalized = raw.trim();
  if (!normalized) {
    return {
      valid: false,
      kind: "empty",
      normalized,
      error:
        "Enter a SetupIntent client_secret (seti_..._secret_...) created in your Stripe test account.",
    };
  }

  if (normalized.startsWith("sk_") || normalized.startsWith("rk_")) {
    return {
      valid: false,
      kind: normalized.startsWith("sk_") ? "secret" : "restricted",
      normalized,
      error:
        "Do not paste a secret or restricted API key here. Only a SetupIntent client_secret (seti_..._secret_...) is safe for browser confirmation.",
    };
  }

  if (normalized.startsWith("pk_")) {
    return {
      valid: false,
      kind: "invalid",
      normalized,
      error:
        "This looks like a publishable key (pk_*), not a SetupIntent client_secret (seti_..._secret_...).",
    };
  }

  if (normalized.startsWith("pi_")) {
    return {
      valid: false,
      kind: "invalid",
      normalized,
      error:
        "This looks like a PaymentIntent client_secret (pi_...). This tool uses SetupIntent secrets (seti_..._secret_...) for saving test payment methods.",
    };
  }

  if (!SETUP_INTENT_SECRET_REGEX.test(normalized)) {
    return {
      valid: false,
      kind: "invalid",
      normalized,
      error:
        "Invalid SetupIntent client_secret format. Expected seti_<id>_secret_<token>.",
    };
  }

  return {
    valid: true,
    kind: "setup_intent_secret",
    normalized,
    error: null,
  };
}

/**
 * Masks credentials for UI display (`pk_test_•••••4f9a`), avoiding full exposure.
 */
export function maskCredential(
  value: string,
  prefixLength = 10,
  suffixLength = 4,
): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.length <= prefixLength + suffixLength + 2) {
    return `${trimmed.slice(0, 4)}••••`;
  }
  return `${trimmed.slice(0, prefixLength)}•••••${trimmed.slice(-suffixLength)}`;
}

/**
 * Redacts Stripe keys or client secrets from error strings before displaying or logging.
 */
export function sanitizeStripeText(
  text: string,
  extraSecrets: readonly (string | null | undefined)[] = [],
): string {
  let sanitized = text
    .replace(/\b(pk|sk|rk)_(test|live)_[A-Za-z0-9]+\b/g, "[REDACTED_STRIPE_KEY]")
    .replace(/\b(seti|pi)_[A-Za-z0-9]+_secret_[A-Za-z0-9]+\b/g, "[REDACTED_CLIENT_SECRET]");

  for (const secret of extraSecrets) {
    const trimmed = secret?.trim();
    if (trimmed && trimmed.length >= 8) {
      sanitized = sanitized.split(trimmed).join("[REDACTED]");
    }
  }

  return sanitized;
}

export function validateCustomerForm(
  input: CustomerFormInput,
): Record<string, string> {
  const errors: Record<string, string> = {};

  const name = input.name.trim();
  const email = input.email.trim();
  const phone = input.phone.trim();
  const description = input.description.trim();
  const country = input.address.country.trim();

  if (!name) {
    errors.name = "Customer name is required.";
  } else if (name.length > 256) {
    errors.name = "Name must be 256 characters or fewer.";
  }

  if (!email) {
    errors.email = "Email address is required.";
  } else if (email.length > 512 || !EMAIL_REGEX.test(email)) {
    errors.email = "Enter a valid email address (for example, alex@example.com).";
  }

  if (phone && !PHONE_REGEX.test(phone)) {
    errors.phone =
      "Phone number should be 4–32 characters using digits, spaces, +, -, or parentheses.";
  }

  if (country && !ISO_COUNTRY_REGEX.test(country)) {
    errors.country =
      "Use a 2-letter ISO 3166-1 alpha-2 country code (for example, US, GB, DE).";
  }

  if (description.length > 350) {
    errors.description = "Description must be 350 characters or fewer.";
  }

  const seenKeys = new Set<string>();
  const nonEmptyEntries = input.metadata.filter(
    (entry) => entry.key.trim() !== "" || entry.value.trim() !== "",
  );

  if (nonEmptyEntries.length > 50) {
    errors.metadata = "Stripe supports up to 50 metadata key-value pairs.";
  } else {
    for (const entry of nonEmptyEntries) {
      const k = entry.key.trim();
      const v = entry.value.trim();
      if (!k) {
        errors.metadata = "Every metadata row with a value must have a non-empty key.";
        break;
      }
      if (k.length > 40) {
        errors.metadata = `Metadata key "${k.slice(0, 20)}…" exceeds Stripe's 40-character limit.`;
        break;
      }
      if (v.length > 500) {
        errors.metadata = `Metadata value for "${k}" exceeds Stripe's 500-character limit.`;
        break;
      }
      if (seenKeys.has(k)) {
        errors.metadata = `Duplicate metadata key "${k}". Keys must be unique.`;
        break;
      }
      seenKeys.add(k);
    }
  }

  return errors;
}

export function buildCleanMetadataMap(
  entries: readonly MetadataEntry[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const entry of entries) {
    const key = entry.key.trim();
    const value = entry.value.trim();
    if (key) {
      result[key] = value;
    }
  }
  return result;
}

export function buildBillingDetailsParam(
  input: CustomerFormInput,
): PaymentMethodCreateParams.BillingDetails {
  const line1 = input.address.line1.trim();
  const line2 = input.address.line2.trim();
  const city = input.address.city.trim();
  const state = input.address.state.trim();
  const postalCode = input.address.postalCode.trim();
  const country = input.address.country.trim().toUpperCase();

  const hasAddress = Boolean(line1 || line2 || city || state || postalCode || country);
  const phone = input.phone.trim();

  return {
    name: input.name.trim(),
    email: input.email.trim(),
    ...(phone ? { phone } : {}),
    ...(hasAddress
      ? {
        address: {
          ...(line1 ? { line1 } : {}),
          ...(line2 ? { line2 } : {}),
          ...(city ? { city } : {}),
          ...(state ? { state } : {}),
          ...(postalCode ? { postal_code: postalCode } : {}),
          ...(country ? { country } : {}),
        },
      }
      : {}),
  };
}
