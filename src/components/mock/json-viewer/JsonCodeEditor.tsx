"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  Braces,
  Check,
  Code2,
  Copy,
  Eraser,
  FileJson,
  Minimize2,
  WrapText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getIndentUnit } from "./lib/jsonParser";
import type { IndentOption, JsonSyntaxErrorInfo } from "./lib/types";
import { copyTextToClipboard } from "./lib/clipboard";
import { toast } from "@/store/toastStore";

const HIGHLIGHT_MAX_CHARS = 150_000;
const HIGHLIGHT_MAX_LINES = 4_000;
const LINE_HEIGHT_PX = 20;
const EDITOR_PADDING_TOP = 14;
const OVERSCAN_LINES = 12;

export interface JsonCodeEditorHandle {
  scrollToLine: (line: number, column?: number) => void;
  focus: () => void;
}

interface JsonCodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  indent: IndentOption;
  error: JsonSyntaxErrorInfo | null;
  hasValidData: boolean;
  canFormat: boolean;
  onFormat: () => void;
  onMinify: () => void;
  onClear: () => void;
  onLoadSample?: () => void;
  onTriggerUpload?: () => void;
  onOpenUrlDialog?: () => void;
  onIndentChange: (indent: IndentOption) => void;
  fileName: string | null;
  isLargeFileMode?: boolean;
}

type TokenKind =
  | "key"
  | "string"
  | "number"
  | "boolean"
  | "null"
  | "punct"
  | "plain";

const TOKEN_CLASSES: Record<TokenKind, string> = {
  key: "text-[#1856FF] dark:text-[#7ab0ff]",
  string: "text-[#047857] dark:text-[#34d399]",
  number: "text-[#b45309] dark:text-[#fbbf24]",
  boolean: "text-[#7c3aed] dark:text-[#c084fc]",
  null: "text-[#be123c] dark:text-[#fb7185]",
  punct: "text-[#141414]/45 dark:text-white/45",
  plain: "text-[#141414] dark:text-white/90",
};

const JSON_TOKEN_RE =
  /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}\[\],:]/g;

function highlightJsonContent(raw: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let keyCounter = 0;

  JSON_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = JSON_TOKEN_RE.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(raw.slice(lastIndex, match.index));
    }

    const full = match[0];
    const quoted = match[1];
    const colonSuffix = match[2];
    const keyword = match[3];

    if (quoted !== undefined) {
      if (colonSuffix !== undefined) {
        nodes.push(
          <span key={keyCounter++} className={TOKEN_CLASSES.key}>
            {quoted}
          </span>,
        );
        if (colonSuffix.length > 1) {
          nodes.push(colonSuffix.slice(0, -1));
        }
        nodes.push(
          <span key={keyCounter++} className={TOKEN_CLASSES.punct}>
            :
          </span>,
        );
      } else {
        nodes.push(
          <span key={keyCounter++} className={TOKEN_CLASSES.string}>
            {quoted}
          </span>,
        );
      }
    } else if (keyword === "true" || keyword === "false") {
      nodes.push(
        <span key={keyCounter++} className={TOKEN_CLASSES.boolean}>
          {full}
        </span>,
      );
    } else if (keyword === "null") {
      nodes.push(
        <span key={keyCounter++} className={TOKEN_CLASSES.null}>
          {full}
        </span>,
      );
    } else if (
      full === "{" ||
      full === "}" ||
      full === "[" ||
      full === "]" ||
      full === "," ||
      full === ":"
    ) {
      nodes.push(
        <span key={keyCounter++} className={TOKEN_CLASSES.punct}>
          {full}
        </span>,
      );
    } else {
      nodes.push(
        <span key={keyCounter++} className={TOKEN_CLASSES.number}>
          {full}
        </span>,
      );
    }

    lastIndex = JSON_TOKEN_RE.lastIndex;
  }

  if (lastIndex < raw.length) {
    nodes.push(raw.slice(lastIndex));
  }
  if (raw.endsWith("\n")) {
    nodes.push("\n");
  }
  return nodes;
}

