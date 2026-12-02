"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  Braces,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileJson,
  FolderTree,
  GitCompareArrows,
  History,
  LayoutGrid,
  Link2,
  Loader2,
  Maximize2,
  Minimize2,
  Trash2,
  Upload,
  Wrench,
} from "lucide-react";
import { useDebounce } from "use-debounce";
import { cn } from "@/lib/utils";
import { ResizeHandle } from "@/components/diagrams/ResizeHandle";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useJsonStore } from "@/store/useJsonStore";
import { toast } from "@/store/toastStore";
import { copyTextToClipboard, downloadTextFile } from "./lib/clipboard";
import {
  formatByteSize,
  formatJsonString,
  minifyJsonString,
} from "./lib/jsonParser";
import { SAMPLE_PRESETS } from "./lib/samples";
import type {
  JsonValue,
  OutputTab,
  SearchOptions,
  WorkbenchMode,
} from "./lib/types";
import { useJsonWorker } from "./workers/useJsonWorker";
import { JsonCodeEditor, type JsonCodeEditorHandle } from "./JsonCodeEditor";
import JsonTreeView from "./JsonTreeView";
import JsonFormattedView from "./JsonFormattedView";
import JsonCardsView from "./JsonCardsView";
import JsonStatsBar from "./JsonStatsBar";

const JsonToolsPanel = dynamic(() => import("./JsonToolsPanel"), {
  loading: () => (
    <div className="flex h-64 items-center justify-center text-xs text-[#141414]/55 dark:text-white/55">
      <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
      Loading JSON tools…
    </div>
  ),
});

