"use client";

import type React from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Archive,
  Check,
  ClipboardCopy,
  Code2,
  Download,
  FileCode,
  FileImage,
  Loader2,
  PackageCheck,
  RefreshCw,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatBytes } from "@/utils/image/shared/formatBytes";
import { downloadBlob, downloadText } from "@/utils/image/shared/imageDownload";
import {
  buildBrowserConfigXml,
  buildFaviconHtmlSnippet,
  buildNextjsMetadataSnippet,
  buildSiteManifestJson,
  resolveFaviconPackagePlan,
  type FaviconGeneratedFile,
  type FaviconPackageConfig,
  type FaviconPackageResult,
} from "@/utils/image/favicons/faviconPipeline";

interface FaviconExportPanelProps {
  packageConfig: FaviconPackageConfig;
  hasSvgSource: boolean;
  generatedPack: FaviconPackageResult | null;
  isStale: boolean;
  isGenerating: boolean;
  hasLoadedImage: boolean;
  onGenerateAndDownloadZip: () => void;
  onBuildPackOnly: () => void;
  onCancelGeneration: () => void;
}

type SnippetTabId = "html" | "manifest" | "nextjs" | "browserconfig";

function legacyCopyFallback(text: string): boolean {
  const prevFocus = document.activeElement as HTMLElement | null;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
  document.body.append(textarea);
  textarea.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
    prevFocus?.focus?.({ preventScroll: true });
  }
}

function fileBadgeLabel(kind: FaviconGeneratedFile["kind"]): string {
  switch (kind) {
    case "ico":
      return "ICO";
    case "svg":
      return "SVG";
    case "manifest":
      return "JSON";
    case "xml":
      return "XML";
    case "html":
      return "HTML";
    default:
      return "PNG";
  }
}