function getCursorLineAndCol(text: string, pos: number): { line: number; col: number } {
  const clamped = Math.max(0, Math.min(pos, text.length));
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < clamped; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      lineStart = i + 1;
    }
  }
  return { line, col: clamped - lineStart + 1 };
}

export const JsonCodeEditor = forwardRef<
  JsonCodeEditorHandle,
  JsonCodeEditorProps
>(function JsonCodeEditor(
  {
    value,
    onChange,
    indent,
    error,
    canFormat,
    onFormat,
    onMinify,
    onClear,
    onLoadSample,
    onTriggerUpload,
    onOpenUrlDialog,
    onIndentChange,
    fileName,
  },
  ref,
) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(420);
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });
  const [wrapEditor, setWrapEditor] = useState(false);
  const [showGoToLine, setShowGoToLine] = useState(false);
  const [goToLineInput, setGoToLineInput] = useState("");
  const [copiedRaw, setCopiedRaw] = useState(false);

  const lineCount = useMemo(() => {
    if (!value) return 1;
    let count = 1;
    for (let i = 0; i < value.length; i++) {
      if (value.charCodeAt(i) === 10) count++;
    }
    return count;
  }, [value]);

  const isSingleLongLine = useMemo(() => {
    return value.length > 350 && lineCount <= 2;
  }, [value.length, lineCount]);

  const highlightEnabled =
    value.length > 0 &&
    value.length <= HIGHLIGHT_MAX_CHARS &&
    lineCount <= HIGHLIGHT_MAX_LINES &&
    !wrapEditor;

  const highlightedNodes = useMemo(() => {
    if (!highlightEnabled) return null;
    return highlightJsonContent(value);
  }, [highlightEnabled, value]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const nextH = Math.round(entry.contentRect.height);
        setViewportHeight((prev) => (Math.abs(prev - nextH) > 2 ? nextH : prev));
      }
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const syncScroll = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = ta.scrollTop;
      highlightRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
    setScrollTop(ta.scrollTop);
  }, []);

  const updateCaretMetrics = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    setCursorPos(getCursorLineAndCol(ta.value, ta.selectionStart));
  }, []);

  const scrollToLineImpl = useCallback(
    (targetLine: number, targetColumn = 1) => {
      const ta = textareaRef.current;
      if (!ta) return;
      const lines = value.split("\n");
      const clampedLine = Math.max(1, Math.min(targetLine, lines.length));
      let offset = 0;
      for (let i = 0; i < clampedLine - 1; i++) {
        offset += lines[i]!.length + 1;
      }
      const lineLen = lines[clampedLine - 1]?.length ?? 0;
      offset += Math.max(0, Math.min(targetColumn - 1, lineLen));

      ta.focus();
      ta.setSelectionRange(offset, offset);
      const top = Math.max(0, (clampedLine - 4) * LINE_HEIGHT_PX);
      ta.scrollTop = top;
      syncScroll();
      setCursorPos({ line: clampedLine, col: Math.max(1, targetColumn) });
    },
    [value, syncScroll],
  );

  useImperativeHandle(
    ref,
    () => ({
      scrollToLine: scrollToLineImpl,
      focus: () => textareaRef.current?.focus(),
    }),
    [scrollToLineImpl],
  );

  const handleCopyRaw = async () => {
    if (!value) return;
    const ok = await copyTextToClipboard(value);
    if (ok) {
      setCopiedRaw(true);
      toast({ variant: "success", message: "Raw editor text copied." });
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedRaw(false), 1800);
    } else {
      toast({ variant: "error", message: "Could not access clipboard." });
    }
  };

  const handleJumpSubmit = () => {
    const num = Number.parseInt(goToLineInput, 10);
    if (!Number.isFinite(num)) return;
    scrollToLineImpl(num, 1);
    setShowGoToLine(false);
    setGoToLineInput("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    const ta = e.currentTarget;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const indentUnit = getIndentUnit(indent);

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "g") {
      e.preventDefault();
      setShowGoToLine(true);
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "f") {
      e.preventDefault();
      if (canFormat) onFormat();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "m") {
      e.preventDefault();
      if (canFormat) onMinify();
      return;
    }

    if (e.key === "Tab") {
      e.preventDefault();
      if (start === end && !e.shiftKey) {
        const next = value.slice(0, start) + indentUnit + value.slice(end);
        onChange(next);
        requestAnimationFrame(() => {
          ta.setSelectionRange(start + indentUnit.length, start + indentUnit.length);
          updateCaretMetrics();
        });
        return;
      }

      // Multi-line or Shift+Tab indent/outdent
      const blockStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
      const rawBlockEnd = value.indexOf("\n", end);
      const blockEnd = rawBlockEnd === -1 ? value.length : rawBlockEnd;
      const lines = value.slice(blockStart, blockEnd).split("\n");

      let firstLineDelta = 0;
      let totalDelta = 0;
      const updated = lines.map((lineText, idx) => {
        if (e.shiftKey) {
          let removed = 0;
          if (lineText.startsWith(indentUnit)) {
            removed = indentUnit.length;
          } else if (lineText.startsWith("\t")) {
            removed = 1;
          } else {
            const spaces = /^ {1,4}/.exec(lineText)?.[0].length ?? 0;
            removed = Math.min(spaces, indentUnit.length);
          }
          if (idx === 0) firstLineDelta = -removed;
          totalDelta -= removed;
          return lineText.slice(removed);
        }
        if (idx === 0) firstLineDelta = indentUnit.length;
        totalDelta += indentUnit.length;
        return indentUnit + lineText;
      });

      const next =
        value.slice(0, blockStart) + updated.join("\n") + value.slice(blockEnd);
      onChange(next);
      requestAnimationFrame(() => {
        const newStart = Math.max(blockStart, start + firstLineDelta);
        const newEnd = Math.max(newStart, end + totalDelta);
        ta.setSelectionRange(newStart, newEnd);
        updateCaretMetrics();
      });
      return;
    }

    // Auto-pair quotes and brackets when typing without selection
    const pairs: Record<string, string> = {
      "{": "}",
      "[": "]",
      '"': '"',
    };
    const nextChar = value[end];
    if (
      start === end &&
      e.key in pairs &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      if (e.key === '"' && nextChar === '"') {
        e.preventDefault();
        ta.setSelectionRange(start + 1, start + 1);
        return;
      }
      if (!nextChar || /[\s,\]}:]/.test(nextChar)) {
        e.preventDefault();
        const close = pairs[e.key]!;
        const next = value.slice(0, start) + e.key + close + value.slice(end);
        onChange(next);
        requestAnimationFrame(() => {
          ta.setSelectionRange(start + 1, start + 1);
          updateCaretMetrics();
        });
        return;
      }
    }

    // Skip over matching closing bracket if already present
    if (
      start === end &&
      (e.key === "}" || e.key === "]") &&
      nextChar === e.key
    ) {
      e.preventDefault();
      ta.setSelectionRange(start + 1, start + 1);
      return;
    }

    // Smart Enter indentation
    if (e.key === "Enter" && start === end) {
      const lineStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
      const lineBefore = value.slice(lineStart, start);
      const leadingWs = /^[\t ]*/.exec(lineBefore)?.[0] ?? "";
      const prevChar = value[start - 1];
      const opensBlock = prevChar === "{" || prevChar === "[";
      const closesImmediately =
        (prevChar === "{" && nextChar === "}") ||
        (prevChar === "[" && nextChar === "]");

      if (opensBlock || leadingWs.length > 0) {
        e.preventDefault();
        const extra = opensBlock ? indentUnit : "";
        const insert = closesImmediately
          ? `\n${leadingWs}${extra}\n${leadingWs}`
          : `\n${leadingWs}${extra}`;
        const next = value.slice(0, start) + insert + value.slice(end);
        const caretTarget = start + 1 + leadingWs.length + extra.length;
        onChange(next);
        requestAnimationFrame(() => {
          ta.setSelectionRange(caretTarget, caretTarget);
          updateCaretMetrics();
        });
      }
    }
  };

  // Virtualized line numbers window
  const firstVisibleLine = Math.max(
    1,
    Math.floor(Math.max(0, scrollTop - EDITOR_PADDING_TOP) / LINE_HEIGHT_PX) +
      1 -
      OVERSCAN_LINES,
  );
  const visibleLineSpan =
    Math.ceil(viewportHeight / LINE_HEIGHT_PX) + OVERSCAN_LINES * 2;
  const lastVisibleLine = Math.min(
    lineCount,
    firstVisibleLine + visibleLineSpan,
  );

  const visibleLineIndices = useMemo(() => {
    const arr: number[] = [];
    for (let i = firstVisibleLine; i <= lastVisibleLine; i++) {
      arr.push(i);
    }
    return arr;
  }, [firstVisibleLine, lastVisibleLine]);

  const gutterWidthCh = Math.max(3, String(lineCount).length + 1);
  const tabSizeValue = indent === "4" ? 4 : indent === "tab" ? 4 : 2;
  const showFixedLineGutter = !wrapEditor;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] dark:bg-[#0f1018]/90">
      {/* Editor Header Toolbar */}
      <div
        role="toolbar"
        aria-label="JSON Editor Actions"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-black/8 bg-black/[0.02] px-3 py-2 dark:border-white/10 dark:bg-white/[0.02]"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#141414] dark:text-white">
            <Code2 className="size-3.5 text-[#1856FF]" aria-hidden="true" />
            <span>JSON Input</span>
          </span>
          {fileName && (
            <span
              className="max-w-36 truncate rounded-md border border-[#1856FF]/20 bg-[#1856FF]/8 px-2 py-0.5 font-mono text-[11px] text-[#1856FF] dark:text-[#7ab0ff]"
              title={fileName}
            >
              {fileName}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Formatting and file actions">
          <label htmlFor="json-indent-select" className="sr-only">
            Indentation style
          </label>
          <select
            id="json-indent-select"
            value={indent}
            onChange={(e) => onIndentChange(e.target.value as IndentOption)}
            className="h-7 rounded-lg border border-black/10 bg-[var(--surface)] px-2 font-mono text-[11px] font-medium text-[#141414]/80 outline-none transition-colors hover:border-[#1856FF]/40 focus-visible:ring-2 focus-visible:ring-[#1856FF]/50 dark:border-white/12 dark:bg-white/5 dark:text-white/80"
            title="Indentation size"
          >
            <option value="2">2 spaces</option>
            <option value="4">4 spaces</option>
            <option value="tab">Tab</option>
          </select>

          <button
            type="button"
            onClick={onFormat}
            disabled={!canFormat}
            title="Format / Beautify JSON (Ctrl+Shift+F)"
            className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-[#1856FF]/25 bg-[#1856FF]/10 px-2.5 py-1 text-xs font-semibold text-[#1856FF] transition-colors hover:bg-[#1856FF]/18 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-[#7ab0ff] dark:hover:bg-[#1856FF]/25"
          >
            <Braces className="size-3.5" aria-hidden="true" />
            <span>Format</span>
          </button>

          <button
            type="button"
            onClick={onMinify}
            disabled={!canFormat}
            title="Minify / Compact JSON (Ctrl+Shift+M)"
            className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-black/10 bg-transparent px-2 py-1 text-xs font-medium text-[#141414]/75 transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:text-white/75 dark:hover:bg-white/8"
          >
            <Minimize2 className="size-3.5" aria-hidden="true" />
            <span>Minify</span>
          </button>

          <span role="separator" aria-orientation="vertical" className="mx-0.5 h-4 w-px bg-black/10 dark:bg-white/10" />

          <button
            type="button"
            aria-pressed={wrapEditor}
            onClick={() => setWrapEditor((w) => !w)}
            title="Toggle line wrapping in editor"
            aria-label="Toggle word wrap"
            className={cn(
              "inline-flex min-h-7 min-w-7 items-center justify-center rounded-lg border px-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50",
              wrapEditor
                ? "border-[#1856FF]/40 bg-[#1856FF]/12 text-[#1856FF] dark:text-[#7ab0ff]"
                : "border-black/10 text-[#141414]/65 hover:bg-black/5 dark:border-white/10 dark:text-white/65 dark:hover:bg-white/8",
            )}
          >
            <WrapText className="size-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleCopyRaw}
            disabled={!value}
            aria-label="Copy raw JSON text"
            title="Copy raw input"
            className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-lg border border-black/10 px-1.5 text-xs text-[#141414]/65 transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:text-white/65 dark:hover:bg-white/8"
          >
            {copiedRaw ? (
              <Check className="size-3.5 text-[#07CA6B]" aria-hidden="true" />
            ) : (
              <Copy className="size-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onClear}
            disabled={!value}
            aria-label="Clear JSON input"
            title="Clear input"
            className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-lg border border-black/10 px-1.5 text-xs text-[#141414]/65 transition-colors hover:border-[#EA2143]/40 hover:bg-[#EA2143]/8 hover:text-[#EA2143] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:text-white/65"
          >
            <Eraser className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Go to Line Prompt */}
      {showGoToLine && (
        <div className="flex items-center gap-2 border-b border-black/8 bg-[#1856FF]/6 px-3 py-1.5 text-xs dark:border-white/10 dark:bg-[#1856FF]/10">
          <label htmlFor="json-goto-line" className="font-medium text-[#141414]/75 dark:text-white/75">
            Go to line:
          </label>
          <input
            id="json-goto-line"
            type="number"
            min={1}
            max={lineCount}
            autoFocus
            value={goToLineInput}
            onChange={(e) => setGoToLineInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleJumpSubmit();
              if (e.key === "Escape") {
                setShowGoToLine(false);
                setGoToLineInput("");
              }
            }}
            placeholder={`1–${lineCount}`}
            className="w-20 rounded-md border border-[#1856FF]/35 bg-[var(--surface)] px-2 py-0.5 font-mono text-xs text-[#141414] outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:text-white"
          />
          <button
            type="button"
            onClick={handleJumpSubmit}
            className="rounded-md bg-[#1856FF] px-2.5 py-0.5 font-semibold text-white hover:bg-[#0E4ADB]"
          >
            Jump
          </button>
          <button
            type="button"
            onClick={() => setShowGoToLine(false)}
            className="ml-auto text-[#141414]/60 hover:text-[#141414] dark:text-white/60 dark:hover:text-white"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Helpful banner when minified single-line JSON is pasted */}
      {isSingleLongLine && canFormat && (
        <div className="flex items-center justify-between gap-2 border-b border-[#1856FF]/15 bg-[#1856FF]/6 px-3 py-1.5 text-xs text-[#141414]/80 dark:border-[#1856FF]/25 dark:bg-[#1856FF]/12 dark:text-white/80">
          <span className="truncate">
            Minified single-line JSON detected ({value.length.toLocaleString()} chars).
          </span>
          <button
            type="button"
            onClick={onFormat}
            className="shrink-0 rounded-md bg-[#1856FF] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[#0E4ADB]"
          >
            Format Now
          </button>
        </div>
      )}

      {/* Large File Fast-Mode Notice */}
      {value.length > HIGHLIGHT_MAX_CHARS && (
        <div className="flex items-center justify-between gap-2 border-b border-[#E89558]/25 bg-[#E89558]/10 px-3 py-1 text-[11px] text-[#9a5018] dark:text-[#fcd9a6]">
          <span>
            Large payload fast mode ({(value.length / 1024).toFixed(0)} KB) — editor syntax overlay paused for smooth typing; Tree &amp; Formatted views remain fully highlighted.
          </span>
        </div>
      )}

      {/* Main Code Surface */}
      <div
        ref={scrollerRef}
        data-lenis-prevent
        className="relative flex min-h-0 flex-1 overflow-hidden font-mono text-[13px] leading-[20px]"
      >
        {/* Virtualized Line Number Gutter */}
        {showFixedLineGutter && (
          <div
            ref={gutterRef}
            aria-hidden="true"
            className="shrink-0 select-none overflow-hidden border-r border-black/8 bg-black/[0.025] text-right font-mono text-[11px] leading-[20px] text-[#141414]/40 dark:border-white/8 dark:bg-black/25 dark:text-white/35"
            style={{ width: `${gutterWidthCh + 1.25}ch` }}
          >
            <div
              className="relative w-full"
              style={{ height: `${lineCount * LINE_HEIGHT_PX + EDITOR_PADDING_TOP * 2}px` }}
            >
              {visibleLineIndices.map((ln) => {
                const isErrorLine = error?.line === ln;
                const isActiveLine = cursorPos.line === ln;
                return (
                  <div
                    key={ln}
                    style={{
                      position: "absolute",
                      top: `${EDITOR_PADDING_TOP + (ln - 1) * LINE_HEIGHT_PX}px`,
                      left: 0,
                      right: 0,
                      height: `${LINE_HEIGHT_PX}px`,
                    }}
                    className={cn(
                      "pr-2.5 pl-1",
                      isErrorLine &&
                        "bg-[#EA2143]/15 font-bold text-[#EA2143] dark:bg-[#EA2143]/25 dark:text-[#ff7a90]",
                      !isErrorLine &&
                        isActiveLine &&
                        "font-semibold text-[#1856FF] dark:text-[#7ab0ff]",
                    )}
                  >
                    {ln}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Layered Editor Area */}
        <div className="relative min-w-0 flex-1 overflow-hidden">
          {/* Active / Error line horizontal guide bands */}
          {showFixedLineGutter && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >
              <div
                style={{
                  transform: `translateY(${EDITOR_PADDING_TOP + (cursorPos.line - 1) * LINE_HEIGHT_PX - scrollTop}px)`,
                  height: `${LINE_HEIGHT_PX}px`,
                }}
                className="absolute inset-x-0 bg-[#1856FF]/[0.04] dark:bg-white/[0.03]"
              />
              {error && (
                <div
                  style={{
                    transform: `translateY(${EDITOR_PADDING_TOP + (error.line - 1) * LINE_HEIGHT_PX - scrollTop}px)`,
                    height: `${LINE_HEIGHT_PX}px`,
                  }}
                  className="absolute inset-x-0 border-l-2 border-[#EA2143] bg-[#EA2143]/10 dark:bg-[#EA2143]/15"
                />
              )}
            </div>
          )}

          {/* Syntax-highlighted backdrop */}
          {highlightEnabled && highlightedNodes && (
            <pre
              ref={highlightRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre bg-transparent px-3.5 py-[14px] font-mono text-[13px] leading-[20px]"
              style={{ tabSize: tabSizeValue }}
            >
              <code>{highlightedNodes}</code>
            </pre>
          )}

          {/* Interactive Textarea */}
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              updateCaretMetrics();
            }}
            onScroll={syncScroll}
            onKeyDown={handleKeyDown}
            onClick={updateCaretMetrics}
            onKeyUp={updateCaretMetrics}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-label="JSON raw input editor"
            aria-invalid={error ? "true" : "false"}
            aria-describedby={error ? "json-syntax-error-banner" : undefined}
            placeholder={'{\n  "paste": "your JSON here",\n  "or": ["drop a .json file", "load a sample", "fetch a URL"]\n}'}
            className={cn(
              "relative z-10 h-full w-full resize-none border-0 bg-transparent px-3.5 py-[14px] font-mono text-[13px] leading-[20px] outline-none overscroll-contain placeholder:text-[#141414]/30 dark:placeholder:text-white/25",
              wrapEditor ? "whitespace-pre-wrap break-all overflow-y-auto overflow-x-hidden" : "whitespace-pre overflow-auto",
              highlightEnabled
                ? "text-transparent caret-[#1856FF] selection:bg-[#1856FF]/20 dark:caret-[#7ab0ff] dark:selection:bg-[#1856FF]/35"
                : "text-[#141414] caret-[#1856FF] dark:text-white/90 dark:caret-[#7ab0ff]",
            )}
            style={{ tabSize: tabSizeValue }}
          />

          {/* Empty State Quick Actions Overlay */}
          {!value && (
            <div className="pointer-events-none absolute inset-x-4 bottom-4 z-20 flex flex-wrap items-center gap-2">
              {onLoadSample && (
                <button
                  type="button"
                  onClick={onLoadSample}
                  className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-[#1856FF]/25 bg-[var(--surface)]/95 px-3 py-1.5 text-xs font-semibold text-[#1856FF] shadow-sm backdrop-blur-md transition-colors hover:bg-[#1856FF]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:text-[#7ab0ff]"
                >
                  <FileJson className="size-3.5" aria-hidden="true" />
                  Load Sample JSON
                </button>
              )}
              {onTriggerUpload && (
                <button
                  type="button"
                  onClick={onTriggerUpload}
                  className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-black/12 bg-[var(--surface)]/95 px-3 py-1.5 text-xs font-medium text-[#141414]/80 shadow-sm backdrop-blur-md transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:border-white/15 dark:text-white/80 dark:hover:bg-white/10"
                >
                  <ArrowDownToLine className="size-3.5" aria-hidden="true" />
                  Upload .json File
                </button>
              )}
              {onOpenUrlDialog && (
                <button
                  type="button"
                  onClick={onOpenUrlDialog}
                  className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-black/12 bg-[var(--surface)]/95 px-3 py-1.5 text-xs font-medium text-[#141414]/80 shadow-sm backdrop-blur-md transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:border-white/15 dark:text-white/80 dark:hover:bg-white/10"
                >
                  Fetch URL
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Inline Syntax Error Banner with Jump-to-Error */}
      {error && (
        <div
          id="json-syntax-error-banner"
          role="alert"
          className="border-t border-[#EA2143]/30 bg-[#EA2143]/8 px-3 py-2 text-xs text-[#b91c1c] dark:border-[#EA2143]/35 dark:bg-[#EA2143]/14 dark:text-[#fda4af]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-[#EA2143]" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-semibold">
                  Syntax Error at Line {error.line}, Column {error.column}
                </p>
                <p className="mt-0.5 text-[11px] opacity-90">{error.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => scrollToLineImpl(error.line, error.column)}
              className="shrink-0 rounded-lg border border-[#EA2143]/35 bg-[#EA2143]/15 px-2.5 py-1 text-[11px] font-semibold text-[#991b1b] transition-colors hover:bg-[#EA2143]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA2143] dark:text-[#fecdd3]"
            >
              Jump to Ln {error.line}
            </button>
          </div>
          {error.snippet && (
            <pre className="mt-1.5 overflow-x-auto rounded-md bg-black/5 px-2.5 py-1.5 font-mono text-[11px] leading-4 text-[#141414]/85 dark:bg-black/35 dark:text-white/85">
              <code>
                {error.snippet}
                {"\n"}
                {" ".repeat(Math.max(0, error.pointerColumn - 1))}^
              </code>
            </pre>
          )}
        </div>
      )}

      {/* Editor Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/8 bg-black/[0.02] px-3 py-1.5 font-mono text-[11px] text-[#141414]/55 dark:border-white/10 dark:bg-white/[0.02] dark:text-white/50">
        <span>
          Ln {cursorPos.line}, Col {cursorPos.col} · {lineCount.toLocaleString()} lines
        </span>
        <button
          type="button"
          onClick={() => setShowGoToLine((s) => !s)}
          className="text-[11px] text-[#141414]/55 underline-offset-2 hover:text-[#1856FF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50 dark:text-white/50 dark:hover:text-[#7ab0ff]"
        >
          Ctrl+G Go to line
        </button>
      </div>
    </div>
  );
});
