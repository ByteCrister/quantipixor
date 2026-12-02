"use client";

import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatByteSize } from "./lib/jsonParser";
import type { ParsedDocumentState } from "./lib/types";

interface JsonStatsBarProps {
  parsed: ParsedDocumentState;
  isParsing: boolean;
  onJumpToError?: (line: number, column: number) => void;
}

export default function JsonStatsBar({
  parsed,
  isParsing,
  onJumpToError,
}: JsonStatsBarProps) {
  const [showDetails, setShowDetails] = useState(false);

  const stats = parsed.stats;

  return (
    <div className="flex flex-col border-t border-black/8 bg-black/[0.02] px-3 py-2 text-xs dark:border-white/10 dark:bg-white/[0.02]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Validation & Duplicate Key Status */}
        <div className="flex flex-wrap items-center gap-2">
          {isParsing ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1856FF]/25 bg-[#1856FF]/10 px-2.5 py-0.5 font-medium text-[#1856FF] dark:text-[#7ab0ff]">
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              Parsing in background…
            </span>
          ) : parsed.status === "valid" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#07CA6B]/30 bg-[#07CA6B]/12 px-2.5 py-0.5 font-semibold text-[#05914d] dark:text-[#8ef0c0]">
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
              Valid JSON
              <span className="font-mono text-[10px] opacity-75">
                ({parsed.parseTimeMs.toFixed(1)} ms)
              </span>
            </span>
          ) : parsed.status === "error" && parsed.error ? (
            <button
              type="button"
              onClick={() =>
                onJumpToError?.(parsed.error!.line, parsed.error!.column)
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EA2143]/35 bg-[#EA2143]/12 px-2.5 py-0.5 font-semibold text-[#b91c1c] hover:bg-[#EA2143]/20 dark:text-[#fda4af]"
            >
              <AlertCircle className="size-3.5" aria-hidden="true" />
              Invalid JSON · Ln {parsed.error.line}, Col {parsed.error.column}
            </button>
          ) : (
            <span className="inline-flex items-center rounded-full border border-black/10 bg-black/[0.03] px-2.5 py-0.5 text-[#141414]/55 dark:border-white/10 dark:bg-white/5 dark:text-white/50">
              Empty input
            </span>
          )}

          {parsed.duplicateWarnings.length > 0 && (
            <button
              type="button"
              onClick={() => setShowDetails((s) => !s)}
              className="inline-flex items-center gap-1 rounded-full border border-[#E89558]/40 bg-[#E89558]/15 px-2.5 py-0.5 font-semibold text-[#9a5018] hover:bg-[#E89558]/25 dark:text-[#fcd9a6]"
              title="Duplicate keys detected (last value wins in JSON.parse)"
            >
              <AlertTriangle className="size-3" aria-hidden="true" />
              {parsed.duplicateWarnings.length} duplicate{" "}
              {parsed.duplicateWarnings.length === 1 ? "key" : "keys"}
            </button>
          )}
        </div>

        {/* Summary Metrics */}
        {stats && (
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#141414]/70 dark:text-white/65">
            <span>Size: {formatByteSize(stats.bytes)}</span>
            <span aria-hidden="true">·</span>
            <span>Lines: {stats.lines.toLocaleString()}</span>
            <span aria-hidden="true">·</span>
            <span>Depth: {stats.maxDepth}</span>
            <span aria-hidden="true">·</span>
            <span>Objects: {stats.objects.toLocaleString()}</span>
            <span aria-hidden="true">·</span>
            <span>Arrays: {stats.arrays.toLocaleString()}</span>
            <span aria-hidden="true">·</span>
            <span>Keys: {stats.properties.toLocaleString()}</span>

            <button
              type="button"
              aria-expanded={showDetails}
              onClick={() => setShowDetails((s) => !s)}
              className="ml-1 inline-flex items-center gap-1 rounded-md border border-black/10 bg-[var(--surface)] px-2 py-0.5 font-sans text-[11px] font-medium text-[#141414]/75 hover:border-[#1856FF]/40 hover:text-[#1856FF] dark:border-white/10 dark:bg-white/5 dark:text-white/75"
            >
              <BarChart3 className="size-3" aria-hidden="true" />
              Stats
              <ChevronDown
                className={cn(
                  "size-3 transition-transform",
                  showDetails && "rotate-180",
                )}
                aria-hidden="true"
              />
            </button>
          </div>
        )}
      </div>

      {/* Expanded Detailed Breakdown */}
      {showDetails && stats && (
        <div className="mt-2.5 flex flex-col gap-2.5 border-t border-black/8 pt-2.5 dark:border-white/10">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
            {[
              { label: "Total Values", val: stats.totalValues },
              { label: "Primitives", val: stats.primitives },
              { label: "Strings", val: stats.strings },
              { label: "Numbers", val: stats.numbers },
              { label: "Booleans", val: stats.booleans },
              { label: "Nulls", val: stats.nulls },
              { label: "Characters", val: stats.characters },
              { label: "Dup Keys", val: stats.duplicateKeys },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-black/8 bg-[var(--surface)] px-2.5 py-1.5 dark:border-white/10 dark:bg-white/[0.03]"
              >
                <p className="text-[10px] font-medium text-[#141414]/55 dark:text-white/50">
                  {item.label}
                </p>
                <p className="font-mono text-xs font-bold text-[#141414] dark:text-white">
                  {item.val.toLocaleString()}
                </p>
              </div>
            ))}
          </div>

          {parsed.duplicateWarnings.length > 0 && (
            <div className="rounded-xl border border-[#E89558]/30 bg-[#E89558]/8 px-3 py-2">
              <p className="mb-1 text-[11px] font-semibold text-[#9a5018] dark:text-[#fcd9a6]">
                Duplicate Keys Detected (standard JSON.parse keeps the last occurrence):
              </p>
              <ul className="max-h-28 space-y-0.5 overflow-y-auto font-mono text-[11px] text-[#141414]/80 dark:text-white/80">
                {parsed.duplicateWarnings.slice(0, 50).map((w, i) => (
                  <li key={`${w.path}-${w.line}-${i}`}>
                    Ln {w.line}, Col {w.column}:{" "}
                    <button
                      type="button"
                      onClick={() => onJumpToError?.(w.line, w.column)}
                      className="font-semibold text-[#1856FF] underline-offset-2 hover:underline dark:text-[#7ab0ff]"
                    >
                      {w.path}
                    </button>{" "}
                    (key &quot;{w.key}&quot;)
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
