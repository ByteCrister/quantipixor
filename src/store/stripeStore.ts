import { create } from "zustand";
import type {
  StripeOperationResult,
  StripeWorkflowMode,
} from "@/types/stripe-test-types";

const MAX_SESSION_HISTORY = 25;

interface StripeSessionStore {
  /** Test-mode Stripe publishable key (`pk_test_...`), held strictly in memory. */
  publishableKey: string | null;
  /** Optional single-session SetupIntent client secret (`seti_..._secret_...`), held in memory. */
  setupIntentClientSecret: string | null;
  /** Explicit user confirmation that the active test key belongs to their intended test account. */
  accountConfirmed: boolean;
  /** Selected browser-safe Stripe operation mode. */
  workflowMode: StripeWorkflowMode;
  /** In-memory temporary history for the current browser tab session only. */
  sessionHistory: StripeOperationResult[];

  setPublishableKey: (key: string | null) => void;
  setSetupIntentClientSecret: (secret: string | null) => void;
  setAccountConfirmed: (confirmed: boolean) => void;
  setWorkflowMode: (mode: StripeWorkflowMode) => void;
  addSessionRecord: (record: StripeOperationResult) => void;
  removeSessionRecord: (recordId: string) => void;
  clearSessionHistory: () => void;
  clearCredentials: () => void;
  resetAll: () => void;
}

/**
 * Purely in-memory Zustand store (no persist middleware, no localStorage,
 * no sessionStorage, no cookies, no IndexedDB). Data is discarded when
 * cleared by the user or when the page/tab unloads.
 */
export const useStripeStore = create<StripeSessionStore>()((set) => ({
  publishableKey: null,
  setupIntentClientSecret: null,
  accountConfirmed: false,
  workflowMode: "payment_method",
  sessionHistory: [],

  setPublishableKey: (key) => set({ publishableKey: key }),
  setSetupIntentClientSecret: (secret) => set({ setupIntentClientSecret: secret }),
  setAccountConfirmed: (confirmed) => set({ accountConfirmed: confirmed }),
  setWorkflowMode: (mode) => set({ workflowMode: mode }),

  addSessionRecord: (record) =>
    set((state) => ({
      sessionHistory: [record, ...state.sessionHistory].slice(0, MAX_SESSION_HISTORY),
    })),

  removeSessionRecord: (recordId) =>
    set((state) => ({
      sessionHistory: state.sessionHistory.filter((item) => item.recordId !== recordId),
    })),

  clearSessionHistory: () => set({ sessionHistory: [] }),

  clearCredentials: () =>
    set({
      publishableKey: null,
      setupIntentClientSecret: null,
      accountConfirmed: false,
    }),

  resetAll: () =>
    set({
      publishableKey: null,
      setupIntentClientSecret: null,
      accountConfirmed: false,
      workflowMode: "payment_method",
      sessionHistory: [],
    }),
}));