const JsonCompareView = dynamic(() => import("./JsonCompareView"), {
  loading: () => (
    <div className="flex h-64 items-center justify-center text-xs text-[#141414]/55 dark:text-white/55">
      <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
      Loading structural diff workspace…
    </div>
  ),
});

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export default function JsonViewerWorkspace() {
  const {
    rawInput,
    setRawInput,
    fileName,
    setFileInfo,
    workbenchMode,
    setWorkbenchMode,
    outputTab,
    setOutputTab,
    indent,
    setIndent,
    sortOrder,
    setSortOrder,
    cardViewMode,
    setCardViewMode,
    pageSize,
    setPageSize,
    compareLeft,
    compareRight,
    setCompareLeft,
    setCompareRight,
    recentSessions,
    saveRecentSession,
    clearRecentSessions,
    clearAll,
  } = useJsonStore();

  const editorRef = useRef<JsonCodeEditorHandle>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const sampleMenuRef = useRef<HTMLDivElement>(null);
  const recentMenuRef = useRef<HTMLDivElement>(null);
  const dragCounterRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);

  const [leftPanePercent, setLeftPanePercent] = useState(44);
  const [mobilePane, setMobilePane] = useState<"editor" | "output">("editor");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [sampleMenuOpen, setSampleMenuOpen] = useState(false);
  const [recentMenuOpen, setRecentMenuOpen] = useState(false);
  const [urlDialogOpen, setUrlDialogOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [urlLoading, setUrlLoading] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [copiedTop, setCopiedTop] = useState(false);
  const [treeSessionKey, setTreeSessionKey] = useState(0);

  const [searchOptions, setSearchOptions] = useState<SearchOptions>({
    query: "",
    matchCase: false,
    useRegex: false,
    scope: "all",
  });
  const [debouncedSearch] = useDebounce(searchOptions, 180);

  const {
    parsed,
    isParsing,
    runParse,
    searchMatches,
    searchError,
    isSearching,
    runSearch,
  } = useJsonWorker();

  // Hydrate persisted store after mount to prevent SSR mismatch
  useEffect(() => {
    void useJsonStore.persist.rehydrate();
  }, []);

  // Debounced parsing off the main thread
  const parseDelay = rawInput.length > 250_000 ? 320 : rawInput.trim() ? 180 : 0;
  const [debouncedRaw] = useDebounce(rawInput, parseDelay);

  useEffect(() => {
    runParse(debouncedRaw);
  }, [debouncedRaw, runParse]);

  // Trigger tree search when query, data, or sort order updates
  const hasValidData = parsed.status === "valid";
  useEffect(() => {
    runSearch(
      parsed.data,
      hasValidData,
      rawInput.length,
      debouncedSearch,
      sortOrder,
    );
  }, [parsed.data, hasValidData, rawInput.length, debouncedSearch, sortOrder, runSearch]);

  // Close menus on outside click or Escape
  useEffect(() => {
    if (!sampleMenuOpen && !recentMenuOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (
        sampleMenuOpen &&
        !sampleMenuRef.current?.contains(e.target as Node)
      ) {
        setSampleMenuOpen(false);
      }
      if (
        recentMenuOpen &&
        !recentMenuRef.current?.contains(e.target as Node)
      ) {
        setRecentMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSampleMenuOpen(false);
        setRecentMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [sampleMenuOpen, recentMenuOpen]);

  // Fullscreen Escape, body overflow, & Lenis scroll-lock handling
  useEffect(() => {
    if (!isFullscreen) return;
    const html = document.documentElement;
    const prevOverflow = document.body.style.overflow;
    html.dataset.scrollLocked = "true";
    window.dispatchEvent(new CustomEvent("qx:scroll-lock", { detail: { locked: true } }));
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      delete html.dataset.scrollLocked;
      window.dispatchEvent(new CustomEvent("qx:scroll-lock", { detail: { locked: false } }));
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [isFullscreen]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const loadNewDocument = useCallback(
    (
      nextRaw: string,
      meta: { name: string | null; size: number | null; saveRecent?: boolean },
    ) => {
      setRawInput(nextRaw);
      setFileInfo(meta.name, meta.size);
      setTreeSessionKey((k) => k + 1);
      setMobilePane("output");
      if (meta.saveRecent) {
        saveRecentSession(meta.name ?? "Snippet", nextRaw);
      }
    },
    [setRawInput, setFileInfo, saveRecentSession],
  );

  const handleFileObject = useCallback(
    async (file: File) => {
      if (file.size > MAX_FILE_SIZE_BYTES) {
        toast({
          variant: "error",
          title: "File too large",
          message: `Maximum supported file size is ${MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB (selected file is ${formatByteSize(file.size)}).`,
        });
        return;
      }
      try {
        const text = await file.text();
        loadNewDocument(text, {
          name: file.name,
          size: file.size,
          saveRecent: true,
        });
        toast({
          variant: "success",
          message: `Loaded ${file.name} (${formatByteSize(file.size)}).`,
        });
      } catch {
        toast({ variant: "error", message: "Could not read selected file." });
      }
    },
    [loadNewDocument],
  );

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void handleFileObject(file);
  };

  // Drag-and-drop handlers across workspace
  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    dragCounterRef.current++;
    setIsDraggingFile(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFileObject(file);
    }
  };

  const handleFormat = useCallback(() => {
    if (!hasValidData) return;
    const formatted = formatJsonString(parsed.data as JsonValue, indent);
    setRawInput(formatted);
    toast({ variant: "success", message: "Formatted JSON." });
  }, [hasValidData, parsed.data, indent, setRawInput]);

  const handleMinify = useCallback(() => {
    if (!hasValidData) return;
    const minified = minifyJsonString(parsed.data as JsonValue);
    setRawInput(minified);
    toast({ variant: "success", message: "Minified JSON." });
  }, [hasValidData, parsed.data, setRawInput]);

  const handleApplySortToEditor = useCallback(
    (order: "asc" | "desc") => {
      if (!hasValidData) return;
      const sortedText = formatJsonString(
        parsed.data as JsonValue,
        indent,
        order,
      );
      setRawInput(sortedText);
      setSortOrder("none");
      toast({
        variant: "success",
        message: `Applied ${order === "asc" ? "A → Z" : "Z → A"} key sort to editor.`,
      });
    },
    [hasValidData, parsed.data, indent, setRawInput, setSortOrder],
  );

  const handleCopyOutput = async () => {
    if (!hasValidData) return;
    const text = formatJsonString(parsed.data as JsonValue, indent, sortOrder);
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedTop(true);
      saveRecentSession(fileName ?? "Formatted JSON", rawInput);
      toast({ variant: "success", message: "Copied formatted JSON." });
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedTop(false), 1800);
    } else {
      toast({ variant: "error", message: "Could not copy to clipboard." });
    }
  };

  const handleDownloadOutput = () => {
    if (!hasValidData) return;
    const text = formatJsonString(parsed.data as JsonValue, indent, sortOrder);
    const targetName = fileName ?? "quantipixor-data.json";
    downloadTextFile(text, targetName);
    toast({ variant: "success", message: `Downloaded ${targetName}.` });
  };

  const handleClear = () => {
    clearAll();
    setTreeSessionKey((k) => k + 1);
    setSearchOptions((prev) => ({ ...prev, query: "" }));
    editorRef.current?.focus();
  };

  const handleLoadUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = urlInput.trim();
    if (!target) return;
    setUrlError(null);

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(target);
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        throw new Error("Only http:// or https:// URLs are supported.");
      }
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : "Enter a valid URL.");
      return;
    }

    setUrlLoading(true);
    try {
      const res = await fetch(parsedUrl.toString(), {
        headers: { Accept: "application/json, text/plain;q=0.9, */*;q=0.8" },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      const text = await res.text();
      if (text.length > MAX_FILE_SIZE_BYTES) {
        throw new Error("Remote response exceeds 10 MB limit.");
      }
      const nameFromUrl =
        parsedUrl.pathname.split("/").filter(Boolean).pop() ?? "remote.json";
      loadNewDocument(text, {
        name: nameFromUrl.endsWith(".json") ? nameFromUrl : `${nameFromUrl}.json`,
        size: new Blob([text]).size,
        saveRecent: true,
      });
      setUrlDialogOpen(false);
      setUrlInput("");
      toast({ variant: "success", message: `Loaded JSON from ${parsedUrl.hostname}.` });
    } catch (err) {
      setUrlError(
        err instanceof Error
          ? `${err.message}. Note: remote URLs must allow browser CORS access.`
          : "Could not fetch URL (CORS or network error).",
      );
    } finally {
      setUrlLoading(false);
    }
  };

  const handleSplitResize = useCallback((deltaPx: number) => {
    const container = splitContainerRef.current;
    if (!container) return;
    const width = container.clientWidth;
    if (width <= 0) return;
    const deltaPct = (deltaPx / width) * 100;
    setLeftPanePercent((prev) => Math.max(24, Math.min(72, prev + deltaPct)));
  }, []);

  const handleJumpToError = useCallback((line: number, column: number) => {
    setMobilePane("editor");
    requestAnimationFrame(() => {
      editorRef.current?.scrollToLine(line, column);
    });
  }, []);

  const handleOutputTabKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const order: OutputTab[] = ["tree", "formatted", "cards", "tools"];
      const currentIdx = order.indexOf(outputTab);
      if (currentIdx === -1) return;
      let nextIdx: number | null = null;
      if (e.key === "ArrowRight") nextIdx = (currentIdx + 1) % order.length;
      else if (e.key === "ArrowLeft")
        nextIdx = (currentIdx - 1 + order.length) % order.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = order.length - 1;
      if (nextIdx === null) return;
      e.preventDefault();
      const nextTab = order[nextIdx]!;
      setOutputTab(nextTab);
      const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]');
      buttons[nextIdx]?.focus();
    },
    [outputTab, setOutputTab],
  );

  const outputTabs: Array<{
    id: OutputTab;
    label: string;
    icon: typeof FolderTree;
  }> = useMemo(
    () => [
      { id: "tree", label: "Tree View", icon: FolderTree },
      { id: "formatted", label: "Formatted", icon: FileCode2 },
      { id: "cards", label: "Cards", icon: LayoutGrid },
      { id: "tools", label: "Query & Convert", icon: Wrench },
    ],
    [],
  );

  return (
    <section
      aria-label="JSON Viewer and Formatter Workbench"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        "relative flex flex-col overflow-hidden border border-black/10 bg-[var(--surface)] shadow-[0_20px_60px_-20px_rgba(24,86,255,0.16)] dark:border-white/12 dark:bg-[#12111b] dark:shadow-[0_24px_64px_-16px_rgba(0,0,0,0.65)]",
        isFullscreen
          ? "fixed inset-0 z-50 h-dvh rounded-none"
          : "rounded-3xl",
      )}
    >
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.txt,application/json"
        onChange={handleFileInput}
        className="sr-only"
      />

      {/* Global Drag & Drop Overlay */}
      {isDraggingFile && (
        <div className="pointer-events-none absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#1856FF]/12 backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-[#1856FF] bg-[var(--surface)] px-8 py-6 text-center shadow-2xl">
            <Upload
              className="mx-auto size-10 text-[#1856FF]"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-bold text-[#141414] dark:text-white">
              Drop JSON file to inspect
            </p>
            <p className="mt-0.5 text-xs text-[#141414]/60 dark:text-white/60">
              100% browser-local · up to 10 MB
            </p>
          </div>
        </div>
      )}

      {/* ── Top Workbench Bar ── */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/8 bg-black/[0.025] px-3.5 py-2.5 dark:border-white/10 dark:bg-white/[0.025]">
        {/* Mode Switcher: Inspector vs Compare */}
        <div className="flex items-center gap-2">
          <div
            role="tablist"
            aria-label="Workbench mode"
            className="flex items-center gap-1 rounded-xl border border-black/10 bg-[var(--surface)] p-0.5 dark:border-white/12 dark:bg-white/5"
          >
            {(
              [
                { id: "inspector", label: "Inspector", icon: Braces },
                { id: "compare", label: "Compare Diff", icon: GitCompareArrows },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={workbenchMode === id}
                onClick={() => setWorkbenchMode(id as WorkbenchMode)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-semibold transition-colors",
                  workbenchMode === id
                    ? "bg-[#1856FF] text-white shadow-sm"
                    : "text-[#141414]/70 hover:text-[#141414] dark:text-white/70 dark:hover:text-white",
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Right Workbench Actions */}
        <div
          role="toolbar"
          aria-label="Document input and export actions"
          className="flex flex-wrap items-center gap-1.5"
        >
          {/* Sample Presets Dropdown */}
          <div ref={sampleMenuRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={sampleMenuOpen}
              onClick={() => {
                setSampleMenuOpen((o) => !o);
                setRecentMenuOpen(false);
              }}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-xl border border-black/10 bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[#141414]/85 transition-colors hover:border-[#1856FF]/40 hover:text-[#1856FF] dark:border-white/12 dark:bg-white/5 dark:text-white/85"
            >
              <FileJson className="size-3.5 text-[#1856FF]" aria-hidden="true" />
              <span>Sample</span>
              <ChevronDown className="size-3" aria-hidden="true" />
            </button>

            {sampleMenuOpen && (
              <div
                role="menu"
                aria-label="Sample JSON presets"
                className="absolute right-0 top-full z-40 mt-1.5 w-72 rounded-2xl border border-black/10 bg-[var(--surface)] p-1.5 shadow-2xl backdrop-blur-xl dark:border-white/15 dark:bg-[#171624]"
              >
                {SAMPLE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      loadNewDocument(preset.json, {
                        name: `${preset.id}.json`,
                        size: new Blob([preset.json]).size,
                      });
                      setWorkbenchMode("inspector");
                      setSampleMenuOpen(false);
                      toast({
                        variant: "success",
                        message: `Loaded "${preset.label}" sample.`,
                      });
                    }}
                    className="flex w-full flex-col items-start rounded-xl px-3 py-2 text-left transition-colors hover:bg-[#1856FF]/10"
                  >
                    <span className="text-xs font-semibold text-[#141414] dark:text-white">
                      {preset.label}
                    </span>
                    <span className="mt-0.5 text-[11px] text-[#141414]/60 dark:text-white/55">
                      {preset.description}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Upload File */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-xl border border-black/10 bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[#141414]/85 transition-colors hover:border-[#1856FF]/40 hover:text-[#1856FF] dark:border-white/12 dark:bg-white/5 dark:text-white/85"
          >
            <Upload className="size-3.5" aria-hidden="true" />
            <span>Upload</span>
          </button>

          {/* Load from URL */}
          <button
            type="button"
            onClick={() => {
              setUrlError(null);
              setUrlDialogOpen(true);
            }}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-xl border border-black/10 bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[#141414]/85 transition-colors hover:border-[#1856FF]/40 hover:text-[#1856FF] dark:border-white/12 dark:bg-white/5 dark:text-white/85"
          >
            <Link2 className="size-3.5" aria-hidden="true" />
            <span>URL</span>
          </button>

          {/* Recent Local Sessions */}
          {recentSessions.length > 0 && (
            <div ref={recentMenuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={recentMenuOpen}
                onClick={() => {
                  setRecentMenuOpen((o) => !o);
                  setSampleMenuOpen(false);
                }}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-xl border border-black/10 bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[#141414]/85 transition-colors hover:border-[#1856FF]/40 hover:text-[#1856FF] dark:border-white/12 dark:bg-white/5 dark:text-white/85"
              >
                <History className="size-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Recent</span>
              </button>

              {recentMenuOpen && (
                <div
                  role="menu"
                  aria-label="Recent local JSON sessions"
                  className="absolute right-0 top-full z-40 mt-1.5 w-72 rounded-2xl border border-black/10 bg-[var(--surface)] p-1.5 shadow-2xl backdrop-blur-xl dark:border-white/15 dark:bg-[#171624]"
                >
                  <div className="flex items-center justify-between px-2.5 py-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#141414]/50 dark:text-white/50">
                      Recent Browser Drafts
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearRecentSessions();
                        setRecentMenuOpen(false);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-[#EA2143] hover:underline"
                    >
                      <Trash2 className="size-3" aria-hidden="true" />
                      Clear
                    </button>
                  </div>
                  {recentSessions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        loadNewDocument(item.raw, {
                          name: item.label,
                          size: item.sizeBytes,
                        });
                        setWorkbenchMode("inspector");
                        setRecentMenuOpen(false);
                      }}
                      className="flex w-full flex-col items-start rounded-xl px-2.5 py-2 text-left hover:bg-[#1856FF]/10"
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-[#141414] dark:text-white">
                          {item.label}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-[#141414]/50 dark:text-white/50">
                          {formatByteSize(item.sizeBytes)}
                        </span>
                      </div>
                      <span className="mt-0.5 w-full truncate font-mono text-[10px] text-[#141414]/55 dark:text-white/50">
                        {item.preview}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {workbenchMode === "inspector" && (
            <>
              <span
                role="separator"
                aria-orientation="vertical"
                className="mx-0.5 hidden h-5 w-px bg-black/10 sm:inline-block dark:bg-white/10"
              />
              <button
                type="button"
                disabled={!hasValidData}
                onClick={() => void handleCopyOutput()}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-xl border border-black/10 bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[#141414]/85 transition-colors hover:border-[#1856FF]/40 hover:text-[#1856FF] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/12 dark:bg-white/5 dark:text-white/85"
              >
                {copiedTop ? (
                  <Check className="size-3.5 text-[#07CA6B]" aria-hidden="true" />
                ) : (
                  <Copy className="size-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">Copy JSON</span>
              </button>
              <button
                type="button"
                disabled={!hasValidData}
                onClick={handleDownloadOutput}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-xl bg-[#1856FF] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0E4ADB] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Download className="size-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Download</span>
              </button>
            </>
          )}

          <button
            type="button"
            aria-pressed={isFullscreen}
            onClick={() => setIsFullscreen((f) => !f)}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            title={isFullscreen ? "Exit fullscreen (Esc)" : "Fullscreen workbench"}
            className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-xl border border-black/10 bg-[var(--surface)] p-1.5 text-[#141414]/75 transition-colors hover:border-[#1856FF]/40 hover:text-[#1856FF] dark:border-white/12 dark:bg-white/5 dark:text-white/75"
          >
            {isFullscreen ? (
              <Minimize2 className="size-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* ── Main Content Area ── */}
      {workbenchMode === "compare" ? (
        <div
          data-lenis-prevent
          className={cn(
            "min-h-0 flex-1 overflow-y-auto overscroll-contain",
            !isFullscreen && "min-h-[560px]",
          )}
        >
          <JsonCompareView
            leftRaw={compareLeft}
            rightRaw={compareRight}
            onLeftChange={setCompareLeft}
            onRightChange={setCompareRight}
            indent={indent}
            currentMainRaw={rawInput}
          />
        </div>
      ) : (
        <>
          {/* Mobile Input/Output Switcher */}
          <div className="flex border-b border-black/8 bg-black/[0.02] p-1.5 lg:hidden dark:border-white/10 dark:bg-white/[0.02]">
            {(
              [
                { id: "editor", label: "JSON Input", icon: Code2 },
                { id: "output", label: "Viewer & Tools", icon: FolderTree },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setMobilePane(id)}
                className={cn(
                  "flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors",
                  mobilePane === id
                    ? "bg-[#1856FF] text-white"
                    : "text-[#141414]/70 dark:text-white/70",
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>

          {/* Desktop Split Workbench / Mobile Active Pane */}
          <div
            ref={splitContainerRef}
            className={cn(
              "flex min-h-0 flex-1 flex-col lg:flex-row",
              isFullscreen ? "h-full" : "h-[620px] min-h-[520px] max-h-[78vh]",
            )}
          >
            {/* Left Pane: Code Editor */}
            <div
              data-lenis-prevent
              className={cn(
                "min-h-0 min-w-0 flex-1 lg:flex-none",
                mobilePane === "editor" ? "flex flex-col" : "hidden lg:flex lg:flex-col",
              )}
              style={{ flexBasis: `${leftPanePercent}%` }}
            >
              <JsonCodeEditor
                ref={editorRef}
                value={rawInput}
                onChange={setRawInput}
                indent={indent}
                error={parsed.status === "error" ? parsed.error : null}
                hasValidData={hasValidData}
                canFormat={hasValidData}
                onFormat={handleFormat}
                onMinify={handleMinify}
                onClear={handleClear}
                onLoadSample={() => {
                  const preset = SAMPLE_PRESETS[0]!;
                  loadNewDocument(preset.json, {
                    name: `${preset.id}.json`,
                    size: new Blob([preset.json]).size,
                  });
                }}
                onTriggerUpload={() => fileInputRef.current?.click()}
                onOpenUrlDialog={() => setUrlDialogOpen(true)}
                onIndentChange={setIndent}
                fileName={fileName}
              />
            </div>

            {/* Resizable Divider */}
            <ResizeHandle
              onResize={handleSplitResize}
              valueNow={Math.round(leftPanePercent)}
              valueMin={24}
              valueMax={72}
              label="Resize JSON editor and viewer panes"
              className="hidden lg:flex"
            />

            {/* Right Pane: Structured Viewer / Output */}
            <div
              data-lenis-prevent
              className={cn(
                "min-h-0 min-w-0 flex-1 flex-col overflow-hidden border-t border-black/8 lg:border-t-0 dark:border-white/10",
                mobilePane === "output" ? "flex" : "hidden lg:flex",
              )}
            >
              {/* Output Sub-Tabs */}
              <div
                role="tablist"
                aria-label="JSON output visualization modes"
                onKeyDown={handleOutputTabKeyDown}
                className="flex items-center gap-1 overflow-x-auto border-b border-black/8 bg-black/[0.02] px-3 py-1.5 dark:border-white/10 dark:bg-white/[0.02]"
              >
                {outputTabs.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    tabIndex={outputTab === id ? 0 : -1}
                    aria-selected={outputTab === id}
                    onClick={() => setOutputTab(id)}
                    className={cn(
                      "relative inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                      outputTab === id
                        ? "bg-[var(--surface)] text-[#1856FF] shadow-sm ring-1 ring-[#1856FF]/25 dark:bg-[#1856FF]/18 dark:text-[#7ab0ff]"
                        : "text-[#141414]/65 hover:bg-black/5 hover:text-[#141414] dark:text-white/65 dark:hover:bg-white/8 dark:hover:text-white",
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {/* Output Body */}
              <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
                {parsed.status === "valid" ? (
                  <>
                    {outputTab === "tree" && (
                      <JsonTreeView
                        key={treeSessionKey}
                        data={parsed.data as JsonValue}
                        indent={indent}
                        sortOrder={sortOrder}
                        onSortOrderChange={setSortOrder}
                        onApplySortToEditor={handleApplySortToEditor}
                        duplicateWarnings={parsed.duplicateWarnings}
                        searchOptions={searchOptions}
                        onSearchOptionsChange={setSearchOptions}
                        searchMatches={searchMatches}
                        searchError={searchError}
                        isSearching={isSearching}
                      />
                    )}
                    {outputTab === "formatted" && (
                      <JsonFormattedView
                        data={parsed.data as JsonValue}
                        indent={indent}
                        sortOrder={sortOrder}
                        fileName={fileName}
                      />
                    )}
                    {outputTab === "cards" && (
                      <JsonCardsView
                        data={parsed.data as JsonValue}
                        indent={indent}
                        sortOrder={sortOrder}
                        viewMode={cardViewMode}
                        onViewModeChange={setCardViewMode}
                        pageSize={pageSize}
                        onPageSizeChange={setPageSize}
                      />
                    )}
                    {outputTab === "tools" && (
                      <JsonToolsPanel
                        data={parsed.data as JsonValue}
                        indent={indent}
                        fileName={fileName}
                      />
                    )}
                  </>
                ) : parsed.status === "error" && parsed.error ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
                    <div className="flex size-14 items-center justify-center rounded-2xl bg-[#EA2143]/12 text-[#EA2143]">
                      <AlertCircle className="size-7" aria-hidden="true" />
                    </div>
                    <div className="max-w-md">
                      <h2 className="text-base font-bold text-[#141414] dark:text-white">
                        Unable to Parse JSON
                      </h2>
                      <p className="mt-1 text-xs text-[#141414]/70 dark:text-white/65">
                        Syntax error at{" "}
                        <strong>
                          Line {parsed.error.line}, Column {parsed.error.column}
                        </strong>
                        : {parsed.error.message}
                      </p>
                      {parsed.error.snippet && (
                        <pre className="mt-3 overflow-x-auto rounded-xl border border-[#EA2143]/25 bg-[#EA2143]/6 p-3 text-left font-mono text-xs text-[#141414] dark:bg-black/40 dark:text-white/90">
                          <code>
                            {parsed.error.snippet}
                            {"\n"}
                            {" ".repeat(
                              Math.max(0, parsed.error.pointerColumn - 1),
                            )}
                            ^
                          </code>
                        </pre>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          handleJumpToError(
                            parsed.error!.line,
                            parsed.error!.column,
                          )
                        }
                        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#1856FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E4ADB]"
                      >
                        Jump to Line {parsed.error.line}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
                    <div className="flex size-16 items-center justify-center rounded-2xl border border-[#1856FF]/20 bg-[#1856FF]/8 text-[#1856FF]">
                      <FileJson className="size-8" aria-hidden="true" />
                    </div>
                    <div className="max-w-md">
                      <h2 className="text-base font-bold text-[#141414] dark:text-white">
                        Interactive JSON Tree &amp; Inspector
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#141414]/65 dark:text-white/60">
                        Paste raw JSON in the editor, drop a <code>.json</code>{" "}
                        file anywhere here, fetch a CORS-enabled API URL, or try
                        one of the sample payloads below.
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-2">
                      {SAMPLE_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            loadNewDocument(preset.json, {
                              name: `${preset.id}.json`,
                              size: new Blob([preset.json]).size,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#1856FF]/25 bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[#1856FF] transition-colors hover:bg-[#1856FF]/10 dark:text-[#7ab0ff]"
                        >
                          <FileJson className="size-3" aria-hidden="true" />
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap justify-center gap-3 text-[11px] text-[#141414]/50 dark:text-white/45">
                      <span>
                        <kbd className="rounded border border-black/15 px-1.5 py-0.5 font-mono dark:border-white/15">
                          Ctrl+Shift+F
                        </kbd>{" "}
                        Format
                      </span>
                      <span>
                        <kbd className="rounded border border-black/15 px-1.5 py-0.5 font-mono dark:border-white/15">
                          Ctrl+Shift+M
                        </kbd>{" "}
                        Minify
                      </span>
                      <span>
                        <kbd className="rounded border border-black/15 px-1.5 py-0.5 font-mono dark:border-white/15">
                          Ctrl+G
                        </kbd>{" "}
                        Go to line
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Statistics & Validation Bar */}
          <JsonStatsBar
            parsed={parsed}
            isParsing={isParsing}
            onJumpToError={handleJumpToError}
          />
        </>
      )}

      {/* Load from URL Dialog */}
      <Dialog open={urlDialogOpen} onOpenChange={setUrlDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Load JSON from URL</DialogTitle>
            <DialogDescription>
              Fetch a public JSON endpoint directly from your browser. The target
              server must enable CORS headers.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleLoadUrl} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="json-url-input"
                className="text-xs font-semibold text-[#141414]/80 dark:text-white/80"
              >
                Endpoint URL
              </label>
              <input
                id="json-url-input"
                type="url"
                required
                autoFocus
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://api.github.com/repos/vercel/next.js"
                className="h-10 rounded-xl border border-black/15 bg-[var(--surface)] px-3 font-mono text-xs text-[#141414] outline-none focus-visible:border-[#1856FF] focus-visible:ring-2 focus-visible:ring-[#1856FF]/30 dark:border-white/15 dark:bg-white/5 dark:text-white"
              />
            </div>

            {urlError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#EA2143]/30 bg-[#EA2143]/10 p-2.5 text-xs text-[#b91c1c] dark:text-[#fda4af]"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{urlError}</span>
              </div>
            )}

            <DialogFooter className="gap-2">
              <button
                type="button"
                onClick={() => setUrlDialogOpen(false)}
                className="rounded-full border border-black/12 px-4 py-2 text-xs font-semibold text-[#141414]/75 hover:bg-black/5 dark:border-white/15 dark:text-white/75"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={urlLoading}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1856FF] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0E4ADB] disabled:opacity-50"
              >
                {urlLoading && (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                )}
                {urlLoading ? "Fetching…" : "Load JSON"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
