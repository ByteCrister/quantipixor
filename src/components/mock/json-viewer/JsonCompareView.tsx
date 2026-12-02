"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eraser,
  FileDiff,
  Upload,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { copyTextToClipboard } from "./lib/clipboard";
import { diffJsonValues, formatDiffReport } from "./lib/jsonDiff";
import {
  formatJsonString,
  getIndentUnit,
  parseAndInspectJson,
} from "./lib/jsonParser";
import { COMPARE_SAMPLE_LEFT, COMPARE_SAMPLE_RIGHT } from "./lib/samples";
import type { DiffNode, IndentOption, JsonValue } from "./lib/types";
import { toast } from "@/store/toastStore";

interface JsonCompareViewProps {
  leftRaw: string;
  rightRaw: string;
  onLeftChange: (val: string) => void;
  onRightChange: (val: string) => void;
  indent: IndentOption;
  currentMainRaw: string;
}

function DiffTreeBranch({
  node,
  onlyChanges,
}: {
  node: DiffNode;
  onlyChanges: boolean;
}) {
  const [open, setOpen] = useState(node.depth < 3);

  if (onlyChanges && node.kind === "unchanged") {
    return null;
  }

  const hasChildren = Boolean(node.children && node.children.length > 0);

  const badgeStyles: Record<DiffNode["kind"], string> = {
    added: "bg-[#07CA6B]/15 text-[#05914d] border-[#07CA6B]/30 dark:text-[#8ef0c0]",
    removed: "bg-[#EA2143]/15 text-[#b91c1c] border-[#EA2143]/30 dark:text-[#fda4af]",
    modified: "bg-[#E89558]/18 text-[#9a5018] border-[#E89558]/35 dark:text-[#fcd9a6]",
    type_changed: "bg-[#7c3aed]/15 text-[#6d28d9] border-[#7c3aed]/30 dark:text-[#c4b5fd]",
    unchanged: "bg-black/5 text-[#141414]/50 border-black/10 dark:bg-white/5 dark:text-white/45 dark:border-white/10",
  };

  const badgeSymbol: Record<DiffNode["kind"], string> = {
    added: "+ added",
    removed: "- removed",
    modified: "~ modified",
    type_changed: "! type",
    unchanged: "= same",
  };

  const formatLeaf = (val: JsonValue | undefined) => {
    if (val === undefined) return "—";
    if (typeof val === "object" && val !== null) {
      return Array.isArray(val) ? `[${val.length} items]` : `{${Object.keys(val).length} keys}`;
    }
    return JSON.stringify(val);
  };

  return (
    <div className="flex flex-col">
      <div
        className={cn(
          "flex flex-wrap items-center gap-2 rounded-lg px-2 py-1.5 font-mono text-xs",
          node.kind === "added" && "bg-[#07CA6B]/[0.06]",
          node.kind === "removed" && "bg-[#EA2143]/[0.06]",
          node.kind === "modified" && !hasChildren && "bg-[#E89558]/[0.07]",
          node.kind === "type_changed" && "bg-[#7c3aed]/[0.07]",
        )}
        style={{ paddingLeft: `${8 + node.depth * 16}px` }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={open ? `Collapse ${node.key}` : `Expand ${node.key}`}
            className="inline-flex size-5 items-center justify-center rounded hover:bg-black/8 dark:hover:bg-white/10"
          >
            {open ? (
              <ChevronDown className="size-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="size-3.5" aria-hidden="true" />
            )}
          </button>
        ) : (
          <span className="inline-block size-5" aria-hidden="true" />
        )}

        <span className="font-semibold text-[#1856FF] dark:text-[#7ab0ff]">
          {node.key}
        </span>

        <span
          className={cn(
            "rounded border px-1.5 py-0.5 text-[10px] font-semibold",
            badgeStyles[node.kind],
          )}
        >
          {badgeSymbol[node.kind]}
        </span>

        {!hasChildren && (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-[11.5px]">
            {node.kind === "added" && (
              <span className="break-all text-[#05914d] dark:text-[#8ef0c0]">
                {formatLeaf(node.newValue)}
              </span>
            )}
            {node.kind === "removed" && (
              <span className="break-all line-through text-[#b91c1c] dark:text-[#fda4af]">
                {formatLeaf(node.oldValue)}
              </span>
            )}
            {(node.kind === "modified" || node.kind === "type_changed") && (
              <>
                <span className="break-all rounded bg-[#EA2143]/10 px-1.5 py-0.5 text-[#b91c1c] line-through dark:text-[#fda4af]">
                  {formatLeaf(node.oldValue)}
                </span>
                <span className="text-[#141414]/45 dark:text-white/45">→</span>
                <span className="break-all rounded bg-[#07CA6B]/10 px-1.5 py-0.5 text-[#05914d] dark:text-[#8ef0c0]">
                  {formatLeaf(node.newValue)}
                </span>
              </>
            )}
            {node.kind === "unchanged" && (
              <span className="truncate text-[#141414]/50 dark:text-white/45">
                {formatLeaf(node.newValue)}
              </span>
            )}
          </div>
        )}
      </div>

      {hasChildren && open && (
        <div>
          {node.children!.map((child) => (
            <DiffTreeBranch
              key={child.id}
              node={child}
              onlyChanges={onlyChanges}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function JsonCompareView({
  leftRaw,
  rightRaw,
  onLeftChange,
  onRightChange,
  indent,
  currentMainRaw,
}: JsonCompareViewProps) {
  const [onlyChanges, setOnlyChanges] = useState(true);
  const [copiedReport, setCopiedReport] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const leftFileRef = useRef<HTMLInputElement>(null);
  const rightFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const leftParsed = useMemo(() => parseAndInspectJson(leftRaw), [leftRaw]);
  const rightParsed = useMemo(() => parseAndInspectJson(rightRaw), [rightRaw]);

  const diffResult = useMemo(() => {
    if (leftParsed.status !== "valid" || rightParsed.status !== "valid") {
      return null;
    }
    return diffJsonValues(
      leftParsed.data as JsonValue,
      rightParsed.data as JsonValue,
    );
  }, [leftParsed, rightParsed]);

  const handleUploadSide =
    (setter: (val: string) => void) =>
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      const text = await file.text();
      setter(text);
    };

  const handleLoadCompareSample = () => {
    onLeftChange(COMPARE_SAMPLE_LEFT);
    onRightChange(COMPARE_SAMPLE_RIGHT);
    toast({ variant: "success", message: "Loaded sample diff documents." });
  };

  const handleSwap = () => {
    onLeftChange(rightRaw);
    onRightChange(leftRaw);
  };

  const handleFormatBoth = () => {
    if (leftParsed.status === "valid") {
      onLeftChange(
        formatJsonString(leftParsed.data as JsonValue, indent),
      );
    }
    if (rightParsed.status === "valid") {
      onRightChange(
        formatJsonString(rightParsed.data as JsonValue, indent),
      );
    }
  };

  const handleCopyReport = async () => {
    if (!diffResult) return;
    const report = formatDiffReport(diffResult.root, diffResult.summary);
    const ok = await copyTextToClipboard(report);
    if (ok) {
      setCopiedReport(true);
      toast({ variant: "success", message: "Copied structural diff report." });
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedReport(false), 1800);
    }
  };

  return (
    <div className="flex flex-col gap-4 p-4">
      {/* Top Compare Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleLoadCompareSample}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1856FF]/25 bg-[#1856FF]/10 px-3 py-1.5 text-xs font-semibold text-[#1856FF] hover:bg-[#1856FF]/18 dark:text-[#7ab0ff]"
          >
            <FileDiff className="size-3.5" aria-hidden="true" />
            Load Sample Diff
          </button>
          {currentMainRaw.trim() && (
            <button
              type="button"
              onClick={() => onLeftChange(currentMainRaw)}
              className="inline-flex items-center gap-1 rounded-xl border border-black/10 bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:border-[#1856FF]/40 dark:border-white/12 dark:bg-white/5"
            >
              Use Inspector JSON as Left
            </button>
          )}
          <button
            type="button"
            onClick={handleSwap}
            className="inline-flex items-center gap-1 rounded-xl border border-black/10 bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:border-[#1856FF]/40 dark:border-white/12 dark:bg-white/5"
          >
            <ArrowLeftRight className="size-3.5" aria-hidden="true" />
            Swap A ↔ B
          </button>
          <button
            type="button"
            onClick={handleFormatBoth}
            disabled={
              leftParsed.status !== "valid" && rightParsed.status !== "valid"
            }
            className="inline-flex items-center gap-1 rounded-xl border border-black/10 bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:border-[#1856FF]/40 disabled:opacity-40 dark:border-white/12 dark:bg-white/5"
          >
            <Braces className="size-3.5" aria-hidden="true" />
            Format Both
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#141414]/75 dark:text-white/75">
            <input
              type="checkbox"
              checked={onlyChanges}
              onChange={(e) => setOnlyChanges(e.target.checked)}
              className="rounded accent-[#1856FF]"
            />
            Show changes only
          </label>
          {diffResult && (
            <button
              type="button"
              onClick={() => void handleCopyReport()}
              className="inline-flex items-center gap-1 rounded-xl border border-black/10 bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold hover:border-[#1856FF]/40 dark:border-white/12 dark:bg-white/5"
            >
              {copiedReport ? (
                <Check className="size-3.5 text-[#07CA6B]" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5" aria-hidden="true" />
              )}
              Copy Diff Report
            </button>
          )}
        </div>
      </div>

      {/* Dual JSON Input Editors */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {[
          {
            label: "Original JSON (Left)",
            value: leftRaw,
            setter: onLeftChange,
            parsed: leftParsed,
            fileRef: leftFileRef,
            id: "compare-left-input",
          },
          {
            label: "Modified JSON (Right)",
            value: rightRaw,
            setter: onRightChange,
            parsed: rightParsed,
            fileRef: rightFileRef,
            id: "compare-right-input",
          },
        ].map((pane) => (
          <div
            key={pane.id}
            className="flex flex-col overflow-hidden rounded-2xl border border-black/10 bg-[var(--surface)] dark:border-white/12 dark:bg-white/[0.03]"
          >
            <div className="flex items-center justify-between border-b border-black/8 bg-black/[0.02] px-3 py-2 dark:border-white/10 dark:bg-white/[0.02]">
              <label
                htmlFor={pane.id}
                className="text-xs font-semibold text-[#141414] dark:text-white"
              >
                {pane.label}
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => pane.fileRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-md border border-black/10 px-2 py-0.5 text-[11px] hover:border-[#1856FF]/40 dark:border-white/12"
                >
                  <Upload className="size-3" aria-hidden="true" /> Upload
                </button>
                <button
                  type="button"
                  disabled={!pane.value}
                  onClick={() => pane.setter("")}
                  aria-label={`Clear ${pane.label}`}
                  className="inline-flex items-center rounded-md border border-black/10 p-1 text-[#141414]/60 hover:text-[#EA2143] disabled:opacity-40 dark:border-white/12 dark:text-white/60"
                >
                  <Eraser className="size-3" aria-hidden="true" />
                </button>
                <input
                  ref={pane.fileRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleUploadSide(pane.setter)}
                  className="sr-only"
                />
              </div>
            </div>

            <textarea
              id={pane.id}
              value={pane.value}
              onChange={(e) => pane.setter(e.target.value)}
              spellCheck={false}
              placeholder="Paste JSON document to compare…"
              data-lenis-prevent
              className="h-52 w-full resize-y bg-transparent p-3 font-mono text-xs leading-5 text-[#141414] outline-none overscroll-contain dark:text-white/90"
              style={{ tabSize: getIndentUnit(indent).length }}
            />

            {pane.parsed.status === "error" && pane.parsed.error && (
              <div
                role="alert"
                className="flex items-center gap-1.5 border-t border-[#EA2143]/25 bg-[#EA2143]/8 px-3 py-1.5 text-[11px] text-[#b91c1c] dark:text-[#fda4af]"
              >
                <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Ln {pane.parsed.error.line}, Col {pane.parsed.error.column}:{" "}
                  {pane.parsed.error.message}
                </span>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Structural Diff Result */}
      {diffResult ? (
        <div className="flex flex-col overflow-hidden rounded-2xl border border-black/10 bg-[var(--surface)] dark:border-white/12 dark:bg-white/[0.03]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/8 bg-black/[0.02] px-3.5 py-2.5 dark:border-white/10 dark:bg-white/[0.02]">
            <span className="text-xs font-bold text-[#141414] dark:text-white">
              Structural Comparison
            </span>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              <span className="rounded-full bg-[#07CA6B]/15 px-2.5 py-0.5 text-[#05914d] dark:text-[#8ef0c0]">
                +{diffResult.summary.added} added
              </span>
              <span className="rounded-full bg-[#EA2143]/15 px-2.5 py-0.5 text-[#b91c1c] dark:text-[#fda4af]">
                -{diffResult.summary.removed} removed
              </span>
              <span className="rounded-full bg-[#E89558]/20 px-2.5 py-0.5 text-[#9a5018] dark:text-[#fcd9a6]">
                ~{diffResult.summary.modified} modified
              </span>
              <span className="rounded-full bg-[#7c3aed]/15 px-2.5 py-0.5 text-[#6d28d9] dark:text-[#c4b5fd]">
                !{diffResult.summary.typeChanged} type changed
              </span>
            </div>
          </div>

          <div
            data-lenis-prevent
            className="max-h-[420px] overflow-auto overscroll-contain p-2.5"
          >
            {diffResult.summary.totalChanges === 0 ? (
              <div className="py-10 text-center text-xs font-medium text-[#05914d] dark:text-[#8ef0c0]">
                Both JSON documents are structurally identical.
              </div>
            ) : (
              <DiffTreeBranch
                node={diffResult.root}
                onlyChanges={onlyChanges}
              />
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-black/12 bg-[var(--surface)]/60 p-8 text-center text-xs text-[#141414]/55 dark:border-white/12 dark:text-white/55">
          Paste or load valid JSON in both Left and Right panes (or click{" "}
          <strong>Load Sample Diff</strong>) to inspect structural differences.
        </div>
      )}
    </div>
  );
}
