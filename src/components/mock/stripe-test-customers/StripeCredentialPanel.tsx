"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  maskCredential,
  validatePublishableTestKey,
  validateSetupIntentClientSecret,
} from "@/utils/stripe/stripeValidation";
import type { StripeWorkflowMode } from "@/types/stripe-test-types";

interface StripeCredentialPanelProps {
  activePublishableKey: string | null;
  activeSetupIntentSecret: string | null;
  workflowMode: StripeWorkflowMode;
  accountConfirmed: boolean;
  isInitializingStripe: boolean;
  stripeInitError: string | null;
  isRetrievingStatus: boolean;
  onConnectPublishableKey: (pk: string) => void;
  onChangeWorkflowMode: (mode: StripeWorkflowMode) => void;
  onSaveSetupIntentSecret: (secret: string | null) => void;
  onToggleAccountConfirmed: (confirmed: boolean) => void;
  onRetrieveSetupIntentStatus: () => void;
  onResetAll: () => void;
}

const inputCls =
  "w-full rounded-xl border border-black/10 bg-black/[0.025] px-3.5 py-2.5 text-[13px] text-[#141414] placeholder:text-[#141414]/35 focus-visible:border-[#1856FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/25 dark:border-white/12 dark:bg-white/[0.04] dark:text-white dark:placeholder:text-white/30";

