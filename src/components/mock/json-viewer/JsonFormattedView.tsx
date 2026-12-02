"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Check,
  Copy,
  Download,
  FileCode2,
  Minimize2,
  WrapText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { copyTextToClipboard, downloadTextFile } from "./lib/clipboard";
import { formatJsonString, minifyJsonString } from "./lib/jsonParser";
import { calcScrollChunk, computeVirtualWindow } from "./lib/virtualWindow";
import type { IndentOption, JsonValue, SortOrder } from "./lib/types";
import { toast } from "@/store/toastStore";

const LINE_HEIGHT_PX = 20;
const CHUNK_ROWS = 10;
const OVERSCAN_ROWS = 30;
const VIRTUALIZE_THRESHOLD = 300;

interface JsonFormattedViewProps {
  data: JsonValue;
  indent: IndentOption;
  sortOrder: SortOrder;
  fileName: string | null;
}

const JSON_LINE_TOKEN_RE =
  /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}\[\],:]/g;

function highlightSingleLine(line: string): ReactNode {
  if (!line || line.length > 4000) {
    return (
      <span className="text-[#141414] dark:text-white/90">{line}</span>
    );
  }
  const nodes: ReactNode[] = [];
  let last = 0;
  let k = 0;
  JSON_LINE_TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = JSON_LINE_TOKEN_RE.exec(line)) !== null) {
    if (m.index > last) nodes.push(line.slice(last, m.index));
    const full = m[0];
    const quoted = m[1];
    const colon = m[2];
    const kw = m[3];

    if (quoted !== undefined) {
      if (colon !== undefined) {
        nodes.push(
          <span key={k++} className="text-[#1856FF] dark:text-[#7ab0ff]">
            {quoted}
          </span>,
        );
        if (colon.length > 1) nodes.push(colon.slice(0, -1));
        nodes.push(
          <span key={k++} className="text-[#141414]/45 dark:text-white/45">
            :
          </span>,
        );
      } else {
        nodes.push(
          <span key={k++} className="text-[#047857] dark:text-[#34d399]">
            {quoted}
          </span>,
        );
      }
    } else if (kw === "true" || kw === "false") {
      nodes.push(
        <span key={k++} className="text-[#7c3aed] dark:text-[#c084fc]">
          {full}
        </span>,
      );
    } else if (kw === "null") {
      nodes.push(
        <span key={k++} className="italic text-[#be123c] dark:text-[#fb7185]">
          {full}
        </span>,
      );
    } else if (/^[{}\[\],:]$/.test(full)) {
      nodes.push(
        <span key={k++} className="text-[#141414]/45 dark:text-white/45">
          {full}
        </span>,
      );
    } else {
      nodes.push(
        <span key={k++} className="text-[#b45309] dark:text-[#fbbf24]">
          {full}
        </span>,
      );
    }
    last = JSON_LINE_TOKEN_RE.lastIndex;
  }
  if (last < line.length) nodes.push(line.slice(last));
  return nodes;
}

