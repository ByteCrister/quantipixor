"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  LayoutGrid,
  List,
  Search,
  X,
} from "lucide-react";
import { useDebounce } from "use-debounce";
import { cn } from "@/lib/utils";
import { copyTextToClipboard } from "./lib/clipboard";
import { getIndentUnit, sortJsonKeys } from "./lib/jsonParser";
import type { IndentOption, JsonObject, JsonValue, SortOrder } from "./lib/types";
import PaginationBar from "./PaginationBar";
import { toast } from "@/store/toastStore";

interface JsonCardsViewProps {
  data: JsonValue;
  indent: IndentOption;
  sortOrder: SortOrder;
  viewMode: "grid" | "list";
  onViewModeChange: (mode: "grid" | "list") => void;
  pageSize: number;
  onPageSizeChange: (size: number) => void;
}

interface CardEntry {
  originalIndex: number;
  record: JsonObject;
}

function entryMatchesQuery(value: JsonValue, needle: string): boolean {
  const stack: JsonValue[] = [value];
  let steps = 0;
  while (stack.length > 0 && steps < 10_000) {
    steps++;
    const cur = stack.pop()!;
    if (cur === null) {
      if ("null".includes(needle)) return true;
    } else if (typeof cur === "string") {
      if (cur.toLowerCase().includes(needle)) return true;
    } else if (typeof cur === "number" || typeof cur === "boolean") {
      if (String(cur).toLowerCase().includes(needle)) return true;
    } else if (Array.isArray(cur)) {
      for (let i = cur.length - 1; i >= 0; i--) stack.push(cur[i]!);
    } else {
      for (const [k, v] of Object.entries(cur)) {
        if (k.toLowerCase().includes(needle)) return true;
        stack.push(v);
      }
    }
  }
  return false;
}