export function FaviconExportPanel({
  packageConfig,
  hasSvgSource,
  generatedPack,
  isStale,
  isGenerating,
  hasLoadedImage,
  onGenerateAndDownloadZip,
  onBuildPackOnly,
  onCancelGeneration,
}: FaviconExportPanelProps) {
  const snippetRegionId = useId();
  const tabBaseId = useId();

  const [activeTab, setActiveTab] = useState<SnippetTabId>("html");
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const [copyAnnouncement, setCopyAnnouncement] = useState("");
  const copyTimerRef = useRef<number | null>(null);
  const lastAnnouncementRef = useRef("");
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Compute live, always-in-sync code snippets directly from active config & plan
  const liveSnippets = useMemo(() => {
    const plan = resolveFaviconPackagePlan(packageConfig, hasSvgSource);
    const html = buildFaviconHtmlSnippet(packageConfig, plan);
    const manifest = buildSiteManifestJson(packageConfig, plan);
    const nextjs = buildNextjsMetadataSnippet(packageConfig, plan);
    const browserconfig = buildBrowserConfigXml(packageConfig, plan);
    return { html, manifest, nextjs, browserconfig };
  }, [packageConfig, hasSvgSource]);

  const tabs = useMemo(() => {
    const base: Array<{
      id: SnippetTabId;
      label: string;
      downloadName?: string;
      mime?: string;
      code: string;
    }> = [
      {
        id: "html",
        label: "HTML <head>",
        downloadName: "favicon-html-snippet.html",
        mime: "text/html;charset=utf-8",
        code: liveSnippets.html,
      },
      {
        id: "manifest",
        label: "site.webmanifest",
        downloadName: "site.webmanifest",
        mime: "application/manifest+json;charset=utf-8",
        code: liveSnippets.manifest,
      },
      {
        id: "nextjs",
        label: "Next.js Metadata",
        code: liveSnippets.nextjs,
      },
    ];

    if (liveSnippets.browserconfig) {
      base.push({
        id: "browserconfig",
        label: "browserconfig.xml",
        downloadName: "browserconfig.xml",
        mime: "application/xml;charset=utf-8",
        code: liveSnippets.browserconfig,
      });
    }
    return base;
  }, [liveSnippets]);

  const resolvedTab = tabs.find((t) => t.id === activeTab) ?? tabs[0]!;

  const handleCopyActiveSnippet = async () => {
    const text = resolvedTab.code;
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = legacyCopyFallback(text);
    }

    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    setCopyStatus(ok ? "copied" : "failed");

    let message = ok ? "Copied" : "Copy failed";
    if (message === lastAnnouncementRef.current) {
      message += "\u00A0";
    }
    lastAnnouncementRef.current = message;
    setCopyAnnouncement(message);

    copyTimerRef.current = window.setTimeout(() => {
      setCopyStatus("idle");
      setCopyAnnouncement("");
      copyTimerRef.current = null;
    }, 2200);
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIdx = index;
    if (e.key === "ArrowRight") nextIdx = (index + 1) % tabs.length;
    else if (e.key === "ArrowLeft")
      nextIdx = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = tabs.length - 1;
    else return;

    e.preventDefault();
    const targetTab = tabs[nextIdx]!;
    setActiveTab(targetTab.id);
    tabRefs.current[targetTab.id]?.focus();
  };

  return (
    <div className="space-y-6">
      {/* Primary Export Card */}
      <Card className="border-[#1856FF]/20 dark:border-[#1856FF]/25">
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#141414] dark:text-white">
                Export package &amp; files
              </h2>
              <p className="mt-0.5 text-xs text-[#141414]/65 dark:text-white/60">
                Runs off the main thread in a Web Worker using OxiPNG lossless compression.
              </p>
            </div>
            {generatedPack && !isStale && (
              <Badge variant="success" className="gap-1 font-mono text-[10px]">
                <PackageCheck className="size-3" aria-hidden="true" />
                {generatedPack.fileCount} files · {generatedPack.durationMs} ms
              </Badge>
            )}
          </div>

          {generatedPack && isStale && !isGenerating && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-start gap-2 rounded-xl border border-[#1856FF]/25 bg-[#1856FF]/8 px-3 py-2 text-xs text-[#141414]/85 dark:border-[#1856FF]/35 dark:text-white/85"
            >
              <RefreshCw
                className="mt-0.5 size-3.5 shrink-0 text-[#1856FF]"
                aria-hidden="true"
              />
              <span>
                Design or manifest settings changed since your last build. Click{" "}
                <strong>Regenerate &amp; download ZIP</strong> to export the updated icons.
              </span>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              size="lg"
              disabled={!hasLoadedImage || isGenerating}
              onClick={onGenerateAndDownloadZip}
              className="flex-1 min-w-[200px]"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Building favicon pack…
                </>
              ) : generatedPack && !isStale ? (
                <>
                  <Download className="size-4" aria-hidden="true" />
                  Download favicons.zip ({formatBytes(generatedPack.zipBlob.size)})
                </>
              ) : generatedPack && isStale ? (
                <>
                  <RefreshCw className="size-4" aria-hidden="true" />
                  Regenerate &amp; download ZIP
                </>
              ) : (
                <>
                  <Archive className="size-4" aria-hidden="true" />
                  Generate &amp; download ZIP
                </>
              )}
            </Button>

            {isGenerating ? (
              <Button
                type="button"
                size="lg"
                variant="outline"
                onClick={onCancelGeneration}
                aria-label="Cancel favicon generation"
              >
                <X className="size-4" aria-hidden="true" />
                Cancel
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={!hasLoadedImage}
                onClick={onBuildPackOnly}
              >
                {generatedPack && isStale
                  ? "Rebuild files"
                  : "Build individual files"}
              </Button>
            )}
          </div>

          {/* Individual File Downloads */}
          {generatedPack && (
            <div className="space-y-2.5 border-t border-black/6 pt-4 dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#141414] dark:text-white">
                  Individual package files ({generatedPack.files.length})
                </h3>
                <span className="font-mono text-[11px] text-[#141414]/65 dark:text-white/60">
                  Archive: {formatBytes(generatedPack.zipBlob.size)}
                </span>
              </div>

              <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {generatedPack.files.map((file) => (
                  <li
                    key={file.name}
                    className="flex items-center justify-between gap-2 rounded-xl border border-black/8 bg-black/[0.02] px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {file.kind === "png" ||
                      file.kind === "ico" ||
                      file.kind === "svg" ? (
                        <FileImage
                          className="size-4 shrink-0 text-[#1856FF]"
                          aria-hidden="true"
                        />
                      ) : (
                        <FileCode
                          className="size-4 shrink-0 text-[#3A344E] dark:text-[#a5c4ff]"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-mono text-xs font-semibold text-[#141414] dark:text-white">
                            {file.name}
                          </span>
                          <Badge
                            variant="secondary"
                            className="px-1.5 py-0 font-mono text-[9px]"
                          >
                            {fileBadgeLabel(file.kind)}
                          </Badge>
                        </div>
                        <p className="truncate text-[11px] text-[#141414]/65 dark:text-white/60">
                          {file.dimensionsLabel} · {formatBytes(file.sizeBytes)} ·{" "}
                          {file.purposeLabel}
                        </p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isGenerating}
                      onClick={() => downloadBlob(file.blob, file.name)}
                      aria-label={`Download ${file.name}`}
                      className="shrink-0"
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Save</span>
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Integration Snippets & Manifest Preview Card */}
      <Card className="border-black/8 dark:border-white/12">
        <CardContent className="space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#141414] dark:text-white">
              <Code2 className="size-4 text-[#1856FF]" aria-hidden="true" />
              HTML &amp; manifest integration
            </h2>

            <div className="flex items-center gap-2">
              {resolvedTab.downloadName && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    downloadText(
                      `${resolvedTab.code}\n`,
                      resolvedTab.downloadName!,
                      resolvedTab.mime,
                    )
                  }
                  aria-label={`Download ${resolvedTab.downloadName}`}
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Save file</span>
                </Button>
              )}

              <div className="relative flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCopyActiveSnippet()}
                >
                  {copyStatus === "copied" ? (
                    <>
                      <Check
                        className="size-3.5 text-[#07CA6B]"
                        aria-hidden="true"
                      />
                      Copied
                    </>
                  ) : copyStatus === "failed" ? (
                    <>Copy failed</>
                  ) : (
                    <>
                      <ClipboardCopy className="size-3.5" aria-hidden="true" />
                      Copy <span className="sr-only">{resolvedTab.label}</span>
                    </>
                  )}
                </Button>
                <span role="status" className="sr-only">
                  {copyAnnouncement}
                </span>
              </div>
            </div>
          </div>

          {/* Accessible Tabs */}
          <div
            role="tablist"
            aria-label="Integration snippet format"
            className="flex gap-1 overflow-x-auto border-b border-black/8 pb-1 dark:border-white/10"
          >
            {tabs.map((tab, idx) => {
              const selected = tab.id === resolvedTab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  id={`${tabBaseId}-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={cn(
                    "relative shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                    selected
                      ? "text-[#1856FF] after:absolute after:inset-x-1 after:bottom-0 after:border-b-2 after:border-[#1856FF] dark:text-[#a5c4ff] dark:after:border-[#a5c4ff]"
                      : "text-[#141414]/65 hover:text-[#141414] dark:text-white/65 dark:hover:text-white",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            aria-labelledby={`${tabBaseId}-tab-${resolvedTab.id}`}
          >
            <pre
              id={snippetRegionId}
              role="region"
              aria-label={`${resolvedTab.label} snippet`}
              tabIndex={0}
              className="overflow-x-auto rounded-xl border border-black/8 bg-black/[0.03] p-3.5 font-mono text-[11px] leading-relaxed text-[#141414]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:border-white/10 dark:bg-white/[0.04] dark:text-white/85"
            >
              <code>{resolvedTab.code}</code>
            </pre>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
