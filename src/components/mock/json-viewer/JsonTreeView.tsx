"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Crosshair,
  ExternalLink,
  Eye,
  MoreVertical,
  Search,
  X,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { copyTextToClipboard } from "./lib/clipboard";
import {
  buildBreadcrumbs,
  formatJsPath,
  formatJsonPointer,
  getAncestorPaths,
  parseJsonPathSegments,
} from "./lib/jsonPath";
import {
  buildVisibleTreeRows,
  collectExpandPathsToDepth,
  collectInitialExpandPaths,
  collectSubtreeExpandPaths,
  getNodeByPath,
  summarizeValue,
} from "./lib/jsonTree";
import type {
  DuplicateKeyWarning,
  IndentOption,
  JsonNodeType,
  JsonObject,
  JsonValue,
  SearchMatch,
  SearchOptions,
  SearchScope,
  SortOrder,
  TreeRow,
} from "./lib/types";
import { getIndentUnit, sortJsonKeys } from "./lib/jsonParser";
import { calcScrollChunk, computeVirtualWindow } from "./lib/virtualWindow";
import { toast } from "@/store/toastStore";

const ROW_HEIGHT = 32;
const CHUNK_ROWS = 8;
const OVERSCAN_ROWS = 28;
const VIRTUALIZE_THRESHOLD = 300;
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const SAFE_HTTP_URL_RE = /^https?:\/\/[^\s]+$/i;

interface JsonTreeViewProps {
  data: JsonValue;
  indent: IndentOption;
  sortOrder: SortOrder;
  onSortOrderChange: (order: SortOrder) => void;
  onApplySortToEditor?: (order: "asc" | "desc") => void;
  duplicateWarnings: DuplicateKeyWarning[];
  searchOptions: SearchOptions;
  onSearchOptionsChange: (next: SearchOptions) => void;
  searchMatches: SearchMatch[];
  searchError: string | null;
  isSearching: boolean;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderHighlightedText(
  text: string,
  options: SearchOptions,
  isActiveMatch: boolean,
): ReactNode {
  const q = options.query.trim();
  if (!q) return text;

  try {
    const pattern = options.useRegex ? q : escapeRegExp(q);
    const re = new RegExp(`(${pattern})`, options.matchCase ? "g" : "gi");
    const parts = text.split(re);
    if (parts.length === 1) return text;

    return parts.map((part, idx) =>
      idx % 2 === 1 ? (
        <mark
          key={idx}
          className={cn(
            "rounded-[3px] px-0.5 text-inherit",
            isActiveMatch
              ? "bg-[#E89558]/55 ring-1 ring-[#b45309] dark:bg-[#E89558]/45"
              : "bg-[#1856FF]/18 dark:bg-[#1856FF]/35",
          )}
        >
          {part}
        </mark>
      ) : (
        part
      ),
    );
  } catch {
    return text;
  }
}

const TYPE_VALUE_COLOR: Record<JsonNodeType, string> = {
  string: "text-[#047857] dark:text-[#34d399]",
  number: "text-[#b45309] dark:text-[#fbbf24]",
  boolean: "text-[#7c3aed] dark:text-[#c084fc]",
  null: "italic text-[#be123c] dark:text-[#fb7185]",
  object: "text-[#141414]/65 dark:text-white/60",
  array: "text-[#141414]/65 dark:text-white/60",
};

interface TreeRowItemProps {
  row: TreeRow;
  isSelected: boolean;
  isSearchMatch: boolean;
  isActiveMatch: boolean;
  searchOptions: SearchOptions;
  copiedPath: string | null;
  onSelect: (path: string) => void;
  onToggleExpand: (path: string) => void;
  onQuickCopy: (row: TreeRow) => void;
  onOpenMenu: (row: TreeRow, x: number, y: number) => void;
  onInspectRow: (row: TreeRow) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>, row: TreeRow) => void;
}

