"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CardElement, useElements, useStripe } from "@stripe/react-stripe-js";
import type { StripeCardElementChangeEvent, StripeCardElementOptions } from "@stripe/stripe-js";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Copy,
  CreditCard,
  Eye,
  FileCode2,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Tag,
  Trash2,
  User,
  Wand2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { toast } from "@/store/toastStore";
import {
  COMMON_ISO_COUNTRIES,
  STRIPE_TEST_CARDS,
  copyTextToClipboard,
  createEmptyCustomerForm,
  generateSampleCustomerForm,
} from "../../../data/stripe-test-sample";
import {
  confirmBrowserTestSetupIntent,
  createBrowserTestPaymentMethod,
  normalizeStripeError,
} from "./stripeClient";
import {
  buildBillingDetailsParam,
  buildCleanMetadataMap,
  validateCustomerForm,
} from "@/utils/stripe/stripeValidation";
import type {
  CustomerFormInput,
  NormalizedStripeError,
  StripeOperationResult,
  StripeWorkflowMode,
} from "../../../types/stripe-test-types";

interface CustomerWorkbenchFormProps {
  publishableKey: string;
  workflowMode: StripeWorkflowMode;
  setupIntentClientSecret: string | null;
  accountConfirmed: boolean;
  onSuccess: (result: StripeOperationResult) => void;
}

const fieldInputCls =
  "w-full rounded-xl border border-black/10 bg-black/[0.025] px-3.5 py-2.5 text-[13px] text-[#141414] placeholder:text-[#141414]/35 focus-visible:border-[#1856FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/25 dark:border-white/12 dark:bg-white/[0.04] dark:text-white dark:placeholder:text-white/30";

function subscribePrefersDark(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => { };
  }
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getPrefersDarkSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function usePrefersDarkMode(): boolean {
  return useSyncExternalStore(
    subscribePrefersDark,
    getPrefersDarkSnapshot,
    () => false,
  );
}

