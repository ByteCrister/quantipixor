"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Presentation,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DOCUMENT_FORMAT_SPECS, DOCUMENT_MODE_PRESETS } from "@/const/documentCompressor.const";
import type {
  DocumentFormatId,
  DocumentItem,
} from "@/types/document-compressor.types";
import { calculateCompressionStats } from "@/utils/document/validation";
import { formatBytes } from "@/utils/image/shared/formatBytes";
import { cn } from "@/lib/utils";
import { DocumentProgressBar } from "./DocumentProgressBar";

export type DocumentQueueFilter =
  | "all"
  | "pending"
  | "completed"
  | "password-required"
  | "error";

interface DocumentQueueListProps {
  totalDocumentsCount: number;
  filteredCount: number;
  pagedDocuments: DocumentItem[];
  allDocuments: DocumentItem[];
  activeFilter: DocumentQueueFilter;
  counts: {
    total: number;
    pending: number;
    processing: number;
    completed: number;
    passwordRequired: number;
    error: number;
  };
  safePage: number;
  totalPages: number;
  itemsPerPage: number;
  pageNumbers: (number | "...")[];
  isCompressing: boolean;
  isDownloading: boolean;
  onFilterChange: (filter: DocumentQueueFilter) => void;
  onPageChange: (page: number) => void;
  onDownloadSingle: (id: string) => void;
  onUnlockPdf: (id: string) => void;
  onRemoveDocument: (doc: DocumentItem, originalIndex: number) => void;
}

function getFormatVisual(format: DocumentFormatId) {
  if (format === "pdf") {
    return {
      Icon: FileText,
      chipClass:
        "border-[#EA2143]/25 bg-[#EA2143]/10 text-[#c81635] dark:text-[#fda4af]",
    };
  }
  if (format === "pptx" || format === "odp") {
    return {
      Icon: Presentation,
      chipClass:
        "border-[#E89558]/30 bg-[#E89558]/12 text-[#b45309] dark:text-[#fcd9a6]",
    };
  }
  if (format === "xlsx" || format === "ods") {
    return {
      Icon: FileSpreadsheet,
      chipClass:
        "border-[#07CA6B]/30 bg-[#07CA6B]/12 text-[#046c39] dark:text-[#8ef0c0]",
    };
  }
  return {
    Icon: FileText,
    chipClass:
      "border-[#1856FF]/25 bg-[#1856FF]/10 text-[#1856FF] dark:text-[#a5c4ff]",
  };
}