export default function StripeCredentialPanel({
  activePublishableKey,
  activeSetupIntentSecret,
  workflowMode,
  accountConfirmed,
  isInitializingStripe,
  stripeInitError,
  isRetrievingStatus,
  onConnectPublishableKey,
  onChangeWorkflowMode,
  onSaveSetupIntentSecret,
  onToggleAccountConfirmed,
  onRetrieveSetupIntentStatus,
  onResetAll,
}: StripeCredentialPanelProps) {
  const [pkDraft, setPkDraft] = useState(activePublishableKey ?? "");
  const [siDraft, setSiDraft] = useState(activeSetupIntentSecret ?? "");
  const [showPk, setShowPk] = useState(false);
  const [showSi, setShowSi] = useState(false);
  const [showCliHelp, setShowCliHelp] = useState(false);
  const [pkError, setPkError] = useState<string | null>(null);
  const [siError, setSiError] = useState<string | null>(null);

  const handlePkChange = (value: string) => {
    setPkDraft(value);
    if (!value.trim()) {
      setPkError(null);
      return;
    }
    const result = validatePublishableTestKey(value);
    if (!result.valid && (result.kind === "secret" || result.kind === "restricted" || result.kind === "publishable_live")) {
      setPkError(result.error);
    } else {
      setPkError(null);
    }
  };

  const handlePkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = validatePublishableTestKey(pkDraft);
    if (!result.valid) {
      setPkError(result.error);
      return;
    }
    setPkError(null);
    onConnectPublishableKey(result.normalized);
  };

  const handleSiChange = (value: string) => {
    setSiDraft(value);
    if (!value.trim()) {
      setSiError(null);
      onSaveSetupIntentSecret(null);
      return;
    }
    const check = validateSetupIntentClientSecret(value);
    if (check.valid) {
      setSiError(null);
      onSaveSetupIntentSecret(check.normalized);
    } else if (
      check.kind === "secret" ||
      check.kind === "restricted" ||
      value.trim().startsWith("pk_") ||
      value.trim().startsWith("pi_")
    ) {
      setSiError(check.error);
      onSaveSetupIntentSecret(null);
    } else {
      setSiError(null);
      onSaveSetupIntentSecret(null);
    }
  };

  const handleSiBlur = () => {
    if (!siDraft.trim()) {
      setSiError(null);
      return;
    }
    const check = validateSetupIntentClientSecret(siDraft);
    if (!check.valid) {
      setSiError(check.error);
    }
  };

  const handleReset = () => {
    setPkDraft("");
    setSiDraft("");
    setPkError(null);
    setSiError(null);
    setShowPk(false);
    setShowSi(false);
    onResetAll();
  };

  const siValidation = siDraft.trim()
    ? validateSetupIntentClientSecret(siDraft)
    : null;

  return (
    <Card className="overflow-hidden border-black/8 dark:border-white/10">
      <div className="h-0.5 w-full bg-linear-to-r from-transparent via-[#1856FF]/70 to-transparent" />

      <CardHeader className="pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#1856FF]/20 bg-[#1856FF]/10 text-[#1856FF]">
              <KeyRound className="size-4" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-base">
                  Browser-Safe Stripe Test Credentials
                </CardTitle>
                <Badge variant="success" className="font-mono text-[10px] gap-1">
                  <CheckCircle2 className="size-3" aria-hidden="true" />
                  Test Mode Only
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-[#141414]/60 dark:text-white/60">
                Uses your test Publishable Key (<code className="font-mono">pk_test_...</code>) directly via Stripe.js — never secret (<code className="font-mono">sk_*</code>) or restricted (<code className="font-mono">rk_*</code>) keys.
              </p>
            </div>
          </div>

          {activePublishableKey && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="font-mono text-[11px] gap-1.5">
                <Lock className="size-3 text-[#05914d] dark:text-[#8ef0c0]" aria-hidden="true" />
                {maskCredential(activePublishableKey)}
              </Badge>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleReset}
                className="text-xs text-[#EA2143] hover:bg-[#EA2143]/10 hover:text-[#EA2143]"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                Clear Session
              </Button>
            </div>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Workflow mode selector */}
        <fieldset className="space-y-2">
          <legend className="text-[11px] font-bold uppercase tracking-wider text-[#141414]/55 dark:text-white/55">
            Browser Integration Mode
          </legend>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onChangeWorkflowMode("payment_method")}
              aria-pressed={workflowMode === "payment_method"}
              className={cn(
                "rounded-xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                workflowMode === "payment_method"
                  ? "border-[#1856FF] bg-[#1856FF]/8 dark:bg-[#1856FF]/15"
                  : "border-black/10 bg-black/[0.015] hover:border-black/20 dark:border-white/10 dark:bg-white/[0.02] dark:hover:border-white/20",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#141414] dark:text-white">
                  1. Create PaymentMethod + Customer Payload
                </span>
                <Badge variant={workflowMode === "payment_method" ? "default" : "outline"} className="font-mono text-[10px]">
                  pk_test_ only
                </Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#141414]/65 dark:text-white/60">
                Mints a real test <code className="font-mono">pm_...</code> with billing details directly in Stripe, plus a ready-to-run <code className="font-mono">customers.create</code> CLI/SDK snippet.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onChangeWorkflowMode("setup_intent")}
              aria-pressed={workflowMode === "setup_intent"}
              className={cn(
                "rounded-xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                workflowMode === "setup_intent"
                  ? "border-[#1856FF] bg-[#1856FF]/8 dark:bg-[#1856FF]/15"
                  : "border-black/10 bg-black/[0.015] hover:border-black/20 dark:border-white/10 dark:bg-white/[0.02] dark:hover:border-white/20",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#141414] dark:text-white">
                  2. Attach to Customer via SetupIntent
                </span>
                <Badge variant={workflowMode === "setup_intent" ? "default" : "outline"} className="font-mono text-[10px]">
                  seti_secret
                </Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#141414]/65 dark:text-white/60">
                Confirms a SetupIntent <code className="font-mono">client_secret</code> from your backend or Stripe CLI to attach a test card directly to <code className="font-mono">cus_...</code>.
              </p>
            </button>
          </div>
        </fieldset>

        {/* Publishable key form */}
        <form onSubmit={handlePkSubmit} className="space-y-3" noValidate>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="stripe-pk-input"
                className="text-xs font-semibold uppercase tracking-wider text-[#141414]/65 dark:text-white/65"
              >
                Stripe Test Publishable Key
              </label>
              <span className="font-mono text-[11px] text-[#141414]/50 dark:text-white/45">
                Dashboard → Developers → API keys (Test mode)
              </span>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <input
                  id="stripe-pk-input"
                  type={showPk ? "text" : "password"}
                  value={pkDraft}
                  onChange={(e) => handlePkChange(e.target.value)}
                  placeholder="pk_test_51..."
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={Boolean(pkError)}
                  aria-describedby={pkError ? "stripe-pk-error" : "stripe-pk-help"}
                  className={cn(inputCls, "pr-10 font-mono")}
                />
                <button
                  type="button"
                  onClick={() => setShowPk((prev) => !prev)}
                  aria-label={showPk ? "Hide publishable key" : "Show publishable key"}
                  aria-pressed={showPk}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#141414]/45 transition-colors hover:text-[#141414] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:text-white/45 dark:hover:text-white"
                >
                  {showPk ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>

              <Button
                type="submit"
                disabled={isInitializingStripe || !pkDraft.trim()}
                className="h-10.5 shrink-0 rounded-xl px-5"
              >
                {isInitializingStripe
                  ? "Loading Stripe.js…"
                  : activePublishableKey && pkDraft.trim() === activePublishableKey
                    ? "Key Active"
                    : "Load Test Key"}
              </Button>
            </div>

            <p id="stripe-pk-help" className="text-[11px] text-[#141414]/55 dark:text-white/55">
              Only <code className="font-mono">pk_test_...</code> keys are accepted. Never enter <code className="font-mono">sk_*</code>, <code className="font-mono">rk_*</code>, or <code className="font-mono">pk_live_*</code>.
            </p>
          </div>

          {pkError && (
            <div
              id="stripe-pk-error"
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#EA2143]/30 bg-[#EA2143]/8 px-3.5 py-2.5 text-xs text-[#b91c1c] dark:text-[#fda4af]"
            >
              <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{pkError}</span>
            </div>
          )}

          {stripeInitError && !pkError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#EA2143]/30 bg-[#EA2143]/8 px-3.5 py-2.5 text-xs text-[#b91c1c] dark:text-[#fda4af]"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{stripeInitError}</span>
            </div>
          )}
        </form>

        {/* SetupIntent client secret section when in setup_intent mode */}
        {workflowMode === "setup_intent" && (
          <div className="space-y-3 rounded-xl border border-black/8 bg-black/[0.02] p-4 dark:border-white/10 dark:bg-white/[0.025]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="stripe-si-secret-input"
                className="text-xs font-semibold uppercase tracking-wider text-[#141414]/70 dark:text-white/70"
              >
                SetupIntent Client Secret
              </label>
              <button
                type="button"
                onClick={() => setShowCliHelp((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1856FF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:text-[#a5c4ff]"
              >
                <Terminal className="size-3.5" aria-hidden="true" />
                {showCliHelp ? "Hide CLI instructions" : "How to create seti_..._secret_..."}
              </button>
            </div>

            {showCliHelp && (
              <div className="rounded-lg border border-[#1856FF]/20 bg-[#1856FF]/6 p-3 text-xs text-[#141414]/80 dark:text-white/80">
                <p className="mb-2 font-medium">
                  Run these commands in your own terminal using Stripe CLI (keeps your secret key off the browser):
                </p>
                <pre className="overflow-x-auto rounded-lg bg-[#0c0b10] p-3 font-mono text-[11px] text-white/90">
                  {`stripe customers create --name="Test Customer" --email="test@example.com"
stripe setup_intents create --customer=cus_REPLACE_ME --payment-method-types[]=card`}
                </pre>
                <p className="mt-2 text-[11px] text-[#141414]/65 dark:text-white/60">
                  Copy the returned <code className="font-mono">client_secret</code> (<code className="font-mono">seti_..._secret_...</code>) and paste it below.
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <input
                  id="stripe-si-secret-input"
                  type={showSi ? "text" : "password"}
                  value={siDraft}
                  onChange={(e) => handleSiChange(e.target.value)}
                  onBlur={handleSiBlur}
                  placeholder="seti_1..._secret_..."
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={Boolean(siError)}
                  aria-describedby={siError ? "stripe-si-error" : undefined}
                  className={cn(inputCls, "pr-10 font-mono")}
                />
                <button
                  type="button"
                  onClick={() => setShowSi((prev) => !prev)}
                  aria-label={showSi ? "Hide client secret" : "Show client secret"}
                  aria-pressed={showSi}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#141414]/45 transition-colors hover:text-[#141414] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:text-white/45 dark:hover:text-white"
                >
                  {showSi ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>

              <Button
                type="button"
                variant="secondary"
                disabled={
                  !activePublishableKey ||
                  !siValidation?.valid ||
                  isRetrievingStatus
                }
                onClick={onRetrieveSetupIntentStatus}
                className="h-10.5 shrink-0 rounded-xl"
              >
                <RefreshCw
                  className={cn("size-3.5", isRetrievingStatus && "animate-spin")}
                  aria-hidden="true"
                />
                {isRetrievingStatus ? "Fetching…" : "Check Status"}
              </Button>
            </div>

            {siError && (
              <div
                id="stripe-si-error"
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#EA2143]/30 bg-[#EA2143]/8 px-3 py-2 text-xs text-[#b91c1c] dark:text-[#fda4af]"
              >
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>{siError}</span>
              </div>
            )}
          </div>
        )}

        {/* Account verification confirmation */}
        {activePublishableKey && (
          <div className="rounded-xl border border-[#1856FF]/20 bg-[#1856FF]/6 p-3.5">
            <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#141414]/85 dark:text-white/85">
              <input
                type="checkbox"
                checked={accountConfirmed}
                onChange={(e) => onToggleAccountConfirmed(e.target.checked)}
                className="mt-0.5 size-4 rounded border-black/25 text-[#1856FF] focus-visible:ring-2 focus-visible:ring-[#1856FF]"
              />
              <span>
                I confirm that{" "}
                <code className="rounded bg-black/8 px-1.5 py-0.5 font-mono text-[11px] dark:bg-white/10">
                  {maskCredential(activePublishableKey)}
                </code>{" "}
                matches my intended Stripe test account / sandbox in the Stripe Dashboard (Stripe does not allow publishable keys to read account names client-side).
              </span>
            </label>
          </div>
        )}

        {/* Honest privacy & architecture banner */}
        <div className="flex items-start gap-2.5 rounded-xl border border-[#07CA6B]/25 bg-[#07CA6B]/8 px-3.5 py-3 text-xs leading-relaxed text-[#066939] dark:text-[#8ef0c0]">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              Stateless browser-to-Stripe flow — zero Quantipixor storage
            </p>
            <p className="mt-0.5 opacity-90">
              Requests go directly from your browser to Stripe (<code className="font-mono">js.stripe.com</code> / <code className="font-mono">api.stripe.com</code>). Nothing is written to cookies, localStorage, sessionStorage, IndexedDB, or Quantipixor servers.
            </p>
          </div>
        </div>

        {/* Honest Stripe limitation note */}
        <div className="flex items-start gap-2 rounded-xl border border-black/8 bg-black/[0.02] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#141414]/65 dark:border-white/10 dark:bg-white/[0.02] dark:text-white/60">
          <Info className="mt-0.5 size-3.5 shrink-0 text-[#1856FF]" aria-hidden="true" />
          <span>
            Stripe restricts <code className="font-mono">POST /v1/customers</code> to secret/restricted keys, which must never run in browser JavaScript. Use PaymentMethod mode to create real <code className="font-mono">pm_...</code> test methods plus a ready-to-run <code className="font-mono">cus_...</code> CLI command, or SetupIntent mode to attach directly to an existing test customer.
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
