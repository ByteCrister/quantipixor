"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  FileCheck2,
  FileText,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/store/toastStore";
import type { LayoutReconstructionStats } from "@/utils/image/ocr/layout-reconstructor";
import { sanitizeOcrHtml } from "@/utils/image/ocr/sanitizeOcrHtml";
import { downloadBlob, downloadText } from "@/utils/image/shared/imageDownload";
import { cn } from "@/lib/utils";

type OutputTab = "formatted" | "plain" | "html";

interface OutputPanelProps {
  html: string;
  plainText: string;
  confidence?: number;
  skewAngleDeg?: number;
  processingTimeMs?: number;
  stats?: LayoutReconstructionStats;
  engineLabel: string;
  sourceFileName: string;
}

export default function OutputPanel({
  html,
  plainText,
  confidence,
  skewAngleDeg,
  processingTimeMs,
  stats,
  engineLabel,
  sourceFileName,
}: OutputPanelProps) {
  const [activeTab, setActiveTab] = useState<OutputTab>("formatted");
  const [copiedMode, setCopiedMode] = useState<"text" | "html" | null>(null);
  const [exportingDocx, setExportingDocx] = useState(false);

  const safeHtml = useMemo(() => sanitizeOcrHtml(html), [html]);
  const baseName = sourceFileName.replace(/\.[^/.]+$/, "") || "ocr-document";

  const copyToClipboard = async (value: string, mode: "text" | "html") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedMode(mode);
      toast({
        message: mode === "text" ? "Plain text copied!" : "Clean HTML copied!",
        variant: "success",
      });
      window.setTimeout(() => setCopiedMode(null), 1800);
    } catch {
      toast({ message: "Clipboard access denied.", variant: "error" });
    }
  };

  const handleDownloadDocx = async () => {
    setExportingDocx(true);
    try {
      const { generateDocxBlob } = await import(
        "@/utils/image/ocr/docx-generator"
      );
      const blob = await generateDocxBlob(safeHtml);
      downloadBlob(blob, `${baseName}-ocr.docx`);
      toast({ message: "Downloaded Word (.docx) document.", variant: "success" });
    } catch (err) {
      toast({
        message: err instanceof Error ? err.message : "Failed to generate .docx file",
        variant: "error",
      });
    } finally {
      setExportingDocx(false);
    }
  };

  const handleDownloadHtml = () => {
    const standalone = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${baseName} — Quantipixor OCR</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; line-height: 1.65; max-width: 780px; margin: 2.5rem auto; padding: 0 1.25rem; color: #141414; }
  table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
</style>
</head>
<body>
${safeHtml}
</body>
</html>`;
    downloadText(standalone, `${baseName}-ocr.html`, "text/html;charset=utf-8");
    toast({ message: "Downloaded clean HTML file.", variant: "success" });
  };

  const wordCount = useMemo(
    () => plainText.trim().split(/\s+/).filter(Boolean).length,
    [plainText],
  );

  return (
    <Card className="border-black/8 bg-white/85 shadow-lg backdrop-blur-md dark:border-white/12 dark:bg-white/5">
      <CardHeader className="gap-3 border-b border-black/8 pb-4 dark:border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <FileCheck2 className="size-4 text-[#07CA6B]" aria-hidden="true" />
              Extracted document
            </CardTitle>
            <Badge variant="outline" className="font-mono text-[10px]">
              {engineLabel}
            </Badge>
            {typeof confidence === "number" && confidence > 0 && (
              <Badge variant="success" className="font-mono text-[10px]">
                {confidence}% confidence
              </Badge>
            )}
            {typeof skewAngleDeg === "number" && skewAngleDeg !== 0 && (
              <Badge variant="secondary" className="font-mono text-[10px]">
                Deskewed {skewAngleDeg > 0 ? `+${skewAngleDeg}` : skewAngleDeg}°
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#141414]/60 dark:text-white/60">
            <span className="font-mono">{wordCount} words</span>
            {stats && stats.tables > 0 && (
              <span className="font-mono">· {stats.tables} table(s)</span>
            )}
            {stats && stats.headings > 0 && (
              <span className="font-mono">· {stats.headings} heading(s)</span>
            )}
            {typeof processingTimeMs === "number" && processingTimeMs > 0 && (
              <span className="font-mono">· {(processingTimeMs / 1000).toFixed(2)}s</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="OCR output view mode"
            className="inline-flex rounded-xl border border-black/10 bg-black/[0.03] p-1 dark:border-white/12 dark:bg-white/[0.04]"
          >
            {(
              [
                { id: "formatted", label: "Formatted preview" },
                { id: "plain", label: "Plain text" },
                { id: "html", label: "HTML source" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-all",
                  activeTab === tab.id
                    ? "bg-white text-[#141414] shadow-sm dark:bg-[#1856FF] dark:text-white"
                    : "text-[#141414]/65 hover:text-[#141414] dark:text-white/65 dark:hover:text-white",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => copyToClipboard(plainText, "text")}
            >
              {copiedMode === "text" ? (
                <Check className="size-3.5 text-[#07CA6B]" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5" aria-hidden="true" />
              )}
              Copy text
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => copyToClipboard(safeHtml, "html")}
            >
              {copiedMode === "html" ? (
                <Check className="size-3.5 text-[#07CA6B]" aria-hidden="true" />
              ) : (
                <Code2 className="size-3.5" aria-hidden="true" />
              )}
              Copy HTML
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                downloadText(plainText, `${baseName}-ocr.txt`)
              }
            >
              <FileText className="size-3.5" aria-hidden="true" />
              .TXT
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadHtml}
            >
              <Code2 className="size-3.5" aria-hidden="true" />
              .HTML
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={exportingDocx}
              onClick={handleDownloadDocx}
            >
              {exportingDocx ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="size-3.5" aria-hidden="true" />
              )}
              Export .DOCX
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-5">
        {activeTab === "formatted" && (
          <article
            aria-label="Formatted OCR document output"
            className="max-h-[540px] overflow-auto rounded-2xl border border-black/8 bg-white p-5 text-sm leading-relaxed text-[#141414] shadow-inner dark:border-white/10 dark:bg-black/30 dark:text-white/90"
            dangerouslySetInnerHTML={{ __html: safeHtml }}
          />
        )}

        {activeTab === "plain" && (
          <pre className="max-h-[540px] overflow-auto whitespace-pre-wrap rounded-2xl border border-black/8 bg-neutral-50 p-5 font-mono text-xs leading-relaxed text-[#141414] dark:border-white/10 dark:bg-black/30 dark:text-white/90">
            {plainText || "No text extracted."}
          </pre>
        )}

        {activeTab === "html" && (
          <pre className="max-h-[540px] overflow-auto whitespace-pre-wrap rounded-2xl border border-black/8 bg-neutral-50 p-5 font-mono text-xs leading-relaxed text-[#141414] dark:border-white/10 dark:bg-black/30 dark:text-white/90">
            {safeHtml}
          </pre>
        )}
      </CardContent>
    </Card>
  );
}