export default function JsonFormattedView({
  data,
  indent,
  sortOrder,
  fileName,
}: JsonFormattedViewProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const [mode, setMode] = useState<"beautified" | "minified">("beautified");
  const [wrap, setWrap] = useState(false);
  const [copiedType, setCopiedType] = useState<"formatted" | "minified" | null>(
    null,
  );
  const [scrollChunk, setScrollChunk] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(460);

  const outputText = useMemo(() => {
    return mode === "beautified"
      ? formatJsonString(data, indent, sortOrder)
      : minifyJsonString(data, sortOrder);
  }, [data, indent, sortOrder, mode]);

  const lines = useMemo(() => outputText.split("\n"), [outputText]);

  useEffect(() => {
    const el = scrollerRef.current;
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

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const handleScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = scrollerRef.current;
      if (!el) return;
      const nextChunk = calcScrollChunk(el.scrollTop, LINE_HEIGHT_PX, CHUNK_ROWS);
      setScrollChunk((prev) => (prev === nextChunk ? prev : nextChunk));
    });
  }, []);

  const handleModeChange = useCallback((nextMode: "beautified" | "minified") => {
    setMode(nextMode);
    if (scrollerRef.current) {
      scrollerRef.current.scrollTop = 0;
    }
    setScrollChunk(0);
  }, []);

  const handleCopy = async (kind: "formatted" | "minified") => {
    const text =
      kind === "formatted"
        ? formatJsonString(data, indent, sortOrder)
        : minifyJsonString(data, sortOrder);
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedType(kind);
      toast({
        variant: "success",
        message: `Copied ${kind} JSON (${text.length.toLocaleString()} chars).`,
      });
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedType(null), 1800);
    } else {
      toast({ variant: "error", message: "Could not copy to clipboard." });
    }
  };

  const handleDownload = (kind: "formatted" | "minified") => {
    const text =
      kind === "formatted"
        ? formatJsonString(data, indent, sortOrder)
        : minifyJsonString(data, sortOrder);
    const baseName = (fileName ?? "data.json").replace(/\.json$/i, "");
    const targetName =
      kind === "minified" ? `${baseName}.min.json` : `${baseName}.formatted.json`;
    downloadTextFile(text, targetName);
    toast({ variant: "success", message: `Downloaded ${targetName}` });
  };

  const vWindow = useMemo(() => {
    if (wrap) {
      return {
        virtualized: false,
        startIdx: 0,
        endIdx: Math.min(lines.length, 1500),
        offsetY: 0,
        totalHeight: lines.length * LINE_HEIGHT_PX,
      };
    }
    return computeVirtualWindow({
      totalCount: lines.length,
      itemHeight: LINE_HEIGHT_PX,
      scrollChunk,
      chunkRows: CHUNK_ROWS,
      viewportHeight,
      overscanRows: OVERSCAN_ROWS,
      virtualizeThreshold: VIRTUALIZE_THRESHOLD,
    });
  }, [wrap, lines.length, scrollChunk, viewportHeight]);

  const visibleSlice = useMemo(
    () => lines.slice(vWindow.startIdx, vWindow.endIdx),
    [lines, vWindow.startIdx, vWindow.endIdx],
  );
  const gutterWidthCh = Math.max(3, String(lines.length).length + 1);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* Toolbar */}
      <div
        role="toolbar"
        aria-label="Formatted output actions"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-black/8 bg-black/[0.02] px-3 py-2 dark:border-white/10 dark:bg-white/[0.02]"
      >
        <div className="flex items-center gap-1 rounded-lg border border-black/10 bg-[var(--surface)] p-0.5 dark:border-white/10 dark:bg-white/5">
          <button
            type="button"
            onClick={() => handleModeChange("beautified")}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors",
              mode === "beautified"
                ? "bg-[#1856FF] text-white"
                : "text-[#141414]/70 hover:text-[#141414] dark:text-white/70 dark:hover:text-white",
            )}
          >
            <FileCode2 className="size-3.5" aria-hidden="true" />
            Beautified
          </button>
          <button
            type="button"
            onClick={() => handleModeChange("minified")}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors",
              mode === "minified"
                ? "bg-[#1856FF] text-white"
                : "text-[#141414]/70 hover:text-[#141414] dark:text-white/70 dark:hover:text-white",
            )}
          >
            <Minimize2 className="size-3.5" aria-hidden="true" />
            Minified
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            aria-pressed={wrap}
            onClick={() => setWrap((w) => !w)}
            title="Toggle line wrap"
            className={cn(
              "inline-flex min-h-7 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
              wrap
                ? "border-[#1856FF]/40 bg-[#1856FF]/12 text-[#1856FF] dark:text-[#7ab0ff]"
                : "border-black/10 bg-[var(--surface)] text-[#141414]/75 dark:border-white/10 dark:bg-white/5 dark:text-white/75",
            )}
          >
            <WrapText className="size-3.5" aria-hidden="true" />
            Wrap
          </button>

          <button
            type="button"
            onClick={() => void handleCopy("formatted")}
            className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-black/10 bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[#141414]/80 hover:border-[#1856FF]/40 hover:text-[#1856FF] dark:border-white/10 dark:bg-white/5 dark:text-white/80"
          >
            {copiedType === "formatted" ? (
              <Check className="size-3 text-[#07CA6B]" aria-hidden="true" />
            ) : (
              <Copy className="size-3" aria-hidden="true" />
            )}
            Copy Formatted
          </button>

          <button
            type="button"
            onClick={() => void handleCopy("minified")}
            className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-black/10 bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[#141414]/80 hover:border-[#1856FF]/40 hover:text-[#1856FF] dark:border-white/10 dark:bg-white/5 dark:text-white/80"
          >
            {copiedType === "minified" ? (
              <Check className="size-3 text-[#07CA6B]" aria-hidden="true" />
            ) : (
              <Copy className="size-3" aria-hidden="true" />
            )}
            Copy Minified
          </button>

          <button
            type="button"
            onClick={() =>
              handleDownload(mode === "minified" ? "minified" : "formatted")
            }
            className="inline-flex min-h-7 items-center gap-1 rounded-lg bg-[#1856FF] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0E4ADB]"
          >
            <Download className="size-3" aria-hidden="true" />
            Download {mode === "minified" ? ".min.json" : ".json"}
          </button>
        </div>
      </div>

      {/* Code Display */}
      <div
        ref={scrollerRef}
        data-lenis-prevent
        onScroll={handleScroll}
        tabIndex={0}
        role="region"
        aria-label={`${mode === "beautified" ? "Formatted" : "Minified"} JSON output`}
        className="relative min-h-0 flex-1 overflow-auto overscroll-contain font-mono text-[12.5px] leading-[20px]"
        style={{ scrollbarGutter: "stable" }}
      >
        {!wrap ? (
          <div
            className="relative min-w-full w-max py-3"
            style={{
              height: vWindow.virtualized
                ? `${vWindow.totalHeight + 24}px`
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
              {visibleSlice.map((lineText, idx) => {
                const lineNum = vWindow.startIdx + idx + 1;
                return (
                  <div
                    key={lineNum}
                    style={{ height: `${LINE_HEIGHT_PX}px` }}
                    className="flex items-center hover:bg-black/[0.03] dark:hover:bg-white/[0.03]"
                  >
                    <span
                      aria-hidden="true"
                      style={{ width: `${gutterWidthCh + 1}ch` }}
                      className="shrink-0 select-none border-r border-black/8 pr-2.5 text-right text-[11px] text-[#141414]/35 dark:border-white/8 dark:text-white/30"
                    >
                      {lineNum}
                    </span>
                    <span className="whitespace-pre pl-3 pr-4">
                      {highlightSingleLine(lineText)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="py-3">
            {visibleSlice.map((lineText, idx) => (
              <div
                key={idx}
                className="flex items-start hover:bg-black/[0.03] dark:hover:bg-white/[0.03]"
              >
                <span
                  aria-hidden="true"
                  style={{ width: `${gutterWidthCh + 1}ch` }}
                  className="shrink-0 select-none border-r border-black/8 pr-2.5 text-right text-[11px] text-[#141414]/35 dark:border-white/8 dark:text-white/30"
                >
                  {idx + 1}
                </span>
                <span className="min-w-0 flex-1 whitespace-pre-wrap break-all pl-3 pr-4">
                  {highlightSingleLine(lineText)}
                </span>
              </div>
            ))}
            {lines.length > 1500 && wrap && (
              <p className="px-4 py-2 text-xs text-[#141414]/55 dark:text-white/55">
                Showing first 1,500 wrapped lines. Turn off Wrap to scroll all{" "}
                {lines.length.toLocaleString()} lines smoothly with virtualization.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-black/8 bg-black/[0.02] px-3 py-1.5 font-mono text-[11px] text-[#141414]/55 dark:border-white/10 dark:bg-white/[0.02] dark:text-white/50">
        <span>
          {lines.length.toLocaleString()} lines ·{" "}
          {outputText.length.toLocaleString()} chars
        </span>
        {sortOrder !== "none" && (
          <span className="text-[#1856FF] dark:text-[#7ab0ff]">
            Keys sorted ({sortOrder.toUpperCase()})
          </span>
        )}
      </div>
    </div>
  );
}