const NestedValue = memo(function NestedValue({
  value,
  depth = 0,
  copyId,
  copiedKey,
  onCopy,
  indentUnit,
}: {
  value: JsonValue;
  depth?: number;
  copyId: string;
  copiedKey: string | null;
  onCopy: (id: string, text: string, label?: string) => void;
  indentUnit: string;
}) {
  const [open, setOpen] = useState(depth < 1);
  const [arrayLimit, setArrayLimit] = useState(25);
  const isCopied = copiedKey === copyId;

  const renderCopyBtn = (textProvider: () => string, children: React.ReactNode) => (
    <button
      type="button"
      onClick={() => onCopy(copyId, textProvider())}
      title="Click to copy value"
      className={cn(
        "inline-flex items-center gap-1 rounded px-1 -mx-1 text-left transition-colors cursor-copy",
        isCopied
          ? "bg-[#07CA6B]/10 text-[#05914d] dark:text-[#8ef0c0]"
          : "hover:bg-black/5 dark:hover:bg-white/8",
      )}
    >
      {children}
      {isCopied && (
        <span className="ml-1 font-sans text-[10px] font-semibold">
          (copied)
        </span>
      )}
    </button>
  );

  if (value === null) {
    return renderCopyBtn(() => "null", (
      <span className="font-mono text-xs italic text-[#be123c] dark:text-[#fb7185]">
        null
      </span>
    ));
  }

  if (typeof value === "boolean") {
    return renderCopyBtn(() => String(value), (
      <span className="font-mono text-xs font-semibold text-[#7c3aed] dark:text-[#c084fc]">
        {String(value)}
      </span>
    ));
  }

  if (typeof value === "number") {
    return renderCopyBtn(() => String(value), (
      <span className="font-mono text-xs text-[#b45309] dark:text-[#fbbf24]">
        {String(value)}
      </span>
    ));
  }

  if (typeof value === "string") {
    const isLong = value.length > 72 || value.includes("\n");
    return renderCopyBtn(() => value, (
      <span
        className={cn(
          "font-mono text-xs text-[#047857] dark:text-[#34d399]",
          isLong &&
            "block w-full whitespace-pre-wrap break-words rounded-md border-l-2 border-[#047857]/40 bg-[#047857]/5 px-2 py-1 dark:bg-black/25",
        )}
      >
        &quot;{value}&quot;
      </span>
    ));
  }

  if (Array.isArray(value)) {
    const slice = value.slice(0, arrayLimit);
    return (
      <div className="flex w-full flex-col gap-1">
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={open ? "Collapse array" : "Expand array"}
            className="inline-flex size-5 items-center justify-center rounded text-[#141414]/55 hover:bg-black/6 dark:text-white/55 dark:hover:bg-white/10"
          >
            {open ? (
              <ChevronDown className="size-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-3.5" aria-hidden="true" />
            )}
          </button>
          {renderCopyBtn(
            () => JSON.stringify(value, null, indentUnit),
            <span className="font-mono text-xs">
              <span className="text-[#141414]/55 dark:text-white/50">Array</span>{" "}
              <span className="font-semibold text-[#1856FF] dark:text-[#7ab0ff]">
                [{value.length.toLocaleString()}]
              </span>
            </span>,
          )}
        </div>
        {open && (
          <div className="ml-2.5 mt-0.5 flex flex-col gap-1.5 border-l border-black/10 pl-3 dark:border-white/12">
            {value.length === 0 ? (
              <span className="font-mono text-[11px] italic text-[#141414]/40 dark:text-white/40">
                empty array
              </span>
            ) : (
              slice.map((item, idx) => (
                <div key={idx} className="flex flex-wrap items-start gap-2">
                  <span className="shrink-0 font-mono text-[11px] text-[#141414]/45 dark:text-white/45">
                    {idx}:
                  </span>
                  <NestedValue
                    value={item}
                    depth={depth + 1}
                    copyId={`${copyId}[${idx}]`}
                    copiedKey={copiedKey}
                    onCopy={onCopy}
                    indentUnit={indentUnit}
                  />
                </div>
              ))
            )}
            {value.length > arrayLimit && (
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => setArrayLimit((n) => n + 50)}
                  className="rounded-md border border-[#1856FF]/25 bg-[#1856FF]/8 px-2 py-0.5 text-[11px] font-semibold text-[#1856FF] hover:bg-[#1856FF]/15 dark:text-[#7ab0ff]"
                >
                  Show 50 more ({(value.length - arrayLimit).toLocaleString()} left)
                </button>
                <button
                  type="button"
                  onClick={() => setArrayLimit(value.length)}
                  className="text-[11px] text-[#141414]/60 hover:text-[#1856FF] dark:text-white/60"
                >
                  Show all
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const entries = Object.entries(value as JsonObject);
  return (
    <div className="flex w-full flex-col gap-1">
      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? "Collapse object" : "Expand object"}
          className="inline-flex size-5 items-center justify-center rounded text-[#141414]/55 hover:bg-black/6 dark:text-white/55 dark:hover:bg-white/10"
        >
          {open ? (
            <ChevronDown className="size-3.5" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-3.5" aria-hidden="true" />
          )}
        </button>
        {renderCopyBtn(
          () => JSON.stringify(value, null, indentUnit),
          <span className="font-mono text-xs">
            <span className="text-[#141414]/55 dark:text-white/50">Object</span>{" "}
            <span className="font-semibold text-[#1856FF] dark:text-[#7ab0ff]">
              {"{"}
              {entries.length.toLocaleString()}
              {"}"}
            </span>
          </span>,
        )}
      </div>
      {open && (
        <div className="ml-2.5 mt-0.5 flex flex-col gap-1.5 border-l border-black/10 pl-3 dark:border-white/12">
          {entries.length === 0 ? (
            <span className="font-mono text-[11px] italic text-[#141414]/40 dark:text-white/40">
              empty object
            </span>
          ) : (
            entries.map(([k, v]) => (
              <div key={k} className="flex flex-wrap items-start gap-2">
                <span className="shrink-0 font-mono text-[11.5px] font-medium text-[#1856FF] dark:text-[#7ab0ff]">
                  {k}:
                </span>
                <NestedValue
                  value={v}
                  depth={depth + 1}
                  copyId={`${copyId}.${k}`}
                  copiedKey={copiedKey}
                  onCopy={onCopy}
                  indentUnit={indentUnit}
                />
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
});

const EntryCard = memo(function EntryCard({
  entry,
  copiedKey,
  onCopy,
  indentUnit,
  single,
}: {
  entry: CardEntry;
  copiedKey: string | null;
  onCopy: (id: string, text: string, label?: string) => void;
  indentUnit: string;
  single: boolean;
}) {
  const cardId = `card-${entry.originalIndex}`;
  const isCopied = copiedKey === cardId;
  const entries = Object.entries(entry.record);

  return (
    <article className="overflow-hidden rounded-2xl border border-black/8 bg-[var(--surface)] shadow-sm transition-colors hover:border-[#1856FF]/35 dark:border-white/10 dark:bg-white/[0.04]">
      <header className="flex items-center justify-between gap-2 border-b border-black/6 bg-black/[0.02] px-4 py-2.5 dark:border-white/10 dark:bg-white/[0.02]">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-[#1856FF]/12 px-2 py-0.5 font-mono text-[11px] font-bold text-[#1856FF] dark:bg-[#1856FF]/20 dark:text-[#7ab0ff]">
            #{entry.originalIndex + 1}
          </span>
          <span className="text-xs font-semibold text-[#141414]/65 dark:text-white/60">
            {single ? "Root Entry" : "Entry"}
          </span>
        </div>
        <button
          type="button"
          onClick={() =>
            onCopy(
              cardId,
              JSON.stringify(entry.record, null, indentUnit),
              `entry #${entry.originalIndex + 1}`,
            )
          }
          className="inline-flex min-h-7 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#141414]/60 transition-colors hover:bg-black/5 hover:text-[#1856FF] dark:text-white/60 dark:hover:bg-white/10 dark:hover:text-[#7ab0ff]"
        >
          {isCopied ? (
            <>
              <Check className="size-3 text-[#07CA6B]" aria-hidden="true" />
              <span className="text-[#05914d] dark:text-[#8ef0c0]">Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-3" aria-hidden="true" />
              <span>Copy JSON</span>
            </>
          )}
        </button>
      </header>

      <div
        className={cn(
          "px-4 py-3.5",
          single
            ? "grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-[minmax(0,auto)_1fr]"
            : "flex flex-col gap-3",
        )}
      >
        {entries.length === 0 ? (
          <p className="font-mono text-xs italic text-[#141414]/45 dark:text-white/45">
            {"{}"} Empty object
          </p>
        ) : (
          entries.map(([key, value]) => (
            <div
              key={key}
              className={cn(
                single ? "contents" : "flex flex-col gap-1",
              )}
            >
              <div className="flex items-start gap-1.5 pt-0.5">
                <span className="font-mono text-xs font-semibold text-[#3A344E] dark:text-white/75 break-all">
                  {key}
                </span>
              </div>
              <div className="min-w-0 text-sm leading-relaxed break-words">
                <NestedValue
                  value={value}
                  copyId={`val-${entry.originalIndex}-${key}`}
                  copiedKey={copiedKey}
                  onCopy={onCopy}
                  indentUnit={indentUnit}
                />
              </div>
            </div>
          ))
        )}
      </div>
    </article>
  );
});

export default function JsonCardsView({
  data,
  indent,
  sortOrder,
  viewMode,
  onViewModeChange,
  pageSize,
  onPageSizeChange,
}: JsonCardsViewProps) {
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 220);
  const [page, setPage] = useState(1);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const indentUnit = getIndentUnit(indent);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const normalizedEntries = useMemo<CardEntry[]>(() => {
    const prepared =
      sortOrder === "none" ? data : sortJsonKeys(data, sortOrder);

    const toRecord = (val: JsonValue): JsonObject => {
      if (val !== null && typeof val === "object" && !Array.isArray(val)) {
        return val as JsonObject;
      }
      return { value: val };
    };

    if (Array.isArray(prepared)) {
      return prepared.map((item, idx) => ({
        originalIndex: idx,
        record: toRecord(item),
      }));
    }

    return [{ originalIndex: 0, record: toRecord(prepared) }];
  }, [data, sortOrder]);

  const filteredEntries = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    if (!q) return normalizedEntries;
    return normalizedEntries.filter((entry) =>
      entryMatchesQuery(entry.record, q),
    );
  }, [normalizedEntries, debouncedSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredEntries.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  const handleCopy = useCallback(
    async (id: string, text: string, label = "value") => {
      const ok = await copyTextToClipboard(text);
      if (ok) {
        setCopiedKey(id);
        toast({ variant: "success", message: `Copied ${label}.` });
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1800);
      } else {
        toast({ variant: "error", message: "Could not copy to clipboard." });
      }
    },
    [],
  );

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* Cards Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-black/8 bg-black/[0.02] px-3 py-2 dark:border-white/10 dark:bg-white/[0.02]">
        <search className="relative flex min-w-44 flex-1 items-center">
          <Search
            className="pointer-events-none absolute left-2.5 size-3.5 text-[#141414]/40 dark:text-white/40"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            aria-label="Filter cards by key or value"
            placeholder="Filter cards by key or value…"
            className="h-8 w-full rounded-lg border border-black/10 bg-[var(--surface)] pl-8 pr-8 text-xs text-[#141414] outline-none focus-visible:border-[#1856FF] focus-visible:ring-2 focus-visible:ring-[#1856FF]/30 dark:border-white/12 dark:bg-white/5 dark:text-white"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setPage(1);
              }}
              aria-label="Clear card filter"
              className="absolute right-2 inline-flex size-5 items-center justify-center rounded text-[#141414]/45 hover:text-[#141414] dark:text-white/45 dark:hover:text-white"
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          )}
        </search>

        <span className="text-xs text-[#141414]/55 dark:text-white/55">
          {filteredEntries.length.toLocaleString()}{" "}
          {filteredEntries.length === 1 ? "entry" : "entries"}
        </span>

        <div className="flex items-center gap-1 rounded-lg border border-black/10 bg-[var(--surface)] p-0.5 dark:border-white/10 dark:bg-white/5">
          <button
            type="button"
            aria-pressed={viewMode === "grid"}
            onClick={() => onViewModeChange("grid")}
            aria-label="Grid card layout"
            title="Grid view"
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-md transition-colors",
              viewMode === "grid"
                ? "bg-[#1856FF] text-white"
                : "text-[#141414]/60 hover:text-[#141414] dark:text-white/60",
            )}
          >
            <LayoutGrid className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "list"}
            onClick={() => onViewModeChange("list")}
            aria-label="List card layout"
            title="List view"
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-md transition-colors",
              viewMode === "list"
                ? "bg-[#1856FF] text-white"
                : "text-[#141414]/60 hover:text-[#141414] dark:text-white/60",
            )}
          >
            <List className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable Cards Area */}
      <div
        data-lenis-prevent
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3.5"
        style={{ scrollbarGutter: "stable", contain: "layout style" }}
      >
        {filteredEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
            <Search className="size-8 text-[#141414]/20 dark:text-white/20" aria-hidden="true" />
            <p className="text-sm font-medium text-[#141414]/60 dark:text-white/55">
              No card entries match &quot;{debouncedSearch}&quot;
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div
              className={cn(
                filteredEntries.length === 1 || viewMode === "list"
                  ? "flex flex-col gap-3"
                  : "grid grid-cols-1 gap-3.5 md:grid-cols-2",
              )}
            >
              {pageItems.map((entry) => (
                <EntryCard
                  key={entry.originalIndex}
                  entry={entry}
                  copiedKey={copiedKey}
                  onCopy={handleCopy}
                  indentUnit={indentUnit}
                  single={filteredEntries.length === 1}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <PaginationBar
                page={safePage}
                totalPages={totalPages}
                pageSize={pageSize}
                totalItems={filteredEntries.length}
                onPage={setPage}
                onPageSize={(sz) => {
                  onPageSizeChange(sz);
                  setPage(1);
                }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
