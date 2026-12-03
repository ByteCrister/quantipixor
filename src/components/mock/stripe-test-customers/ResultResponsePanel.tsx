"use client";

import { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Code2,
  Copy,
  CreditCard,
  Terminal,
  AlertTriangle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { toast } from "@/store/toastStore";
import {
  buildCustomerCliCommand,
  buildCustomerNodeSnippet,
  copyTextToClipboard,
} from "../../../data/stripe-test-sample";
import type { StripeOperationResult } from "../../../types/stripe-test-types";

type ResultTab = "response" | "cli" | "node";

interface ResultResponseContentProps {
  result: StripeOperationResult;
}

function CopyButton({
  value,
  label,
  variant = "outline",
}: {
  value: string;
  label: string;
  variant?: "default" | "outline" | "secondary";
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(value);
    if (ok) {
      setCopied(true);
      toast({ variant: "success", message: `${label} copied to clipboard.` });
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      toast({ variant: "error", message: "Clipboard copy failed." });
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size="sm"
      onClick={handleCopy}
      className="h-8 rounded-lg px-3 text-xs"
    >
      {copied ? (
        <Check className="size-3.5 text-[#07CA6B]" aria-hidden="true" />
      ) : (
        <Copy className="size-3.5" aria-hidden="true" />
      )}
      {copied ? "Copied" : label}
    </Button>
  );
}

export function ResultResponseContent({ result }: ResultResponseContentProps) {
  const [tab, setTab] = useState<ResultTab>("response");

  const cliCommand = useMemo(() => buildCustomerCliCommand(result), [result]);
  const nodeSnippet = useMemo(() => buildCustomerNodeSnippet(result), [result]);
  const rawJson = useMemo(
    () => JSON.stringify(result.rawStripeResponse, null, 2),
    [result.rawStripeResponse],
  );

  const isConfirmedSuccess =
    result.mode === "payment_method" || result.status === "succeeded";

  return (
    <div className="space-y-4">
      {/* Primary IDs + summary badges */}
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          variant={isConfirmedSuccess ? "success" : "warning"}
          className="gap-1.5"
        >
          {isConfirmedSuccess ? (
            <CheckCircle2 className="size-3" aria-hidden="true" />
          ) : (
            <AlertTriangle className="size-3" aria-hidden="true" />
          )}
          {result.mode === "payment_method"
            ? "PaymentMethod Created"
            : `SetupIntent: ${result.status}`}
        </Badge>

        <Badge variant="outline" className="font-mono text-[10px]">
          livemode: {String(result.livemode)}
        </Badge>

        {result.card && (
          <Badge variant="secondary" className="gap-1.5 font-mono text-[10px]">
            <CreditCard className="size-3" aria-hidden="true" />
            {result.card.brand.toUpperCase()} ···· {result.card.last4} (
            {String(result.card.expMonth).padStart(2, "0")}/{result.card.expYear})
          </Badge>
        )}
      </div>

      {/* Copyable Stripe IDs */}
      <div className="grid gap-2.5 sm:grid-cols-2">
        {result.paymentMethodId && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-black/8 bg-black/[0.02] px-3.5 py-2.5 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#141414]/50 dark:text-white/50">
                PaymentMethod ID
              </p>
              <p className="truncate font-mono text-xs font-semibold text-[#141414] dark:text-white">
                {result.paymentMethodId}
              </p>
            </div>
            <CopyButton value={result.paymentMethodId} label="Copy ID" />
          </div>
        )}

        {result.setupIntentId && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-black/8 bg-black/[0.02] px-3.5 py-2.5 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#141414]/50 dark:text-white/50">
                SetupIntent ID
              </p>
              <p className="truncate font-mono text-xs font-semibold text-[#141414] dark:text-white">
                {result.setupIntentId}
              </p>
            </div>
            <CopyButton value={result.setupIntentId} label="Copy ID" />
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="space-y-2.5">
        <div
          role="tablist"
          aria-label="Stripe response and customer creation commands"
          className="flex flex-wrap gap-1.5 border-b border-black/8 pb-2.5 dark:border-white/10"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "response"}
            onClick={() => setTab("response")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
              tab === "response"
                ? "bg-[#1856FF] text-white"
                : "text-[#141414]/65 hover:bg-black/5 dark:text-white/65 dark:hover:bg-white/10",
            )}
          >
            <Code2 className="size-3.5" aria-hidden="true" />
            Actual Stripe Response
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === "cli"}
            onClick={() => setTab("cli")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
              tab === "cli"
                ? "bg-[#1856FF] text-white"
                : "text-[#141414]/65 hover:bg-black/5 dark:text-white/65 dark:hover:bg-white/10",
            )}
          >
            <Terminal className="size-3.5" aria-hidden="true" />
            Create Customer (Stripe CLI)
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === "node"}
            onClick={() => setTab("node")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
              tab === "node"
                ? "bg-[#1856FF] text-white"
                : "text-[#141414]/65 hover:bg-black/5 dark:text-white/65 dark:hover:bg-white/10",
            )}
          >
            <Code2 className="size-3.5" aria-hidden="true" />
            Create Customer (Node.js)
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-[#141414]/60 dark:text-white/60">
              {tab === "response"
                ? "Raw response returned directly by Stripe.js (no secret fields included)."
                : tab === "cli"
                  ? "Run in your own terminal to create cus_... and attach this PaymentMethod safely:"
                  : "Run in your own trusted backend server using process.env.STRIPE_SECRET_KEY:"}
            </p>
            <CopyButton
              value={tab === "response" ? rawJson : tab === "cli" ? cliCommand : nodeSnippet}
              label={
                tab === "response"
                  ? "Copy JSON"
                  : tab === "cli"
                    ? "Copy CLI"
                    : "Copy Snippet"
              }
              variant="default"
            />
          </div>

          <pre className="max-h-72 overflow-auto rounded-xl border border-black/10 bg-[#0c0b10] p-4 font-mono text-[11px] leading-relaxed text-white/90 dark:border-white/10">
            {tab === "response" ? rawJson : tab === "cli" ? cliCommand : nodeSnippet}
          </pre>
        </div>
      </div>
    </div>
  );
}

