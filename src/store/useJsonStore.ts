import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type {
  IndentOption,
  OutputTab,
  SortOrder,
  WorkbenchMode,
} from "@/components/mock/json-viewer/lib/types";

const MAX_PERSIST_RAW_CHARS = 250_000;
const MAX_RECENT_ITEMS = 5;
const MAX_RECENT_ITEM_CHARS = 64_000;

export interface RecentJsonSession {
  id: string;
  label: string;
  preview: string;
  sizeBytes: number;
  savedAt: number;
  raw: string;
}

const safeLocalStorage: StateStorage = {
  getItem: (name) => {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(name, value);
    } catch {
      // Ignore QuotaExceededError gracefully so large payloads never crash the UI
    }
  },
  removeItem: (name) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(name);
    } catch {
      // Ignore storage access errors
    }
  },
};

export interface JsonStore {
  hasHydrated: boolean;
  setHasHydrated: (hydrated: boolean) => void;

  // Live document state (rawInput persisted only when <= 250 KB)
  rawInput: string;
  fileName: string | null;
  fileSize: number | null;

  // Workbench & formatting preferences
  workbenchMode: WorkbenchMode;
  outputTab: OutputTab;
  indent: IndentOption;
  sortOrder: SortOrder;
  wrapLines: boolean;
  cardViewMode: "grid" | "list";
  pageSize: number;

  // Compare mode inputs (not persisted if oversized)
  compareLeft: string;
  compareRight: string;

  // Recent local snippets (capped at 5 small sessions)
  recentSessions: RecentJsonSession[];

  // Actions
  setRawInput: (input: string) => void;
  setFileInfo: (name: string | null, size: number | null) => void;
  setWorkbenchMode: (mode: WorkbenchMode) => void;
  setOutputTab: (tab: OutputTab) => void;
  setIndent: (indent: IndentOption) => void;
  setSortOrder: (order: SortOrder) => void;
  setWrapLines: (wrap: boolean) => void;
  setCardViewMode: (mode: "grid" | "list") => void;
  setPageSize: (size: number) => void;
  setCompareLeft: (raw: string) => void;
  setCompareRight: (raw: string) => void;
  saveRecentSession: (label: string, raw: string) => void;
  clearRecentSessions: () => void;
  clearAll: () => void;
}

export const useJsonStore = create<JsonStore>()(
  persist(
    (set) => ({
      hasHydrated: false,
      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),

      rawInput: "",
      fileName: null,
      fileSize: null,

      workbenchMode: "inspector",
      outputTab: "tree",
      indent: "2",
      sortOrder: "none",
      wrapLines: true,
      cardViewMode: "grid",
      pageSize: 12,

      compareLeft: "",
      compareRight: "",

      recentSessions: [],

      setRawInput: (input) => set({ rawInput: input }),
      setFileInfo: (name, size) => set({ fileName: name, fileSize: size }),
      setWorkbenchMode: (mode) => set({ workbenchMode: mode }),
      setOutputTab: (tab) => set({ outputTab: tab }),
      setIndent: (indent) => set({ indent }),
      setSortOrder: (order) => set({ sortOrder: order }),
      setWrapLines: (wrap) => set({ wrapLines: wrap }),
      setCardViewMode: (mode) => set({ cardViewMode: mode }),
      setPageSize: (size) => set({ pageSize: size }),
      setCompareLeft: (raw) => set({ compareLeft: raw }),
      setCompareRight: (raw) => set({ compareRight: raw }),

      saveRecentSession: (label, raw) =>
        set((state) => {
          const trimmed = raw.trim();
          if (!trimmed || raw.length > MAX_RECENT_ITEM_CHARS) return state;
          const existing = state.recentSessions.filter((s) => s.raw !== raw);
          const preview = trimmed.replace(/\s+/g, " ").slice(0, 80);
          const nextItem: RecentJsonSession = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            label,
            preview,
            sizeBytes: new Blob([raw]).size,
            savedAt: Date.now(),
            raw,
          };
          return {
            recentSessions: [nextItem, ...existing].slice(0, MAX_RECENT_ITEMS),
          };
        }),

      clearRecentSessions: () => set({ recentSessions: [] }),

      clearAll: () =>
        set({
          rawInput: "",
          fileName: null,
          fileSize: null,
        }),
    }),
    {
      name: "json-viewer-storage",
      version: 2,
      skipHydration: true,
      storage: createJSONStorage(() => safeLocalStorage),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
      migrate: (persistedState: unknown) => {
        if (!persistedState || typeof persistedState !== "object") {
          return {};
        }
        const old = persistedState as Record<string, unknown>;
        const rawInput =
          typeof old.rawInput === "string" &&
          old.rawInput.length <= MAX_PERSIST_RAW_CHARS
            ? old.rawInput
            : "";
        return {
          rawInput,
          fileName: typeof old.fileName === "string" ? old.fileName : null,
          fileSize: typeof old.fileSize === "number" ? old.fileSize : null,
          workbenchMode:
            old.workbenchMode === "compare" ? "compare" : "inspector",
          outputTab:
            old.outputTab === "formatted" ||
            old.outputTab === "cards" ||
            old.outputTab === "tools"
              ? old.outputTab
              : "tree",
          indent:
            old.indent === "4" || old.indent === "tab" ? old.indent : "2",
          sortOrder:
            old.sortOrder === "asc" || old.sortOrder === "desc"
              ? old.sortOrder
              : "none",
          wrapLines: typeof old.wrapLines === "boolean" ? old.wrapLines : true,
          cardViewMode: old.cardViewMode === "list" ? "list" : "grid",
          pageSize: typeof old.pageSize === "number" ? old.pageSize : 12,
          compareLeft:
            typeof old.compareLeft === "string" &&
            old.compareLeft.length <= MAX_PERSIST_RAW_CHARS
              ? old.compareLeft
              : "",
          compareRight:
            typeof old.compareRight === "string" &&
            old.compareRight.length <= MAX_PERSIST_RAW_CHARS
              ? old.compareRight
              : "",
          recentSessions: Array.isArray(old.recentSessions)
            ? old.recentSessions.slice(0, MAX_RECENT_ITEMS)
            : [],
        };
      },
      partialize: (state) => ({
        rawInput:
          state.rawInput.length <= MAX_PERSIST_RAW_CHARS ? state.rawInput : "",
        fileName:
          state.rawInput.length <= MAX_PERSIST_RAW_CHARS ? state.fileName : null,
        fileSize:
          state.rawInput.length <= MAX_PERSIST_RAW_CHARS ? state.fileSize : null,
        workbenchMode: state.workbenchMode,
        outputTab: state.outputTab,
        indent: state.indent,
        sortOrder: state.sortOrder,
        wrapLines: state.wrapLines,
        cardViewMode: state.cardViewMode,
        pageSize: state.pageSize,
        compareLeft:
          state.compareLeft.length <= MAX_PERSIST_RAW_CHARS
            ? state.compareLeft
            : "",
        compareRight:
          state.compareRight.length <= MAX_PERSIST_RAW_CHARS
            ? state.compareRight
            : "",
        recentSessions: state.recentSessions,
      }),
    },
  ),
);