export default function CustomerWorkbenchForm({
  publishableKey,
  workflowMode,
  setupIntentClientSecret,
  accountConfirmed,
  onSuccess,
}: CustomerWorkbenchFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const isDark = usePrefersDarkMode();

  const [form, setForm] = useState<CustomerFormInput>(() => createEmptyCustomerForm());
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [cardError, setCardError] = useState<string | null>(null);
  const [cardComplete, setCardComplete] = useState(false);
  const [cardBrand, setCardBrand] = useState<string>("unknown");

  const [showAddress, setShowAddress] = useState(false);
  const [showCliExtras, setShowCliExtras] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<NormalizedStripeError | null>(null);
  const inFlightRef = useRef(false);

  const cardElementOptions = useMemo<StripeCardElementOptions>(
    () => ({
      hidePostalCode: false,
      style: {
        base: {
          fontSize: "14px",
          fontFamily: "var(--font-jetbrains-mono), ui-monospace, monospace",
          color: isDark ? "#f4f4f7" : "#141414",
          iconColor: isDark ? "#a5c4ff" : "#1856FF",
          "::placeholder": {
            color: isDark ? "rgba(255, 255, 255, 0.35)" : "#94a3b8",
          },
        },
        invalid: {
          color: "#EA2143",
          iconColor: "#EA2143",
        },
      },
    }),
    [isDark],
  );

  const previewPayload = useMemo(() => {
    const billingDetails = buildBillingDetailsParam(form);
    const metadata = buildCleanMetadataMap(form.metadata);
    const description = form.description.trim();

    return {
      sentDirectlyToStripeBrowserApi:
        workflowMode === "payment_method"
          ? {
            endpoint: "Stripe.js -> createPaymentMethod({ type: 'card', billing_details })",
            billing_details: billingDetails,
          }
          : {
            endpoint: "Stripe.js -> confirmCardSetup(clientSecret, { payment_method: { billing_details } })",
            billing_details: billingDetails,
          },
      preparedForLocalCustomerCliOrSdk: {
        name: form.name.trim(),
        email: form.email.trim(),
        ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
        ...(billingDetails.address ? { address: billingDetails.address } : {}),
        ...(description ? { description } : {}),
        ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
      },
    };
  }, [form, workflowMode]);

  const clearFieldError = (key: string) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    if (submitError) setSubmitError(null);
  };

  const handleGenerateSample = () => {
    const sample = generateSampleCustomerForm();
    setForm(sample);
    setFieldErrors({});
    setSubmitError(null);
    setShowAddress(true);
    setShowCliExtras(true);
    toast({
      variant: "info",
      message: "Populated sample test customer profile (.example domain).",
    });
  };

  const handleResetForm = () => {
    setForm(createEmptyCustomerForm());
    setFieldErrors({});
    setCardError(null);
    setCardComplete(false);
    setCardBrand("unknown");
    setSubmitError(null);
    elements?.getElement(CardElement)?.clear();
  };

  const handleAddMetadataRow = () => {
    if (form.metadata.length >= 50) return;
    setForm((prev) => ({
      ...prev,
      metadata: [
        ...prev.metadata,
        { id: `meta_${Date.now()}_${prev.metadata.length}`, key: "", value: "" },
      ],
    }));
  };

  const handleUpdateMetadataRow = (
    id: string,
    field: "key" | "value",
    value: string,
  ) => {
    clearFieldError("metadata");
    setForm((prev) => ({
      ...prev,
      metadata: prev.metadata.map((row) =>
        row.id === id ? { ...row, [field]: value } : row,
      ),
    }));
  };

  const handleRemoveMetadataRow = (id: string) => {
    clearFieldError("metadata");
    setForm((prev) => ({
      ...prev,
      metadata: prev.metadata.filter((row) => row.id !== id),
    }));
  };

  const handleCardChange = (event: StripeCardElementChangeEvent) => {
    setCardComplete(event.complete);
    setCardBrand(event.brand ?? "unknown");
    setCardError(event.error?.message ?? null);
    if (submitError) setSubmitError(null);
  };

  const handleCopyTestCard = async (numberCompact: string, label: string) => {
    const ok = await copyTextToClipboard(numberCompact);
    if (ok) {
      toast({
        variant: "success",
        message: `Copied ${label} number — paste into the Card field.`,
      });
    } else {
      toast({ variant: "error", message: "Could not copy test card number." });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current || submitting) return;

    setSubmitError(null);

    if (!accountConfirmed) {
      setSubmitError({
        code: "account_confirmation_required",
        type: "validation_error",
        userMessage:
          "Please confirm your active pk_test_... key matches your intended Stripe test account above.",
        hint: "Check the confirmation checkbox in the Credentials section first.",
      });
      return;
    }

    const errors = validateCustomerForm(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (errors.country) setShowAddress(true);
      if (errors.description || errors.metadata) setShowCliExtras(true);
      setSubmitError({
        code: "invalid_form_input",
        type: "validation_error",
        userMessage: "Please fix the highlighted customer form fields before submitting.",
        hint: Object.values(errors)[0],
      });
      return;
    }

    if (!stripe || !elements) {
      setSubmitError({
        code: "stripe_not_ready",
        type: "environment_error",
        userMessage: "Stripe.js is still initializing or blocked.",
        hint: "Wait a moment or ensure js.stripe.com is accessible.",
      });
      return;
    }

    const cardElement = elements.getElement(CardElement);
    if (!cardElement) {
      setSubmitError({
        code: "missing_card_element",
        type: "environment_error",
        userMessage: "Stripe CardElement is not mounted.",
        hint: "Reload the workbench and try again.",
      });
      return;
    }

    if (cardError) {
      setSubmitError({
        code: "incomplete_card",
        type: "validation_error",
        userMessage: cardError,
        hint: "Enter a valid test card number, future expiration date, and CVC.",
      });
      return;
    }

    if (!cardComplete) {
      setSubmitError({
        code: "incomplete_card",
        type: "validation_error",
        userMessage: "Card details are incomplete.",
        hint: "Enter card number, expiration date, CVC, and ZIP/postal code if prompted.",
      });
      return;
    }

    if (workflowMode === "setup_intent" && !setupIntentClientSecret) {
      setSubmitError({
        code: "missing_setup_intent_secret",
        type: "validation_error",
        userMessage: "A valid SetupIntent client_secret (seti_..._secret_...) is required in SetupIntent mode.",
        hint: "Paste your seti_..._secret_... above, or switch to PaymentMethod mode.",
      });
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);

    try {
      const result =
        workflowMode === "payment_method"
          ? await createBrowserTestPaymentMethod({
            stripe,
            cardElement,
            input: form,
          })
          : await confirmBrowserTestSetupIntent({
            stripe,
            cardElement,
            clientSecret: setupIntentClientSecret!,
            input: form,
          });

      onSuccess(result);
      toast({
        variant: "success",
        message:
          result.mode === "payment_method"
            ? `Created test PaymentMethod ${result.primaryId}`
            : `SetupIntent ${result.primaryId} status: ${result.status}`,
      });
    } catch (err) {
      const normalized = normalizeStripeError(err, [
        publishableKey,
        setupIntentClientSecret,
      ]);
      setSubmitError(normalized);
      toast({ variant: "error", message: normalized.userMessage });
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Card className="overflow-hidden border-black/8 dark:border-white/10">
      <div className="h-0.5 w-full bg-linear-to-r from-transparent via-[#1856FF]/70 to-transparent" />

      <CardHeader className="pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#1856FF]/20 bg-[#1856FF]/10 text-[#1856FF]">
              <User className="size-4" aria-hidden="true" />
            </div>
            <div>
              <CardTitle className="text-base">
                {workflowMode === "payment_method"
                  ? "Test Customer Billing & PaymentMethod"
                  : "Confirm SetupIntent for Test Customer"}
              </CardTitle>
              <p className="mt-0.5 text-xs text-[#141414]/60 dark:text-white/60">
                {workflowMode === "payment_method"
                  ? "Creates a real test PaymentMethod (pm_...) in Stripe and prepares your customers.create payload."
                  : "Confirms your SetupIntent directly in Stripe and attaches the test card to its customer."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleGenerateSample}
              className="rounded-xl text-xs"
            >
              <Wand2 className="size-3.5 text-[#1856FF]" aria-hidden="true" />
              Generate Sample
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowPreview((v) => !v)}
              aria-expanded={showPreview}
              className="rounded-xl text-xs"
            >
              <Eye className="size-3.5" aria-hidden="true" />
              {showPreview ? "Hide Preview" : "Preview Payload"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleResetForm}
              className="rounded-xl text-xs"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {/* Core required customer billing details */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="cust-name"
                className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#141414]/65 dark:text-white/65"
              >
                <User className="size-3.5" aria-hidden="true" />
                Full Name <span className="text-[#EA2143]">*</span>
              </label>
              <input
                id="cust-name"
                type="text"
                value={form.name}
                onChange={(e) => {
                  clearFieldError("name");
                  setForm((p) => ({ ...p, name: e.target.value }));
                }}
                placeholder="Aria Vance"
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "cust-name-err" : undefined}
                className={fieldInputCls}
                required
              />
              {fieldErrors.name && (
                <p id="cust-name-err" className="text-xs text-[#EA2143]">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cust-email"
                className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#141414]/65 dark:text-white/65"
              >
                <Mail className="size-3.5" aria-hidden="true" />
                Email Address <span className="text-[#EA2143]">*</span>
              </label>
              <input
                id="cust-email"
                type="email"
                value={form.email}
                onChange={(e) => {
                  clearFieldError("email");
                  setForm((p) => ({ ...p, email: e.target.value }));
                }}
                placeholder="aria.vance@example.com"
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "cust-email-err" : undefined}
                className={fieldInputCls}
                required
              />
              {fieldErrors.email && (
                <p id="cust-email-err" className="text-xs text-[#EA2143]">
                  {fieldErrors.email}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="cust-phone"
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#141414]/65 dark:text-white/65"
            >
              <Phone className="size-3.5" aria-hidden="true" />
              Phone Number <span className="font-normal lowercase text-[#141414]/45 dark:text-white/40">(optional)</span>
            </label>
            <input
              id="cust-phone"
              type="tel"
              value={form.phone}
              onChange={(e) => {
                clearFieldError("phone");
                setForm((p) => ({ ...p, phone: e.target.value }));
              }}
              placeholder="+1 415 555 0142"
              autoComplete="off"
              aria-invalid={Boolean(fieldErrors.phone)}
              aria-describedby={fieldErrors.phone ? "cust-phone-err" : undefined}
              className={fieldInputCls}
            />
            {fieldErrors.phone && (
              <p id="cust-phone-err" className="text-xs text-[#EA2143]">
                {fieldErrors.phone}
              </p>
            )}
          </div>

          {/* Collapsible Address Section */}
          <div className="rounded-xl border border-black/8 dark:border-white/10">
            <button
              type="button"
              onClick={() => setShowAddress((v) => !v)}
              aria-expanded={showAddress}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[#141414]/80 transition-colors hover:bg-black/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:text-white/80 dark:hover:bg-white/[0.03]"
            >
              <span className="flex items-center gap-2">
                <MapPin className="size-3.5 text-[#1856FF]" aria-hidden="true" />
                Billing Address
                <span className="font-normal text-[#141414]/50 dark:text-white/45">
                  (sent in Stripe billing_details)
                </span>
              </span>
              {showAddress ? (
                <ChevronUp className="size-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="size-4" aria-hidden="true" />
              )}
            </button>

            {showAddress && (
              <div className="grid gap-3 border-t border-black/8 p-4 sm:grid-cols-2 dark:border-white/10">
                <div className="space-y-1 sm:col-span-2">
                  <label htmlFor="cust-line1" className="text-[11px] font-medium text-[#141414]/65 dark:text-white/65">
                    Address Line 1
                  </label>
                  <input
                    id="cust-line1"
                    type="text"
                    value={form.address.line1}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        address: { ...p.address, line1: e.target.value },
                      }))
                    }
                    placeholder="354 Oyster Point Blvd"
                    className={fieldInputCls}
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label htmlFor="cust-line2" className="text-[11px] font-medium text-[#141414]/65 dark:text-white/65">
                    Address Line 2
                  </label>
                  <input
                    id="cust-line2"
                    type="text"
                    value={form.address.line2}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        address: { ...p.address, line2: e.target.value },
                      }))
                    }
                    placeholder="Suite 400"
                    className={fieldInputCls}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="cust-city" className="text-[11px] font-medium text-[#141414]/65 dark:text-white/65">
                    City
                  </label>
                  <input
                    id="cust-city"
                    type="text"
                    value={form.address.city}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        address: { ...p.address, city: e.target.value },
                      }))
                    }
                    placeholder="South San Francisco"
                    className={fieldInputCls}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="cust-state" className="text-[11px] font-medium text-[#141414]/65 dark:text-white/65">
                    State / Region
                  </label>
                  <input
                    id="cust-state"
                    type="text"
                    value={form.address.state}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        address: { ...p.address, state: e.target.value },
                      }))
                    }
                    placeholder="CA"
                    className={fieldInputCls}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="cust-postal" className="text-[11px] font-medium text-[#141414]/65 dark:text-white/65">
                    Postal Code
                  </label>
                  <input
                    id="cust-postal"
                    type="text"
                    value={form.address.postalCode}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        address: { ...p.address, postalCode: e.target.value },
                      }))
                    }
                    placeholder="94080"
                    className={fieldInputCls}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="cust-country" className="text-[11px] font-medium text-[#141414]/65 dark:text-white/65">
                    Country (ISO-2)
                  </label>
                  <select
                    id="cust-country"
                    value={form.address.country}
                    onChange={(e) => {
                      clearFieldError("country");
                      setForm((p) => ({
                        ...p,
                        address: { ...p.address, country: e.target.value },
                      }));
                    }}
                    aria-invalid={Boolean(fieldErrors.country)}
                    className={fieldInputCls}
                  >
                    <option value="">Select country (optional)</option>
                    {COMMON_ISO_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.country && (
                    <p className="text-xs text-[#EA2143]">{fieldErrors.country}</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Collapsible CLI/SDK Customer Extras: Description & Metadata */}
          <div className="rounded-xl border border-black/8 dark:border-white/10">
            <button
              type="button"
              onClick={() => setShowCliExtras((v) => !v)}
              aria-expanded={showCliExtras}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[#141414]/80 transition-colors hover:bg-black/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:text-white/80 dark:hover:bg-white/[0.03]"
            >
              <span className="flex items-center gap-2">
                <Tag className="size-3.5 text-[#1856FF]" aria-hidden="true" />
                Customer Description & Metadata
                <span className="font-normal text-[#141414]/50 dark:text-white/45">
                  (for generated CLI / SDK command)
                </span>
              </span>
              {showCliExtras ? (
                <ChevronUp className="size-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="size-4" aria-hidden="true" />
              )}
            </button>

            {showCliExtras && (
              <div className="space-y-4 border-t border-black/8 p-4 dark:border-white/10">
                <p className="text-[11px] leading-relaxed text-[#141414]/60 dark:text-white/60">
                  Stripe redacts metadata on publishable-key requests and reserves Customer <code className="font-mono">description</code> and <code className="font-mono">metadata</code> for server-side <code className="font-mono">POST /v1/customers</code>. Values below populate your local Stripe CLI and Node.js snippets after submission.
                </p>

                <div className="space-y-1.5">
                  <label htmlFor="cust-description" className="text-[11px] font-medium text-[#141414]/65 dark:text-white/65">
                    Customer Description
                  </label>
                  <input
                    id="cust-description"
                    type="text"
                    value={form.description}
                    onChange={(e) => {
                      clearFieldError("description");
                      setForm((p) => ({ ...p, description: e.target.value }));
                    }}
                    placeholder="SaaS Pro tier QA test customer"
                    aria-invalid={Boolean(fieldErrors.description)}
                    className={fieldInputCls}
                  />
                  {fieldErrors.description && (
                    <p className="text-xs text-[#EA2143]">{fieldErrors.description}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[#141414]/65 dark:text-white/65">
                      Metadata Key-Value Pairs ({form.metadata.length}/50)
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleAddMetadataRow}
                      disabled={form.metadata.length >= 50}
                      className="h-7 rounded-lg px-2.5 text-[11px]"
                    >
                      <Plus className="size-3" aria-hidden="true" />
                      Add Pair
                    </Button>
                  </div>

                  {form.metadata.map((entry, idx) => (
                    <div key={entry.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        aria-label={`Metadata key ${idx + 1}`}
                        value={entry.key}
                        onChange={(e) =>
                          handleUpdateMetadataRow(entry.id, "key", e.target.value)
                        }
                        placeholder="plan"
                        className={cn(fieldInputCls, "font-mono text-xs")}
                      />
                      <input
                        type="text"
                        aria-label={`Metadata value ${idx + 1}`}
                        value={entry.value}
                        onChange={(e) =>
                          handleUpdateMetadataRow(entry.id, "value", e.target.value)
                        }
                        placeholder="pro_monthly"
                        className={cn(fieldInputCls, "font-mono text-xs")}
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveMetadataRow(entry.id)}
                        aria-label={`Remove metadata pair ${idx + 1}`}
                        className="shrink-0 rounded-lg p-2 text-[#141414]/45 hover:bg-[#EA2143]/10 hover:text-[#EA2143] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:text-white/45"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  ))}
                  {fieldErrors.metadata && (
                    <p className="text-xs text-[#EA2143]">{fieldErrors.metadata}</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Stripe CardElement */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#141414]/65 dark:text-white/65">
                <CreditCard className="size-3.5" aria-hidden="true" />
                Stripe Test Card (Encrypted Iframe) <span className="text-[#EA2143]">*</span>
              </label>
              {cardBrand !== "unknown" && (
                <Badge variant="secondary" className="font-mono text-[10px]">
                  {cardBrand}
                </Badge>
              )}
            </div>

            <div
              className={cn(
                "rounded-xl border px-4 py-3.5 transition-all",
                cardError
                  ? "border-[#EA2143]/60 bg-[#EA2143]/5"
                  : "border-black/10 bg-black/[0.025] focus-within:border-[#1856FF] focus-within:ring-2 focus-within:ring-[#1856FF]/20 dark:border-white/12 dark:bg-white/[0.04]",
              )}
            >
              <CardElement options={cardElementOptions} onChange={handleCardChange} />
            </div>

            {cardError && (
              <p role="alert" className="text-xs text-[#EA2143]">
                {cardError}
              </p>
            )}

            {/* Quick copy Stripe test cards */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] text-[#141414]/55 dark:text-white/55">
                Official test cards (click to copy):
              </span>
              {STRIPE_TEST_CARDS.map((card) => (
                <button
                  key={card.label}
                  type="button"
                  title={card.note}
                  onClick={() => handleCopyTestCard(card.numberCompact, card.label)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-black/10 bg-black/[0.025] px-2.5 py-1 text-[11px] font-medium text-[#141414]/80 transition-colors hover:border-[#1856FF]/40 hover:text-[#1856FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:border-white/10 dark:bg-white/[0.04] dark:text-white/80 dark:hover:text-[#a5c4ff]"
                >
                  <Copy className="size-3" aria-hidden="true" />
                  <span>{card.label}:</span>
                  <code className="font-mono">{card.number}</code>
                </button>
              ))}
            </div>
          </div>

          {/* Optional pre-submission payload preview */}
          {showPreview && (
            <div className="rounded-xl border border-black/8 bg-black/[0.02] p-3.5 dark:border-white/10 dark:bg-white/[0.025]">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#141414]/80 dark:text-white/80">
                <FileCode2 className="size-3.5 text-[#1856FF]" aria-hidden="true" />
                Pre-Submission Payload Preview
              </div>
              <pre className="max-h-56 overflow-auto rounded-lg bg-[#0c0b10] p-3 font-mono text-[11px] text-white/90">
                {JSON.stringify(previewPayload, null, 2)}
              </pre>
            </div>
          )}

          {/* Security badge */}
          <div className="flex items-center gap-2.5 rounded-xl border border-[#07CA6B]/25 bg-[#07CA6B]/8 px-3.5 py-2.5 text-xs text-[#066939] dark:text-[#8ef0c0]">
            <Shield className="size-4 shrink-0" aria-hidden="true" />
            <span>
              Card numbers stay inside Stripe&apos;s PCI-isolated Elements iframe and are transmitted directly from your browser to Stripe.
            </span>
          </div>

          {/* Normalized submission error banner */}
          {submitError && (
            <div
              role="alert"
              className="rounded-xl border border-[#EA2143]/35 bg-[#EA2143]/8 p-3.5 text-xs text-[#b91c1c] dark:text-[#fda4af]"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <div className="space-y-1">
                  <p className="font-semibold">{submitError.userMessage}</p>
                  <p className="opacity-90">{submitError.hint}</p>
                </div>
              </div>
            </div>
          )}

          <Button
            type="submit"
            disabled={submitting || !stripe || !elements || !accountConfirmed}
            className="h-11 w-full rounded-xl"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Sending directly to Stripe…
              </>
            ) : workflowMode === "payment_method" ? (
              <>
                <Sparkles className="size-4" aria-hidden="true" />
                Create Test PaymentMethod in Stripe
              </>
            ) : (
              <>
                <CreditCard className="size-4" aria-hidden="true" />
                Confirm SetupIntent in Stripe
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