function buildDiagnosticsSummary(doc: DocumentItem): string | null {
  const r = doc.report;
  if (!r) return null;
  const parts: string[] = [];
  if (typeof r.pageCount === "number") {
    parts.push(`${r.pageCount} page${r.pageCount === 1 ? "" : "s"}`);
  }
  if (r.imagesOptimized > 0) {
    const downNote =
      r.imagesDownsampled > 0 ? ` (${r.imagesDownsampled} resized)` : "";
    parts.push(
      `${r.imagesOptimized} image${r.imagesOptimized === 1 ? "" : "s"} optimized${downNote}`,
    );
  } else if (r.imagesInspected > 0 && r.outcome === "compressed") {
    parts.push(`${r.imagesInspected} embedded image${r.imagesInspected === 1 ? "" : "s"} checked`);
  }
  if (r.streamsRecompressed > 0) {
    parts.push(`${r.streamsRecompressed} stream${r.streamsRecompressed === 1 ? "" : "s"} packed`);
  }
  if (r.metadataStripped) {
    parts.push("metadata cleaned");
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function DocumentQueueList({
  totalDocumentsCount,
  filteredCount,
  pagedDocuments,
  allDocuments,
  activeFilter,
  counts,
  safePage,
  totalPages,
  itemsPerPage,
  pageNumbers,
  isCompressing,
  isDownloading,
  onFilterChange,
  onPageChange,
  onDownloadSingle,
  onUnlockPdf,
  onRemoveDocument,
}: DocumentQueueListProps) {
  const filterTabs: Array<{
    id: DocumentQueueFilter;
    label: string;
    count: number;
    hideWhenZero?: boolean;
  }> = [
      { id: "all", label: "All", count: counts.total },
      { id: "pending", label: "Pending", count: counts.pending },
      { id: "completed", label: "Done", count: counts.completed },
      {
        id: "password-required",
        label: "Password needed",
        count: counts.passwordRequired,
        hideWhenZero: true,
      },
      {
        id: "error",
        label: "Errors",
        count: counts.error,
        hideWhenZero: true,
      },
    ];

  return (
    <div className="space-y-5">
      {/* ── Filter & Queue Status Chips ─────────────────────────────────── */}
      {totalDocumentsCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Filter document queue by status"
            className="flex flex-wrap items-center gap-2"
          >
            {filterTabs
              .filter(
                (tab) =>
                  !tab.hideWhenZero ||
                  tab.count > 0 ||
                  activeFilter === tab.id,
              )
              .map((tab) => {
                const active = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onFilterChange(tab.id)}
                    className={cn(
                      "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-semibold transition",
                      active
                        ? "border-[#1856FF] bg-[#1856FF] text-white shadow-sm"
                        : "border-black/8 bg-[color-mix(in_srgb,var(--surface)_90%,transparent)] text-[#141414]/75 hover:border-[#1856FF]/35 dark:border-white/10 dark:text-white/75",
                    )}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 font-mono text-[10px]",
                        active
                          ? "bg-white/20 text-white"
                          : "bg-black/5 text-[#141414]/65 dark:bg-white/10 dark:text-white/70",
                      )}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
          </div>

          {totalPages > 1 && (
            <Badge variant="outline" className="font-mono text-[10px]">
              Page {safePage}/{totalPages} · {filteredCount} shown
            </Badge>
          )}
        </div>
      )}

      {/* ── Document Cards ──────────────────────────────────────────────── */}
      {totalDocumentsCount === 0 ? (
        <Card className="border-black/6 dark:border-white/10">
          <CardContent className="py-12 text-center">
            <p className="text-sm text-[#141414]/60 dark:text-white/55">
              No documents queued yet. Drop PDF, DOCX, PPTX, XLSX, ODT, ODS, or
              ODP files above to begin compressing locally.
            </p>
          </CardContent>
        </Card>
      ) : pagedDocuments.length === 0 ? (
        <Card className="border-black/6 dark:border-white/10">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-sm text-[#141414]/65 dark:text-white/60">
              No documents match the selected status filter.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onFilterChange("all")}
            >
              Show all ({counts.total})
            </Button>
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-3" aria-label="Queued documents">
          {pagedDocuments.map((doc) => {
            const { Icon, chipClass } = getFormatVisual(doc.format);
            const formatLabel = DOCUMENT_FORMAT_SPECS[doc.format].label;
            const originalIndex = allDocuments.findIndex((d) => d.id === doc.id);

            const stats =
              doc.status === "completed" && typeof doc.compressedSize === "number"
                ? calculateCompressionStats(doc.size, doc.compressedSize)
                : null;
            const diagnostics = buildDiagnosticsSummary(doc);
            const modeLabel = doc.modeUsed
              ? DOCUMENT_MODE_PRESETS[doc.modeUsed].label
              : null;

            return (
              <li key={doc.id} className="list-none">
                <Card
                  className={cn(
                    "border-black/6 transition-shadow hover:shadow-[0_12px_36px_-18px_rgba(24,86,255,0.28)] dark:border-white/10",
                    doc.status === "password-required" &&
                    "border-[#E89558]/40 bg-[#E89558]/[0.03]",
                    doc.status === "error" &&
                    "border-[#EA2143]/35 bg-[#EA2143]/[0.025]",
                  )}
                >
                  <CardContent className="p-4 sm:p-5">
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                      {/* Left: Format badge, filename, size & metrics */}
                      <div className="flex min-w-0 flex-1 items-start gap-3.5">
                        <div
                          className={cn(
                            "flex size-11 shrink-0 flex-col items-center justify-center rounded-xl border font-mono text-[10px] font-bold uppercase",
                            chipClass,
                          )}
                          aria-hidden="true"
                        >
                          <Icon className="size-4" />
                          <span className="mt-0.5 leading-none">{formatLabel}</span>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p
                              title={doc.originalName}
                              className="max-w-full truncate text-sm font-semibold text-[#141414] dark:text-white"
                            >
                              {doc.originalName}
                            </p>
                            {modeLabel && (
                              <Badge
                                variant="secondary"
                                className="font-mono text-[10px]"
                              >
                                {modeLabel}
                              </Badge>
                            )}
                          </div>

                          {/* Size row */}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#141414]/70 dark:text-white/65">
                            <span>
                              Original:{" "}
                              <strong className="font-mono text-[#141414] dark:text-white">
                                {formatBytes(doc.size)}
                              </strong>
                            </span>

                            {doc.status === "completed" &&
                              typeof doc.compressedSize === "number" && (
                                <>
                                  <span aria-hidden="true">→</span>
                                  <span>
                                    Result:{" "}
                                    <strong
                                      className={cn(
                                        "font-mono",
                                        stats?.isSmaller
                                          ? "text-[#046c39] dark:text-[#8ef0c0]"
                                          : "text-[#141414] dark:text-white",
                                      )}
                                    >
                                      {formatBytes(doc.compressedSize)}
                                    </strong>
                                  </span>

                                  {stats?.isSmaller ? (
                                    <Badge
                                      variant="success"
                                      className="font-mono text-[10px] text-[#046c39] dark:text-[#8ef0c0]"
                                    >
                                      -{formatBytes(stats.savedBytes)} (
                                      {stats.savedPercent.toFixed(1)}% smaller)
                                    </Badge>
                                  ) : doc.report?.hasDigitalSignature ? (
                                    <Badge
                                      variant="secondary"
                                      className="gap-1 font-mono text-[10px]"
                                    >
                                      <ShieldCheck
                                        className="size-3"
                                        aria-hidden="true"
                                      />
                                      Signed PDF · original preserved
                                    </Badge>
                                  ) : !doc.keptOriginal &&
                                    doc.report?.wasDecrypted ? (
                                    <Badge
                                      variant="outline"
                                      className="font-mono text-[10px]"
                                    >
                                      Unlocked PDF saved (0% reduction)
                                    </Badge>
                                  ) : (
                                    <Badge
                                      variant="outline"
                                      className="font-mono text-[10px]"
                                    >
                                      Already optimal · kept original (0% saved)
                                    </Badge>
                                  )}
                                </>
                              )}

                            {doc.status === "pending" && (
                              <span className="font-medium text-[#3A344E]/80 dark:text-white/60">
                                Ready to compress
                              </span>
                            )}
                          </div>

                          {/* Processing progress */}
                          {doc.status === "processing" && (
                            <div className="space-y-1.5 pt-1">
                              <div className="flex items-center justify-between gap-2 text-xs text-[#1856FF] dark:text-[#a5c4ff]">
                                <span className="truncate font-medium">
                                  {doc.progressStage ?? "Compressing…"}
                                </span>
                                {doc.progressPercent !== null && (
                                  <span className="shrink-0 font-mono text-[11px]">
                                    {Math.round(doc.progressPercent)}%
                                  </span>
                                )}
                              </div>
                              <DocumentProgressBar
                                value={doc.progressPercent}
                                label={`Compression progress for ${doc.originalName}`}
                              />
                            </div>
                          )}

                          {/* Optimization report diagnostics */}
                          {doc.status === "completed" && diagnostics && (
                            <p className="flex items-start gap-1.5 text-xs text-[#141414]/65 dark:text-white/60">
                              <CheckCircle2
                                className="mt-0.5 size-3.5 shrink-0 text-[#046c39] dark:text-[#07CA6B]"
                                aria-hidden="true"
                              />
                              <span>{diagnostics}</span>
                            </p>
                          )}

                          {doc.status === "completed" &&
                            doc.report?.notes &&
                            doc.report.notes.length > 0 && (
                              <ul className="space-y-0.5 text-xs text-[#3A344E]/85 dark:text-white/65">
                                {doc.report.notes.map((note, idx) => (
                                  <li key={`${doc.id}-note-${idx}`}>{note}</li>
                                ))}
                              </ul>
                            )}

                          {/* Password required or error message */}
                          {(doc.status === "password-required" ||
                            doc.status === "error") &&
                            doc.error && (
                              <p
                                role="alert"
                                className={cn(
                                  "flex items-start gap-1.5 text-xs font-medium",
                                  doc.status === "password-required"
                                    ? "text-[#b45309] dark:text-[#fcd9a6]"
                                    : "text-[#c81635] dark:text-[#fda4af]",
                                )}
                              >
                                <AlertTriangle
                                  className="mt-0.5 size-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>{doc.error}</span>
                              </p>
                            )}
                        </div>
                      </div>

                      {/* Right: Action buttons */}
                      <div className="flex shrink-0 flex-wrap items-center gap-2 self-end md:self-center">
                        {doc.status === "completed" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isDownloading}
                            onClick={() => onDownloadSingle(doc.id)}
                            aria-label={`Download ${doc.originalName}`}
                          >
                            <Download className="size-3.5" aria-hidden="true" />
                            {doc.keptOriginal ? "Keep & save" : "Download"}
                          </Button>
                        )}

                        {doc.status === "password-required" && (
                          <Button
                            type="button"
                            size="sm"
                            disabled={isCompressing}
                            onClick={() => onUnlockPdf(doc.id)}
                            aria-label={`Enter password for ${doc.originalName}`}
                          >
                            <KeyRound className="size-3.5" aria-hidden="true" />
                            Unlock PDF
                          </Button>
                        )}

                        <button
                          type="button"
                          disabled={
                            doc.status === "processing" || isDownloading
                          }
                          onClick={() =>
                            onRemoveDocument(doc, Math.max(0, originalIndex))
                          }
                          aria-label={`Remove ${doc.originalName}`}
                          className={cn(
                            "flex size-9 items-center justify-center rounded-full border border-black/8 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] text-[#141414]/65 transition dark:border-white/10 dark:text-white/65",
                            "hover:border-[#EA2143]/40 hover:bg-[#EA2143]/10 hover:text-[#EA2143]",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                            "disabled:cursor-not-allowed disabled:opacity-40",
                          )}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {/* ── Pagination ──────────────────────────────────────────────────── */}
      {totalPages > 1 && (
        <div className="pt-2">
          <div className="flex items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={() => onPageChange(Math.max(1, safePage - 1))}
              disabled={safePage === 1}
              aria-label="Previous page"
              className="flex size-9 items-center justify-center rounded-xl border border-black/8 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] text-[#141414] transition hover:border-[#1856FF]/40 hover:text-[#1856FF] disabled:cursor-not-allowed disabled:opacity-35 dark:border-white/10 dark:text-white"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>

            {pageNumbers.map((page, i) =>
              page === "..." ? (
                <span
                  key={`ellipsis-${i}`}
                  className="flex size-9 items-center justify-center text-sm text-[#141414]/40 dark:text-white/40"
                  aria-hidden="true"
                >
                  ···
                </span>
              ) : (
                <button
                  key={page}
                  type="button"
                  onClick={() => onPageChange(page)}
                  aria-label={`Go to page ${page}`}
                  aria-current={safePage === page ? "page" : undefined}
                  className={cn(
                    "flex size-9 items-center justify-center rounded-xl border text-sm font-semibold transition",
                    safePage === page
                      ? "border-[#1856FF] bg-[#1856FF] text-white shadow-[0_4px_14px_-4px_rgba(24,86,255,0.55)]"
                      : "border-black/8 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] text-[#141414] hover:border-[#1856FF]/40 hover:text-[#1856FF] dark:border-white/10 dark:text-white",
                  )}
                >
                  {page}
                </button>
              ),
            )}

            <button
              type="button"
              onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
              disabled={safePage === totalPages}
              aria-label="Next page"
              className="flex size-9 items-center justify-center rounded-xl border border-black/8 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] text-[#141414] transition hover:border-[#1856FF]/40 hover:text-[#1856FF] disabled:cursor-not-allowed disabled:opacity-35 dark:border-white/10 dark:text-white"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-2 text-center text-xs text-[#141414]/65 dark:text-white/60">
            Showing {(safePage - 1) * itemsPerPage + 1}–
            {Math.min(safePage * itemsPerPage, filteredCount)} of{" "}
            {filteredCount} documents
          </p>
        </div>
      )}
    </div>
  );
}