interface ResultResponsePanelProps {
  latestResult: StripeOperationResult | null;
  modalResult: StripeOperationResult | null;
  onCloseModal: () => void;
}

export default function ResultResponsePanel({
  latestResult,
  modalResult,
  onCloseModal,
}: ResultResponsePanelProps) {
  return (
    <>
      {latestResult && (
        <Card className="overflow-hidden border-[#07CA6B]/30 dark:border-[#07CA6B]/25">
          <div className="h-0.5 w-full bg-linear-to-r from-transparent via-[#07CA6B]/70 to-transparent" />
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#07CA6B]/15 text-[#05914d] dark:text-[#8ef0c0]">
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                </div>
                <div>
                  <CardTitle className="text-base">
                    Confirmed Stripe Test Response
                  </CardTitle>
                  <p className="text-xs text-[#141414]/60 dark:text-white/60">
                    For {latestResult.customerProfile.name} ({latestResult.customerProfile.email})
                  </p>
                </div>
              </div>
              <span className="font-mono text-[11px] text-[#141414]/50 dark:text-white/45">
                {new Date(latestResult.createdAtIso).toLocaleTimeString()}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <ResultResponseContent result={latestResult} />
          </CardContent>
        </Card>
      )}

      <Dialog open={Boolean(modalResult)} onOpenChange={(open) => !open && onCloseModal()}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <CreditCard className="size-4 text-[#1856FF]" aria-hidden="true" />
              Session Record Details
            </DialogTitle>
            <DialogDescription>
              {modalResult
                ? `${modalResult.customerProfile.name} (${modalResult.customerProfile.email}) — temporary in-memory session record`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {modalResult && <ResultResponseContent result={modalResult} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