const TreeRowItem = memo(function TreeRowItem({
  row,
  isSelected,
  isSearchMatch,
  isActiveMatch,
  searchOptions,
  copiedPath,
  onSelect,
  onToggleExpand,
  onQuickCopy,
  onOpenMenu,
  onInspectRow,
  onKeyDown,
}: TreeRowItemProps) {
  const isString = row.type === "string";
  const strVal = isString ? (row.value as string) : "";
  const isHexColor = isString && HEX_COLOR_RE.test(strVal.trim());
  const isHttpUrl = isString && SAFE_HTTP_URL_RE.test(strVal.trim());
  const isLongOrMultiline =
    isString && (strVal.length > 72 || strVal.includes("\n"));
  const isCopied = copiedPath === row.path;
  const previewText = useMemo(
    () => (row.isExpanded ? "" : summarizeValue(row.value)),
    [row.isExpanded, row.value],
  );

  return (
    <div
      role="treeitem"
      aria-level={row.depth + 1}
      aria-selected={isSelected}
      aria-expanded={row.hasChildren ? row.isExpanded : undefined}
      tabIndex={isSelected ? 0 : -1}
      data-path={row.path}
      onClick={() => onSelect(row.path)}
      onDoubleClick={() => {
        if (row.hasChildren) onToggleExpand(row.path);
        else onInspectRow(row);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onSelect(row.path);
        onOpenMenu(row, e.clientX, e.clientY);
      }}
      onKeyDown={(e) => onKeyDown(e, row)}
      style={{ height: `${ROW_HEIGHT}px` }}
      className={cn(
        "group relative flex items-center gap-1.5 pr-2 font-mono text-[12.5px] select-text outline-none",
        "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1856FF]",
        isActiveMatch
          ? "bg-[#E89558]/16 dark:bg-[#E89558]/15"
          : isSelected
            ? "bg-[#1856FF]/10 dark:bg-[#1856FF]/18"
            : isSearchMatch
              ? "bg-[#1856FF]/[0.045] dark:bg-[#1856FF]/10"
              : "hover:bg-black/[0.035] dark:hover:bg-white/[0.04]",
      )}
    >
      {/* Indentation & Connector Guide Lines */}
      <div
        className="flex h-full shrink-0 items-center"
        style={{ paddingLeft: `${8 + row.depth * 18}px` }}
      >
        {Array.from({ length: row.depth }).map((_, idx) => (
          <span
            key={idx}
            aria-hidden="true"
            style={{ left: `${16 + idx * 18}px` }}
            className="pointer-events-none absolute top-0 bottom-0 w-px bg-black/8 dark:bg-white/10"
          />
        ))}

        {/* Expand / Collapse Chevron */}
        {row.hasChildren ? (
          <button
            type="button"
            tabIndex={-1}
            aria-label={row.isExpanded ? `Collapse ${row.key ?? row.path}` : `Expand ${row.key ?? row.path}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand(row.path);
            }}
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-[#141414]/55 transition-colors hover:bg-black/8 hover:text-[#141414] dark:text-white/55 dark:hover:bg-white/10 dark:hover:text-white"
          >
            {row.isExpanded ? (
              <ChevronDown className="size-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-3.5" aria-hidden="true" />
            )}
          </button>
        ) : (
          <span className="inline-block size-6 shrink-0" aria-hidden="true" />
        )}
      </div>

      {/* Key / Array Index / Root Label */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
        {row.depth === 0 && row.key === null && row.arrayIndex === null && (
          <span className="shrink-0 rounded bg-[#1856FF]/12 px-1.5 py-0.5 text-[11px] font-semibold text-[#1856FF] dark:bg-[#1856FF]/20 dark:text-[#7ab0ff]">
            {row.path === "$" ? "root" : row.path}
          </span>
        )}

        {row.key !== null && (
          <span className="shrink-0 font-medium text-[#1856FF] dark:text-[#7ab0ff]">
            &quot;
            {searchOptions.scope !== "values"
              ? renderHighlightedText(row.key, searchOptions, isActiveMatch)
              : row.key}
            &quot;
            <span className="text-[#141414]/45 dark:text-white/40">:</span>
          </span>
        )}

        {row.arrayIndex !== null && (
          <span className="shrink-0 rounded bg-black/[0.06] px-1.5 py-0.5 text-[11px] font-semibold text-[#3A344E] dark:bg-white/10 dark:text-white/70">
            {row.arrayIndex}
          </span>
        )}

        {/* Duplicate Key Indicator */}
        {row.isDuplicateKey && (
          <span
            title="Duplicate key in parent object"
            className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#E89558]/20 px-1 py-0.5 text-[10px] font-semibold text-[#9a5018] dark:text-[#fcd9a6]"
          >
            <AlertTriangle className="size-2.5" aria-hidden="true" />
            dup
          </span>
        )}

        {/* Value or Container Summary */}
        {row.type === "object" || row.type === "array" ? (
          <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
            <span className="shrink-0 rounded border border-black/8 bg-black/[0.03] px-1.5 py-0.2 text-[11px] font-semibold text-[#3A344E] dark:border-white/10 dark:bg-white/[0.06] dark:text-white/75">
              {row.type === "array"
                ? row.isEmpty
                  ? "[]"
                  : `[ ${row.childCount.toLocaleString()} ]`
                : row.isEmpty
                  ? "{}"
                  : `{ ${row.childCount.toLocaleString()} }`}
            </span>
            {!row.isExpanded && !row.isEmpty && (
              <span className="truncate text-[11.5px] text-[#141414]/45 dark:text-white/40">
                {previewText}
              </span>
            )}
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
            {isHexColor && (
              <span
                className="inline-block size-3 shrink-0 rounded-sm border border-black/20 dark:border-white/25"
                style={{ backgroundColor: strVal.trim() }}
                title={`Color swatch: ${strVal.trim()}`}
                aria-hidden="true"
              />
            )}
            <span
              className={cn(
                "truncate",
                TYPE_VALUE_COLOR[row.type],
                row.type === "boolean" && "font-semibold",
              )}
            >
              {searchOptions.scope !== "keys"
                ? renderHighlightedText(previewText, searchOptions, isActiveMatch)
                : previewText}
            </span>
            {isLongOrMultiline && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.stopPropagation();
                  onInspectRow(row);
                }}
                className="shrink-0 rounded bg-[#1856FF]/10 px-1.5 py-0.5 text-[10px] font-sans font-semibold text-[#1856FF] hover:bg-[#1856FF]/20 dark:text-[#7ab0ff]"
                title="View full string"
              >
                {strVal.length.toLocaleString()} chars · View
              </button>
            )}
            {isHttpUrl && (
              <a
                href={strVal.trim()}
                target="_blank"
                rel="noopener noreferrer"
                tabIndex={-1}
                onClick={(e) => e.stopPropagation()}
                aria-label="Open URL in new tab"
                title="Open URL in new tab"
                className="shrink-0 rounded p-0.5 text-[#1856FF]/75 hover:bg-[#1856FF]/10 hover:text-[#1856FF] dark:text-[#7ab0ff]"
              >
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            )}
          </div>
        )}
      </div>

      {/* Row Quick Actions */}
      <div
        className={cn(
          "flex shrink-0 items-center gap-0.5",
          isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100",
        )}
      >
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            onQuickCopy(row);
          }}
          aria-label={`Copy value at ${row.path}`}
          title="Copy value"
          className="inline-flex size-6 items-center justify-center rounded text-[#141414]/55 hover:bg-black/8 hover:text-[#1856FF] dark:text-white/55 dark:hover:bg-white/10 dark:hover:text-[#7ab0ff]"
        >
          {isCopied ? (
            <Check className="size-3.5 text-[#07CA6B]" aria-hidden="true" />
          ) : (
            <Copy className="size-3.5" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(row.path);
            const rect = e.currentTarget.getBoundingClientRect();
            onOpenMenu(row, rect.right, rect.bottom);
          }}
          aria-label={`Actions for ${row.key ?? row.path}`}
          title="Node actions"
          className="inline-flex size-6 items-center justify-center rounded text-[#141414]/55 hover:bg-black/8 hover:text-[#141414] dark:text-white/55 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <MoreVertical className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
});

export default function JsonTreeView({
  data,
  indent,
  sortOrder,
  onSortOrderChange,
  onApplySortToEditor,
  duplicateWarnings,
  searchOptions,
  onSearchOptionsChange,
  searchMatches,
  searchError,
  isSearching,
}: JsonTreeViewProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);

  const [scrollChunk, setScrollChunk] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(460);

  // Expanded state stored as canonical paths; smart budget avoids hanging on massive arrays
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(
    () => collectInitialExpandPaths(data),
  );
  const [selectedPath, setSelectedPath] = useState<string>("$");
  const [focusedRootPath, setFocusedRootPath] = useState<string | null>(null);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [pathDisplayFormat, setPathDisplayFormat] = useState<
    "jsonpath" | "js" | "pointer"
  >("jsonpath");
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [liveMessage, setLiveMessage] = useState("");
  const [inspectedRow, setInspectedRow] = useState<TreeRow | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    row: TreeRow;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const nextH = Math.round(entry.contentRect.height);
        setViewportHeight((prev) => (Math.abs(prev - nextH) > 2 ? nextH : prev));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Dismiss node context menu on outside click or Escape
  useEffect(() => {
    if (!contextMenu) return;
    const onPointer = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenu(null);
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [contextMenu]);

  const duplicatePathSet = useMemo(
    () => new Set(duplicateWarnings.map((w) => w.path)),
    [duplicateWarnings],
  );

  const effectiveRoot = useMemo(() => {
    if (!focusedRootPath) {
      return { value: data, baseSegments: [] as Array<string | number> };
    }
    const found = getNodeByPath(data, focusedRootPath);
    if (!found) {
      return { value: data, baseSegments: [] as Array<string | number> };
    }
    return { value: found.value, baseSegments: found.segments };
  }, [data, focusedRootPath]);

  const visibleRows = useMemo(
    () =>
      buildVisibleTreeRows(
        effectiveRoot.value,
        expandedPaths,
        sortOrder,
        duplicatePathSet,
        effectiveRoot.baseSegments,
      ),
    [effectiveRoot, expandedPaths, sortOrder, duplicatePathSet],
  );

  // Adjust expanded paths if subtree focus changes
  const focusSubtree = useCallback(
    (path: string) => {
      const node = getNodeByPath(data, path);
      if (!node || node.value === null || typeof node.value !== "object") return;
      setFocusedRootPath(path);
      setExpandedPaths(
        collectExpandPathsToDepth(node.value, 2, 60000, node.segments).paths,
      );
      setSelectedPath(path);
      setLiveMessage(`Focused subtree ${path}`);
    },
    [data],
  );

  const resetFocusSubtree = useCallback(() => {
    setFocusedRootPath(null);
    setExpandedPaths(collectInitialExpandPaths(data));
    setSelectedPath("$");
    setLiveMessage("Reset tree to root");
  }, [data]);

  const searchMatchSet = useMemo(
    () => new Set(searchMatches.map((m) => m.path)),
    [searchMatches],
  );

  // Clamp active match index safely
  const safeMatchIdx =
    searchMatches.length === 0
      ? 0
      : Math.min(activeMatchIdx, searchMatches.length - 1);
  const activeMatchPath = searchMatches[safeMatchIdx]?.path ?? null;

  const scrollToRowPath = useCallback(
    (targetPath: string) => {
      // Ensure ancestors are expanded first
      const ancestors = getAncestorPaths(targetPath);
      setExpandedPaths((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const anc of ancestors) {
          if (!next.has(anc)) {
            next.add(anc);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      setSelectedPath(targetPath);

      requestAnimationFrame(() => {
        const container = scrollContainerRef.current;
        if (!container) return;
        const rowsAfter = buildVisibleTreeRows(
          effectiveRoot.value,
          new Set([...expandedPaths, ...ancestors]),
          sortOrder,
          duplicatePathSet,
          effectiveRoot.baseSegments,
        );
        const idx = rowsAfter.findIndex((r) => r.path === targetPath);
        if (idx >= 0) {
          const targetTop = idx * ROW_HEIGHT;
          const viewTop = container.scrollTop;
          const viewBottom = viewTop + container.clientHeight;
          if (targetTop < viewTop + ROW_HEIGHT) {
            container.scrollTop = Math.max(0, targetTop - ROW_HEIGHT * 2);
          } else if (targetTop + ROW_HEIGHT > viewBottom - ROW_HEIGHT) {
            container.scrollTop =
              targetTop - container.clientHeight + ROW_HEIGHT * 3;
          }
          const nextChunk = calcScrollChunk(
            container.scrollTop,
            ROW_HEIGHT,
            CHUNK_ROWS,
          );
          setScrollChunk((prev) => (prev === nextChunk ? prev : nextChunk));
        }
      });
    },
    [
      effectiveRoot.value,
      effectiveRoot.baseSegments,
      expandedPaths,
      sortOrder,
      duplicatePathSet,
    ],
  );

  const jumpToMatch = useCallback(
    (nextIndex: number) => {
      if (searchMatches.length === 0) return;
      const wrapped =
        ((nextIndex % searchMatches.length) + searchMatches.length) %
        searchMatches.length;
      setActiveMatchIdx(wrapped);
      const match = searchMatches[wrapped];
      if (match) {
        scrollToRowPath(match.path);
        setLiveMessage(
          `Match ${wrapped + 1} of ${searchMatches.length}: ${match.path}`,
        );
      }
    },
    [searchMatches, scrollToRowPath],
  );

  // Auto-navigate to first match when search results update (scheduled on RAF)
  useEffect(() => {
    if (searchMatches.length === 0 || !searchOptions.query.trim()) return;
    const rafId = window.requestAnimationFrame(() => {
      setActiveMatchIdx(0);
      scrollToRowPath(searchMatches[0]!.path);
    });
    return () => window.cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchMatches]);

  const toggleExpand = useCallback((path: string) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const handleExpandAll = useCallback(() => {
    const res = collectExpandPathsToDepth(
      effectiveRoot.value,
      999,
      60000,
      effectiveRoot.baseSegments,
    );
    setExpandedPaths(res.paths);
    if (res.truncated) {
      toast({
        variant: "warning",
        message: "Expanded first 60,000 containers to keep the browser responsive.",
      });
    }
    setLiveMessage("Expanded all JSON branches");
  }, [effectiveRoot.value, effectiveRoot.baseSegments]);

  const handleCollapseAll = useCallback(() => {
    const rootPath = focusedRootPath ?? "$";
    setExpandedPaths(new Set([rootPath]));
    setSelectedPath(rootPath);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    setScrollChunk(0);
    setLiveMessage("Collapsed nested JSON branches");
  }, [focusedRootPath]);

  const handleExpandDepth = useCallback(
    (depth: number) => {
      const res = collectExpandPathsToDepth(
        effectiveRoot.value,
        depth,
        60000,
        effectiveRoot.baseSegments,
      );
      setExpandedPaths(res.paths);
      setLiveMessage(`Expanded tree to depth ${depth}`);
    },
    [effectiveRoot.value, effectiveRoot.baseSegments],
  );

  const copyWithFeedback = useCallback(
    async (pathTag: string, text: string, label: string) => {
      const ok = await copyTextToClipboard(text);
      if (ok) {
        setCopiedPath(pathTag);
        setLiveMessage(`Copied ${label}`);
        toast({ variant: "success", message: `Copied ${label}.` });
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = window.setTimeout(() => setCopiedPath(null), 1800);
      } else {
        toast({ variant: "error", message: "Could not copy to clipboard." });
      }
    },
    [],
  );

  const handleQuickCopy = useCallback(
    (row: TreeRow) => {
      const valText =
        typeof row.value === "string"
          ? row.value
          : JSON.stringify(row.value, null, getIndentUnit(indent));
      void copyWithFeedback(row.path, valText, `value at ${row.path}`);
    },
    [copyWithFeedback, indent],
  );

  const handleOpenMenu = useCallback(
    (targetRow: TreeRow, x: number, y: number) => {
      setContextMenu({ row: targetRow, x, y });
    },
    [],
  );

  const handleTreeScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = scrollContainerRef.current;
      if (!el) return;
      const nextChunk = calcScrollChunk(el.scrollTop, ROW_HEIGHT, CHUNK_ROWS);
      setScrollChunk((prev) => (prev === nextChunk ? prev : nextChunk));
    });
  }, []);

  const focusRowByIndex = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(index, visibleRows.length - 1));
      const row = visibleRows[clamped];
      if (!row) return;
      setSelectedPath(row.path);

      const container = scrollContainerRef.current;
      if (container) {
        const targetTop = clamped * ROW_HEIGHT;
        if (targetTop < container.scrollTop) {
          container.scrollTop = targetTop;
        } else if (targetTop + ROW_HEIGHT > container.scrollTop + container.clientHeight) {
          container.scrollTop = targetTop - container.clientHeight + ROW_HEIGHT;
        }
        const nextChunk = calcScrollChunk(
          container.scrollTop,
          ROW_HEIGHT,
          CHUNK_ROWS,
        );
        setScrollChunk((prev) => (prev === nextChunk ? prev : nextChunk));
      }

      requestAnimationFrame(() => {
        const items = scrollContainerRef.current?.querySelectorAll<HTMLDivElement>(
          '[role="treeitem"]',
        );
        if (!items) return;
        for (const item of items) {
          if (item.dataset.path === row.path) {
            item.focus({ preventScroll: true });
            break;
          }
        }
      });
    },
    [visibleRows],
  );

  const handleRowKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>, row: TreeRow) => {
      const currentIdx = visibleRows.findIndex((r) => r.path === row.path);
      if (currentIdx === -1) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        focusRowByIndex(currentIdx + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        focusRowByIndex(currentIdx - 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        focusRowByIndex(0);
      } else if (e.key === "End") {
        e.preventDefault();
        focusRowByIndex(visibleRows.length - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (row.hasChildren && !row.isExpanded) {
          toggleExpand(row.path);
        } else if (row.hasChildren && row.isExpanded) {
          focusRowByIndex(currentIdx + 1);
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (row.hasChildren && row.isExpanded) {
          toggleExpand(row.path);
        } else if (row.parentPath) {
          const parentIdx = visibleRows.findIndex(
            (r) => r.path === row.parentPath,
          );
          if (parentIdx >= 0) focusRowByIndex(parentIdx);
        }
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (row.hasChildren) toggleExpand(row.path);
        else setInspectedRow(row);
      }
    },
    [visibleRows, focusRowByIndex, toggleExpand],
  );

  // Chunk-quantized virtualization slice (bypasses windowing for <= 300 rows)
  const vWindow = useMemo(
    () =>
      computeVirtualWindow({
        totalCount: visibleRows.length,
        itemHeight: ROW_HEIGHT,
        scrollChunk,
        chunkRows: CHUNK_ROWS,
        viewportHeight,
        overscanRows: OVERSCAN_ROWS,
        virtualizeThreshold: VIRTUALIZE_THRESHOLD,
      }),
    [visibleRows.length, scrollChunk, viewportHeight],
  );
  const windowRows = useMemo(
    () => visibleRows.slice(vWindow.startIdx, vWindow.endIdx),
    [visibleRows, vWindow.startIdx, vWindow.endIdx],
  );

  // Selected node details for Path Explorer bar (parsed lazily for 1 node only)
  const selectedRow = useMemo(
    () => visibleRows.find((r) => r.path === selectedPath) ?? visibleRows[0] ?? null,
    [visibleRows, selectedPath],
  );

  const selectedSegments = useMemo(
    () => (selectedRow ? parseJsonPathSegments(selectedRow.path) : []),
    [selectedRow],
  );

  const selectedBreadcrumbs = useMemo(
    () => buildBreadcrumbs(selectedSegments),
    [selectedSegments],
  );

  const formattedSelectedPath = useMemo(() => {
    if (!selectedRow) return "$";
    if (pathDisplayFormat === "js") return formatJsPath(selectedSegments);
    if (pathDisplayFormat === "pointer") {
      return formatJsonPointer(selectedSegments) || "/";
    }
    return selectedRow.path;
  }, [selectedRow, selectedSegments, pathDisplayFormat]);

  const cycleSortOrder = () => {
    const next: SortOrder =
      sortOrder === "none" ? "asc" : sortOrder === "asc" ? "desc" : "none";
    onSortOrderChange(next);
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* Tree Controls & Search Toolbar */}
      <div className="flex flex-col gap-2 border-b border-black/8 bg-black/[0.02] px-3 py-2 dark:border-white/10 dark:bg-white/[0.02]">
        <div className="flex flex-wrap items-center gap-2">
          {/* Search box */}
          <search className="relative flex min-w-44 flex-1 items-center">
            <Search
              className="pointer-events-none absolute left-2.5 size-3.5 text-[#141414]/40 dark:text-white/40"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchOptions.query}
              onChange={(e) =>
                onSearchOptionsChange({ ...searchOptions, query: e.target.value })
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  jumpToMatch(e.shiftKey ? safeMatchIdx - 1 : safeMatchIdx + 1);
                }
              }}
              aria-label="Search JSON keys and values"
              placeholder="Search keys or values…"
              className="h-8 w-full rounded-lg border border-black/10 bg-[var(--surface)] pl-8 pr-20 text-xs text-[#141414] outline-none transition-colors placeholder:text-[#141414]/35 focus-visible:border-[#1856FF] focus-visible:ring-2 focus-visible:ring-[#1856FF]/30 dark:border-white/12 dark:bg-white/5 dark:text-white dark:placeholder:text-white/30"
            />
            <div className="absolute right-1.5 flex items-center gap-0.5">
              {searchOptions.query && (
                <button
                  type="button"
                  onClick={() =>
                    onSearchOptionsChange({ ...searchOptions, query: "" })
                  }
                  aria-label="Clear search"
                  className="inline-flex size-6 items-center justify-center rounded text-[#141414]/45 hover:text-[#141414] dark:text-white/45 dark:hover:text-white"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                aria-pressed={searchOptions.matchCase}
                onClick={() =>
                  onSearchOptionsChange({
                    ...searchOptions,
                    matchCase: !searchOptions.matchCase,
                  })
                }
                title="Match case"
                aria-label="Match case"
                className={cn(
                  "inline-flex h-6 min-w-6 items-center justify-center rounded px-1 font-mono text-[11px] font-semibold transition-colors",
                  searchOptions.matchCase
                    ? "bg-[#1856FF] text-white"
                    : "text-[#141414]/55 hover:bg-black/6 dark:text-white/55 dark:hover:bg-white/10",
                )}
              >
                Aa
              </button>
              <button
                type="button"
                aria-pressed={searchOptions.useRegex}
                onClick={() =>
                  onSearchOptionsChange({
                    ...searchOptions,
                    useRegex: !searchOptions.useRegex,
                  })
                }
                title="Use Regular Expression"
                aria-label="Use regular expression"
                className={cn(
                  "inline-flex h-6 min-w-6 items-center justify-center rounded px-1 font-mono text-[11px] font-semibold transition-colors",
                  searchOptions.useRegex
                    ? "bg-[#1856FF] text-white"
                    : "text-[#141414]/55 hover:bg-black/6 dark:text-white/55 dark:hover:bg-white/10",
                )}
              >
                .*
              </button>
            </div>
          </search>

          {/* Search Scope + Match Navigation */}
          <div className="flex items-center gap-1">
            <label htmlFor="tree-search-scope" className="sr-only">
              Search scope
            </label>
            <select
              id="tree-search-scope"
              value={searchOptions.scope}
              onChange={(e) =>
                onSearchOptionsChange({
                  ...searchOptions,
                  scope: e.target.value as SearchScope,
                })
              }
              className="h-8 rounded-lg border border-black/10 bg-[var(--surface)] px-2 text-xs text-[#141414]/80 outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/40 dark:border-white/12 dark:bg-white/5 dark:text-white/80"
              title="Search scope"
            >
              <option value="all">Keys &amp; Values</option>
              <option value="keys">Keys only</option>
              <option value="values">Values only</option>
            </select>

            {searchOptions.query.trim() && (
              <div className="flex items-center gap-1 rounded-lg border border-black/10 bg-[var(--surface)] px-1.5 py-0.5 text-xs dark:border-white/12 dark:bg-white/5">
                <span className="px-1 font-mono text-[11px] text-[#141414]/70 dark:text-white/70">
                  {isSearching
                    ? "…"
                    : searchError
                      ? "Invalid regex"
                      : searchMatches.length === 0
                        ? "0 matches"
                        : `${safeMatchIdx + 1}/${searchMatches.length}`}
                </span>
                <button
                  type="button"
                  disabled={searchMatches.length === 0}
                  onClick={() => jumpToMatch(safeMatchIdx - 1)}
                  aria-label="Previous search match"
                  title="Previous match (Shift+Enter)"
                  className="inline-flex size-6 items-center justify-center rounded text-[#141414]/65 hover:bg-black/6 disabled:opacity-30 dark:text-white/65 dark:hover:bg-white/10"
                >
                  <ArrowUp className="size-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={searchMatches.length === 0}
                  onClick={() => jumpToMatch(safeMatchIdx + 1)}
                  aria-label="Next search match"
                  title="Next match (Enter)"
                  className="inline-flex size-6 items-center justify-center rounded text-[#141414]/65 hover:bg-black/6 disabled:opacity-30 dark:text-white/65 dark:hover:bg-white/10"
                >
                  <ArrowDown className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Second Toolbar Row: Tree Expansion & Non-Destructive Sorting */}
        <div
          role="toolbar"
          aria-label="Tree expansion and sorting controls"
          className="flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Expand and collapse">
            <button
              type="button"
              onClick={handleExpandAll}
              className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-black/10 bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[#141414]/80 transition-colors hover:border-[#1856FF]/35 hover:text-[#1856FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/40 dark:border-white/10 dark:bg-white/5 dark:text-white/80"
            >
              <ChevronsUpDown className="size-3.5" aria-hidden="true" />
              Expand All
            </button>
            <button
              type="button"
              onClick={handleCollapseAll}
              className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-black/10 bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[#141414]/80 transition-colors hover:border-[#1856FF]/35 hover:text-[#1856FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/40 dark:border-white/10 dark:bg-white/5 dark:text-white/80"
            >
              <ChevronsDownUp className="size-3.5" aria-hidden="true" />
              Collapse All
            </button>

            <span role="separator" aria-orientation="vertical" className="mx-0.5 h-4 w-px bg-black/10 dark:bg-white/10" />

            <span className="px-1 text-[11px] text-[#141414]/45 dark:text-white/40">
              Depth:
            </span>
            {[1, 2, 3, 4].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleExpandDepth(d)}
                title={`Expand to depth ${d}`}
                className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-md border border-black/8 bg-[var(--surface)] px-1.5 font-mono text-[11px] text-[#141414]/75 hover:border-[#1856FF]/40 hover:text-[#1856FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/40 dark:border-white/10 dark:bg-white/5 dark:text-white/75"
              >
                {d}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5" role="group" aria-label="Sort keys">
            <button
              type="button"
              aria-pressed={sortOrder !== "none"}
              onClick={cycleSortOrder}
              title="Non-destructive view sort (does not change raw input)"
              className={cn(
                "inline-flex min-h-7 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/40",
                sortOrder !== "none"
                  ? "border-[#1856FF]/40 bg-[#1856FF]/10 text-[#1856FF] dark:text-[#7ab0ff]"
                  : "border-black/10 bg-[var(--surface)] text-[#141414]/75 hover:bg-black/5 dark:border-white/10 dark:bg-white/5 dark:text-white/75",
              )}
            >
              <ArrowUpDown className="size-3" aria-hidden="true" />
              <span>
                {sortOrder === "none"
                  ? "Sort Keys: Original"
                  : sortOrder === "asc"
                    ? "View Sorted: A → Z"
                    : "View Sorted: Z → A"}
              </span>
            </button>
            {sortOrder !== "none" && onApplySortToEditor && (
              <button
                type="button"
                onClick={() => onApplySortToEditor(sortOrder)}
                className="inline-flex min-h-7 items-center rounded-lg border border-[#1856FF]/30 bg-[#1856FF]/10 px-2 py-1 text-[11px] font-semibold text-[#1856FF] hover:bg-[#1856FF]/20 dark:text-[#7ab0ff]"
                title="Overwrite editor JSON with sorted keys"
              >
                Apply to Editor
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Focused Subtree Banner */}
      {focusedRootPath && (
        <div className="flex items-center justify-between gap-2 border-b border-[#1856FF]/20 bg-[#1856FF]/8 px-3 py-1.5 text-xs">
          <span className="flex items-center gap-1.5 font-mono text-[#1856FF] dark:text-[#7ab0ff]">
            <Crosshair className="size-3.5" aria-hidden="true" />
            Isolated subtree: <strong>{focusedRootPath}</strong>
          </span>
          <button
            type="button"
            onClick={resetFocusSubtree}
            className="rounded-md bg-[#1856FF] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[#0E4ADB]"
          >
            Reset to Root ($)
          </button>
        </div>
      )}

      {/* Search Regex Error */}
      {searchError && (
        <div className="border-b border-[#EA2143]/25 bg-[#EA2143]/8 px-3 py-1.5 text-xs text-[#b91c1c] dark:text-[#fda4af]">
          Regex error: {searchError}
        </div>
      )}

      {/* Virtualized Tree Viewport */}
      <div
        ref={scrollContainerRef}
        role="tree"
        aria-label="JSON structure tree"
        data-lenis-prevent
        onScroll={handleTreeScroll}
        className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain py-1.5"
        style={{ scrollbarGutter: "stable" }}
      >
        <div
          className="relative w-full"
          style={{
            height: vWindow.virtualized
              ? `${Math.max(vWindow.totalHeight, ROW_HEIGHT)}px`
              : "auto",
            contain: "layout style",
          }}
        >
          <div
            style={
              vWindow.virtualized
                ? {
                    transform: `translate3d(0, ${vWindow.offsetY}px, 0)`,
                    willChange: "transform",
                  }
                : undefined
            }
          >
            {windowRows.map((row) => (
              <TreeRowItem
                key={row.path}
                row={row}
                isSelected={selectedPath === row.path}
                isSearchMatch={searchMatchSet.has(row.path)}
                isActiveMatch={activeMatchPath === row.path}
                searchOptions={searchOptions}
                copiedPath={copiedPath}
                onSelect={setSelectedPath}
                onToggleExpand={toggleExpand}
                onQuickCopy={handleQuickCopy}
                onOpenMenu={handleOpenMenu}
                onInspectRow={setInspectedRow}
                onKeyDown={handleRowKeyDown}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Path Explorer & Node Inspector Bar */}
      {selectedRow && (
        <div className="flex flex-col gap-1.5 border-t border-black/8 bg-black/[0.02] px-3 py-2 dark:border-white/10 dark:bg-white/[0.02]">
          {/* Clickable Breadcrumbs */}
          <div className="flex items-center gap-1 overflow-x-auto text-xs whitespace-nowrap">
            {selectedBreadcrumbs.map((crumb, idx) => (
              <span key={crumb.path} className="inline-flex items-center gap-1">
                {idx > 0 && (
                  <ChevronRight
                    className="size-3 text-[#141414]/35 dark:text-white/30"
                    aria-hidden="true"
                  />
                )}
                <button
                  type="button"
                  onClick={() => scrollToRowPath(crumb.path)}
                  className={cn(
                    "rounded px-1.5 py-0.5 font-mono text-[11px] transition-colors",
                    crumb.path === selectedRow.path
                      ? "bg-[#1856FF]/15 font-semibold text-[#1856FF] dark:text-[#7ab0ff]"
                      : "text-[#141414]/65 hover:bg-black/6 hover:text-[#141414] dark:text-white/60 dark:hover:bg-white/10 dark:hover:text-white",
                  )}
                >
                  {crumb.label}
                </button>
              </span>
            ))}
          </div>

          {/* Active Path Display + Quick Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <div className="inline-flex rounded-lg border border-black/10 bg-[var(--surface)] p-0.5 text-[10px] dark:border-white/10 dark:bg-white/5">
                {(
                  [
                    { id: "jsonpath", label: "JSONPath" },
                    { id: "js", label: "JS" },
                    { id: "pointer", label: "Pointer" },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setPathDisplayFormat(fmt.id)}
                    className={cn(
                      "rounded-md px-1.5 py-0.5 font-semibold transition-colors",
                      pathDisplayFormat === fmt.id
                        ? "bg-[#1856FF] text-white"
                        : "text-[#141414]/60 hover:text-[#141414] dark:text-white/60 dark:hover:text-white",
                    )}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
              <code className="min-w-0 flex-1 truncate rounded-md bg-black/[0.04] px-2 py-1 font-mono text-[11px] text-[#141414]/85 dark:bg-black/30 dark:text-white/85">
                {formattedSelectedPath}
              </code>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  copyWithFeedback(
                    `path:${selectedRow.path}`,
                    formattedSelectedPath,
                    "node path",
                  )
                }
                className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-black/10 bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[#141414]/80 hover:border-[#1856FF]/40 hover:text-[#1856FF] dark:border-white/10 dark:bg-white/5 dark:text-white/80"
              >
                <Copy className="size-3" aria-hidden="true" />
                Copy Path
              </button>
              <button
                type="button"
                onClick={() => setInspectedRow(selectedRow)}
                className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-black/10 bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[#141414]/80 hover:border-[#1856FF]/40 hover:text-[#1856FF] dark:border-white/10 dark:bg-white/5 dark:text-white/80"
              >
                <Eye className="size-3" aria-hidden="true" />
                Inspect
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Context Menu */}
      {contextMenu && (
        <div
          role="menu"
          aria-label={`Actions for ${contextMenu.row.path}`}
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            position: "fixed",
            top: `${Math.min(
              contextMenu.y,
              (typeof window !== "undefined" ? window.innerHeight : 700) - 290,
            )}px`,
            left: `${Math.min(
              contextMenu.x,
              (typeof window !== "undefined" ? window.innerWidth : 1000) - 220,
            )}px`,
          }}
          className="z-50 w-52 rounded-xl border border-black/10 bg-[var(--surface)] p-1.5 text-xs shadow-2xl backdrop-blur-xl dark:border-white/15 dark:bg-[#161522]"
        >
          {contextMenu.row.key !== null && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                void copyWithFeedback(
                  `k:${contextMenu.row.path}`,
                  contextMenu.row.key!,
                  `key "${contextMenu.row.key}"`,
                );
                setContextMenu(null);
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[#141414]/85 hover:bg-[#1856FF]/10 hover:text-[#1856FF] dark:text-white/85 dark:hover:text-[#7ab0ff]"
            >
              <span>Copy Key</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              handleQuickCopy(contextMenu.row);
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[#141414]/85 hover:bg-[#1856FF]/10 hover:text-[#1856FF] dark:text-white/85 dark:hover:text-[#7ab0ff]"
          >
            <span>Copy Value</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const prepared =
                sortOrder === "none"
                  ? contextMenu.row.value
                  : sortJsonKeys(contextMenu.row.value, sortOrder);
              void copyWithFeedback(
                `fmt:${contextMenu.row.path}`,
                JSON.stringify(prepared, null, getIndentUnit(indent)),
                "formatted node JSON",
              );
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[#141414]/85 hover:bg-[#1856FF]/10 hover:text-[#1856FF] dark:text-white/85 dark:hover:text-[#7ab0ff]"
          >
            <span>Copy Formatted JSON</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const prepared =
                sortOrder === "none"
                  ? contextMenu.row.value
                  : sortJsonKeys(contextMenu.row.value, sortOrder);
              void copyWithFeedback(
                `min:${contextMenu.row.path}`,
                JSON.stringify(prepared),
                "minified node JSON",
              );
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[#141414]/85 hover:bg-[#1856FF]/10 hover:text-[#1856FF] dark:text-white/85 dark:hover:text-[#7ab0ff]"
          >
            <span>Copy Minified JSON</span>
          </button>

          <hr className="my-1 border-black/8 dark:border-white/10" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void copyWithFeedback(
                `jp:${contextMenu.row.path}`,
                contextMenu.row.path,
                "JSONPath",
              );
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[#141414]/85 hover:bg-[#1856FF]/10 hover:text-[#1856FF] dark:text-white/85 dark:hover:text-[#7ab0ff]"
          >
            <span>Copy JSONPath</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const ptr = formatJsonPointer(
                parseJsonPathSegments(contextMenu.row.path),
              );
              void copyWithFeedback(
                `ptr:${contextMenu.row.path}`,
                ptr || "/",
                "JSON Pointer",
              );
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[#141414]/85 hover:bg-[#1856FF]/10 hover:text-[#1856FF] dark:text-white/85 dark:hover:text-[#7ab0ff]"
          >
            <span>Copy JSON Pointer</span>
          </button>

          {contextMenu.row.hasChildren && (
            <>
              <hr className="my-1 border-black/8 dark:border-white/10" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const segs = parseJsonPathSegments(contextMenu.row.path);
                  setExpandedPaths((prev) =>
                    collectSubtreeExpandPaths(
                      contextMenu.row.value,
                      segs,
                      true,
                      prev,
                    ),
                  );
                  setContextMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[#141414]/85 hover:bg-[#1856FF]/10 hover:text-[#1856FF] dark:text-white/85 dark:hover:text-[#7ab0ff]"
              >
                <span>Expand Subtree</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const segs = parseJsonPathSegments(contextMenu.row.path);
                  setExpandedPaths((prev) =>
                    collectSubtreeExpandPaths(
                      contextMenu.row.value,
                      segs,
                      false,
                      prev,
                    ),
                  );
                  setContextMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[#141414]/85 hover:bg-[#1856FF]/10 hover:text-[#1856FF] dark:text-white/85 dark:hover:text-[#7ab0ff]"
              >
                <span>Collapse Subtree</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  focusSubtree(contextMenu.row.path);
                  setContextMenu(null);
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[#141414]/85 hover:bg-[#1856FF]/10 hover:text-[#1856FF] dark:text-white/85 dark:hover:text-[#7ab0ff]"
              >
                <span>Focus Subtree</span>
              </button>
            </>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setInspectedRow(contextMenu.row);
              setContextMenu(null);
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[#141414]/85 hover:bg-[#1856FF]/10 hover:text-[#1856FF] dark:text-white/85 dark:hover:text-[#7ab0ff]"
          >
            <span>Inspect Full Value</span>
          </button>
        </div>
      )}

      {/* Node Inspector Modal Dialog */}
      <Dialog
        open={inspectedRow !== null}
        onOpenChange={(open) => {
          if (!open) setInspectedRow(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-mono text-base">
              <span>Node Inspector</span>
              {inspectedRow && (
                <span className="rounded-md bg-[#1856FF]/12 px-2 py-0.5 text-xs font-semibold text-[#1856FF] dark:text-[#7ab0ff]">
                  {inspectedRow.type}
                </span>
              )}
            </DialogTitle>
            <DialogDescription className="font-mono text-xs break-all">
              {inspectedRow?.path}
            </DialogDescription>
          </DialogHeader>

          {inspectedRow && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {inspectedRow.key !== null && (
                  <button
                    type="button"
                    onClick={() =>
                      copyWithFeedback(
                        "modal-key",
                        inspectedRow.key!,
                        "node key",
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-black/10 px-2.5 py-1 font-medium hover:border-[#1856FF]/40 dark:border-white/15"
                  >
                    <Copy className="size-3" aria-hidden="true" /> Copy Key
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const txt =
                      typeof inspectedRow.value === "string"
                        ? inspectedRow.value
                        : JSON.stringify(
                            inspectedRow.value,
                            null,
                            getIndentUnit(indent),
                          );
                    void copyWithFeedback("modal-val", txt, "node value");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1856FF] px-3 py-1 font-semibold text-white hover:bg-[#0E4ADB]"
                >
                  <Copy className="size-3" aria-hidden="true" /> Copy Value
                </button>
                <button
                  type="button"
                  onClick={() =>
                    copyWithFeedback(
                      "modal-path",
                      inspectedRow.path,
                      "JSONPath",
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-black/10 px-2.5 py-1 font-medium hover:border-[#1856FF]/40 dark:border-white/15"
                >
                  <Copy className="size-3" aria-hidden="true" /> Copy JSONPath
                </button>
              </div>

              <pre
                data-lenis-prevent
                tabIndex={0}
                className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-black/10 bg-black/[0.03] p-4 font-mono text-xs leading-relaxed text-[#141414] dark:border-white/10 dark:bg-black/40 dark:text-white/90"
              >
                <code>
                  {typeof inspectedRow.value === "string"
                    ? inspectedRow.value
                    : JSON.stringify(
                        sortOrder === "none"
                          ? inspectedRow.value
                          : sortJsonKeys(
                              inspectedRow.value as JsonObject,
                              sortOrder,
                            ),
                        null,
                        getIndentUnit(indent),
                      )}
                </code>
              </pre>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Screen reader live region */}
      <p role="status" aria-live="polite" className="sr-only">
        {liveMessage}
      </p>
    </div>
  );
}
