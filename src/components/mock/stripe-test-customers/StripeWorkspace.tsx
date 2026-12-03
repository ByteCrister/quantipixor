"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Elements } from "@stripe/react-stripe-js";
import type { Stripe } from "@stripe/stripe-js";
import { toast } from "@/store/toastStore";
import { useStripeStore } from "@/store/stripeStore";
import CustomerWorkbenchForm from "./CustomerWorkbenchForm";
import ResultResponsePanel from "./ResultResponsePanel";
import SessionHistoryPanel from "./SessionHistoryPanel";
import StripeCredentialPanel from "./StripeCredentialPanel";
import {
  initStripeBrowserClient,
  normalizeStripeError,
  retrieveBrowserSetupIntentStatus,
} from "./stripeClient";
import type { StripeOperationResult } from "../../../types/stripe-test-types";

/**
 * Isolated interactive Stripe Test Customers client workbench.
 * Keeps all credentials and session history strictly in browser memory
 * and communicates exclusively with Stripe.js / api.stripe.com.
 */
export default function StripeWorkspace() {
  const {
    publishableKey,
    setupIntentClientSecret,
    accountConfirmed,
    workflowMode,
    sessionHistory,
    setPublishableKey,
    setSetupIntentClientSecret,
    setAccountConfirmed,
    setWorkflowMode,
    addSessionRecord,
    removeSessionRecord,
    clearSessionHistory,
    resetAll,
  } = useStripeStore();

  const [loadedStripe, setLoadedStripe] = useState<{
    key: string;
    instance: Stripe;
  } | null>(null);
  const [isInitializingStripe, setIsInitializingStripe] = useState(false);
  const [stripeInitError, setStripeInitError] = useState<string | null>(null);
  const [isRetrievingStatus, setIsRetrievingStatus] = useState(false);
  const [latestResult, setLatestResult] = useState<StripeOperationResult | null>(null);
  const [modalResult, setModalResult] = useState<StripeOperationResult | null>(null);

  const connectSeqRef = useRef(0);

  const stripeInstance =
    publishableKey && loadedStripe?.key === publishableKey
      ? loadedStripe.instance
      : null;

  // Wipe temporary in-memory credentials and history if the page is hidden/unloaded.
  useEffect(() => {
    const handlePageHide = () => {
      useStripeStore.getState().resetAll();
    };
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, []);

  const handleConnectPublishableKey = useCallback(
    async (pk: string) => {
      const seq = ++connectSeqRef.current;
      setAccountConfirmed(false);
      setStripeInitError(null);
      setIsInitializingStripe(true);
      setPublishableKey(pk);

      toast({
        variant: "info",
        message: "Loading Stripe.js directly from js.stripe.com…",
      });

      try {
        const stripe = await initStripeBrowserClient(pk);
        if (connectSeqRef.current !== seq) return;
        setLoadedStripe({ key: pk, instance: stripe });
        toast({
          variant: "success",
          message: "Stripe.js ready in browser memory.",
        });
      } catch (err) {
        if (connectSeqRef.current !== seq) return;
        const normalized = normalizeStripeError(err, [pk]);
        setLoadedStripe(null);
        setPublishableKey(null);
        setStripeInitError(`${normalized.userMessage} ${normalized.hint}`);
        toast({ variant: "error", message: normalized.userMessage });
      } finally {
        if (connectSeqRef.current === seq) {
          setIsInitializingStripe(false);
        }
      }
    },
    [setAccountConfirmed, setPublishableKey],
  );

  const handleOperationSuccess = useCallback(
    (result: StripeOperationResult) => {
      setLatestResult(result);
      addSessionRecord(result);
    },
    [addSessionRecord],
  );

  const handleRetrieveSetupIntentStatus = useCallback(async () => {
    if (!stripeInstance || !setupIntentClientSecret) return;
    setIsRetrievingStatus(true);
    try {
      const setupIntent = await retrieveBrowserSetupIntentStatus(
        stripeInstance,
        setupIntentClientSecret,
      );
      const paymentMethodId =
        typeof setupIntent.payment_method === "string"
          ? setupIntent.payment_method
          : setupIntent.payment_method?.id ?? null;

      const retrievedRecord: StripeOperationResult = {
        recordId: `status_${Date.now()}`,
        createdAtIso: new Date().toISOString(),
        mode: "setup_intent",
        primaryId: setupIntent.id,
        paymentMethodId,
        setupIntentId: setupIntent.id,
        status: setupIntent.status,
        livemode: setupIntent.livemode,
        customerProfile: {
          name: "SetupIntent Status Check",
          email: "retrieved-from-stripe@example.com",
        },
        card: null,
        rawStripeResponse: setupIntent,
      };
      setLatestResult(retrievedRecord);
      toast({
        variant: "success",
        message: `SetupIntent ${setupIntent.id} status: ${setupIntent.status}`,
      });
    } catch (err) {
      const normalized = normalizeStripeError(err, [
        publishableKey,
        setupIntentClientSecret,
      ]);
      toast({ variant: "error", message: normalized.userMessage });
    } finally {
      setIsRetrievingStatus(false);
    }
  }, [publishableKey, setupIntentClientSecret, stripeInstance]);

  const handleResetAll = useCallback(() => {
    connectSeqRef.current += 1;
    setIsInitializingStripe(false);
    setLatestResult(null);
    setModalResult(null);
    setLoadedStripe(null);
    setStripeInitError(null);
    resetAll();
    toast({
      variant: "info",
      message: "Cleared temporary Stripe keys and session history from memory.",
    });
  }, [resetAll]);

  return (
    <section aria-label="Stripe Test Customer Workbench" className="space-y-6">
      <StripeCredentialPanel
        activePublishableKey={publishableKey}
        activeSetupIntentSecret={setupIntentClientSecret}
        workflowMode={workflowMode}
        accountConfirmed={accountConfirmed}
        isInitializingStripe={isInitializingStripe}
        stripeInitError={stripeInitError}
        isRetrievingStatus={isRetrievingStatus}
        onConnectPublishableKey={handleConnectPublishableKey}
        onChangeWorkflowMode={setWorkflowMode}
        onSaveSetupIntentSecret={setSetupIntentClientSecret}
        onToggleAccountConfirmed={setAccountConfirmed}
        onRetrieveSetupIntentStatus={handleRetrieveSetupIntentStatus}
        onResetAll={handleResetAll}
      />

      {stripeInstance && publishableKey && (
        <Elements key={publishableKey} stripe={stripeInstance}>
          <CustomerWorkbenchForm
            publishableKey={publishableKey}
            workflowMode={workflowMode}
            setupIntentClientSecret={setupIntentClientSecret}
            accountConfirmed={accountConfirmed}
            onSuccess={handleOperationSuccess}
          />
        </Elements>
      )}

      <ResultResponsePanel
        latestResult={latestResult}
        modalResult={modalResult}
        onCloseModal={() => setModalResult(null)}
      />

      <SessionHistoryPanel
        records={sessionHistory}
        onInspect={setModalResult}
        onRemove={removeSessionRecord}
        onClearAll={clearSessionHistory}
      />
    </section>
  );
}
