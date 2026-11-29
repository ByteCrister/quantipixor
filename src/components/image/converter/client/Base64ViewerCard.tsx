"use client";

import { ClipboardCopy, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

function truncateBase64(value: string, max = 320): string {
  return value.length > max
    ? `${value.slice(0, max)}… (${value.length} chars)`
    : value;
}

export interface Base64ViewerCardProps {
  title: string;
  dataUrl: string | null;
  includePrefix: boolean;
  onIncludePrefixChange?: (checked: boolean) => void;
  showPrefixToggle?: boolean;
  onCopy: () => void;
  onGenerate?: () => void;
  isLargeDeferred?: boolean;
  copyLabel: string;
  highlighted?: boolean;
  description?: string;
}

export function Base64ViewerCard({
  title,
  dataUrl,
  includePrefix,
  onIncludePrefixChange,
  showPrefixToggle = false,
  onCopy,
  onGenerate,
  isLargeDeferred = false,
  copyLabel,
  highlighted = false,
  description,
}: Base64ViewerCardProps) {
  const displayValue = dataUrl
    ? includePrefix
      ? dataUrl
      : (dataUrl.split(",")[1] ?? "")
    : "";

  return (
    <Card
      className={
        highlighted
          ? "border-[#1856FF]/20 bg-[color-mix(in_srgb,var(--surface)_94%,#1856FF)] dark:border-[#1856FF]/25"
          : "border-black/6 dark:border-white/10"
      }
    >
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-[#141414] dark:text-white">
            {title}
          </h2>
          {showPrefixToggle && onIncludePrefixChange && (
            <label className="flex cursor-pointer items-center gap-2 text-sm text-[#141414]/80 dark:text-white/75">
              <input
                type="checkbox"
                checked={includePrefix}
                onChange={(e) => onIncludePrefixChange(e.target.checked)}
                className="rounded border-[#3A344E]/30 accent-[#1856FF]"
              />
              Include{" "}
              <code className="rounded bg-black/6 px-1.5 py-0.5 font-mono text-xs dark:bg-white/10">
                data:image/…;base64,
              </code>{" "}
              prefix
            </label>
          )}
        </div>

        {description && (
          <p className="text-xs text-[#141414]/55 dark:text-white/45">
            {description}
          </p>
        )}

        <div className="max-h-40 overflow-auto rounded-xl border border-black/8 bg-[color-mix(in_srgb,var(--surface)_96%,transparent)] p-3 font-mono text-[11px] leading-relaxed break-all text-[#141414]/85 dark:border-white/10 dark:bg-white/3 dark:text-white/85">
          {dataUrl ? (
            truncateBase64(displayValue)
          ) : isLargeDeferred ? (
            <span className="text-[#141414]/60 dark:text-white/55">
              Large file detected — generate Base64 on demand to keep memory usage low.
            </span>
          ) : (
            <span className="text-[#141414]/45 dark:text-white/40">
              Reading file…
            </span>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          {!dataUrl && isLargeDeferred && onGenerate && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onGenerate}
            >
              <Sparkles className="size-4" aria-hidden="true" />
              Generate Base64
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={!dataUrl}
            onClick={onCopy}
          >
            <ClipboardCopy className="size-4" aria-hidden="true" />
            {copyLabel}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
