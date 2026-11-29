"use client";

import { Check, ClipboardCopy, Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export interface PreviewAssetWithUrl {
  size: number;
  label: string;
  url: string;
}

export interface FaviconPreviewStripProps {
  previews: PreviewAssetWithUrl[];
  htmlSnippet: string;
  appName: string;
  fileCount: number;
  onDownloadZip: () => void;
}

export function FaviconPreviewStrip({
  previews,
  htmlSnippet,
  appName,
  fileCount,
  onDownloadZip,
}: FaviconPreviewStripProps) {
  const [copied, setCopied] = useState(false);
  const tabPreview = previews.find((p) => p.size === 16) ?? previews[0];

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(htmlSnippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <Card className="mt-6 border-[#1856FF]/20 dark:border-[#1856FF]/25">
      <CardContent className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#141414] dark:text-white">
              Generated icon preview
            </h2>
            <p className="text-xs text-[#141414]/60 dark:text-white/55">
              {fileCount} files packaged in{" "}
              <code className="font-mono">favicons.zip</code> — check legibility
              at tab size before deploying.
            </p>
          </div>
          <Button type="button" size="sm" onClick={onDownloadZip}>
            <Download className="size-4" aria-hidden="true" />
            Download favicons.zip
          </Button>
        </div>

        {/* Simulated browser tab */}
        {tabPreview && (
          <div className="rounded-2xl border border-black/8 bg-black/3 p-3 dark:border-white/10 dark:bg-white/4">
            <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[#141414]/50 dark:text-white/45">
              Browser tab preview (16×16)
            </p>
            <div className="inline-flex max-w-64 items-center gap-2 rounded-t-xl border border-b-0 border-black/10 bg-white px-3 py-1.5 text-xs font-medium text-[#141414] shadow-xs dark:border-white/15 dark:bg-[#1e1b2e] dark:text-white">
              {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
              <img
                src={tabPreview.url}
                alt="16x16 browser tab preview"
                width={16}
                height={16}
                className="size-4 shrink-0"
              />
              <span className="truncate">{appName || "My App"}</span>
            </div>
          </div>
        )}

        {/* Size comparison strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {previews.map((item) => (
            <div
              key={item.size}
              className="flex flex-col items-center justify-between gap-2 rounded-2xl border border-black/8 bg-[repeating-conic-gradient(rgba(0,0,0,0.04)_0%_25%,transparent_0%_50%)] bg-size-[12px_12px] p-4 text-center dark:border-white/10"
            >
              <div className="flex min-h-16 items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- blob preview */}
                <img
                  src={item.url}
                  alt={`${item.size}x${item.size} ${item.label}`}
                  width={Math.min(item.size, 64)}
                  height={Math.min(item.size, 64)}
                  style={{
                    width: Math.min(item.size, 64),
                    height: Math.min(item.size, 64),
                  }}
                  className="rounded-md object-contain"
                />
              </div>
              <div>
                <p className="font-mono text-xs font-semibold text-[#141414] dark:text-white">
                  {item.size}×{item.size}
                </p>
                <p className="text-[11px] text-[#141414]/60 dark:text-white/55">
                  {item.label}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* HTML <head> snippet */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#141414] dark:text-white">
              HTML &lt;head&gt; integration tags
            </h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopySnippet()}
            >
              {copied ? (
                <>
                  <Check className="size-3.5 text-[#07CA6B]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <ClipboardCopy className="size-3.5" aria-hidden="true" />
                  Copy HTML
                </>
              )}
            </Button>
          </div>
          <pre
            tabIndex={0}
            className="overflow-x-auto rounded-xl border border-black/8 bg-black/3 p-3 font-mono text-[11px] leading-relaxed text-[#141414]/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:border-white/10 dark:bg-white/4 dark:text-white/85"
          >
            <code>{htmlSnippet}</code>
          </pre>
        </div>
      </CardContent>
    </Card>
  );
}
