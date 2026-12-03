"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildPaginationPages } from "@/lib/pagination";
import type { ResizeConfig } from "@/utils/image/resizer/resizerPipeline";
import { cn } from "@/lib/utils";
import type { ResizerFilter, ResizerQueueItem } from "../../../../types/resizer.types";
import ResizerImageCard from "./ResizerImageCard";

interface ResizerQueueSectionProps {
  items: readonly ResizerQueueItem[];
  config: ResizeConfig;
  configSignature: string;
  isBusy: boolean;
  onResizeOne: (id: string) => void;
  onRetryFailed: () => void;
  onRemoveOne: (id: string) => void;
  onPreviewOne: (id: string) => void;
}

const ITEMS_PER_PAGE = 12;

export default function ResizerQueueSection({
  items,
  config,
  configSignature,
  isBusy,
  onResizeOne,
  onRetryFailed,
  onRemoveOne,
  onPreviewOne,
}: ResizerQueueSectionProps) {
  const [filter, setFilter] = useState<ResizerFilter>("all");
  const [page, setPage] = useState(1);

  const counts = useMemo(() => {
    let pending = 0;
    let done = 0;
    let error = 0;
    for (const item of items) {
      if (item.status === "pending" || item.status === "processing") pending++;
      else if (item.status === "done") done++;
      else if (item.status === "error") error++;
    }
    return { all: items.length, pending, done, error };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (filter === "all") return items;
    if (filter === "pending") {
      return items.filter(
        (i) => i.status === "pending" || i.status === "processing",
      );
    }
    return items.filter((i) => i.status === filter);
  }, [items, filter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredItems.length / ITEMS_PER_PAGE),
  );
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredItems.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE,
  );
  const paginationButtons = buildPaginationPages(safePage, totalPages);

  if (items.length === 0) return null;

  const filterButtons: ReadonlyArray<{
    id: ResizerFilter;
    label: string;
    count: number;
    hideWhenZero?: boolean;
  }> = [
      { id: "all", label: "All", count: counts.all },
      { id: "pending", label: "Pending", count: counts.pending },
      { id: "done", label: "Resized", count: counts.done },
      {
        id: "error",
        label: "Errors",
        count: counts.error,
        hideWhenZero: true,
      },
    ];

  const startIdx =
    filteredItems.length === 0 ? 0 : (safePage - 1) * ITEMS_PER_PAGE + 1;
  const endIdx = Math.min(safePage * ITEMS_PER_PAGE, filteredItems.length);

  return (
    <section aria-label="Image resize queue" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter queue by status"
          className="inline-flex flex-wrap gap-1 rounded-xl border border-black/10 bg-black/[0.03] p-1 dark:border-white/15 dark:bg-white/[0.04]"
        >
          {filterButtons.map((btn) => {
            if (btn.hideWhenZero && btn.count === 0 && filter !== btn.id) {
              return null;
            }
            const active = filter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setFilter(btn.id);
                  setPage(1);
                }}
                className={cn(
                  "min-h-8 rounded-lg px-3 py-1 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50",
                  active
                    ? "bg-white text-[#141414] shadow-xs dark:bg-[#1856FF] dark:text-white"
                    : "text-[#141414]/65 hover:text-[#141414] dark:text-white/65 dark:hover:text-white",
                )}
              >
                {btn.label}{" "}
                <span className="font-mono opacity-80">({btn.count})</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {counts.error > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={onRetryFailed}
              className="h-8 text-xs"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Retry failed ({counts.error})
            </Button>
          )}
          <p className="font-mono text-xs text-[#141414]/60 dark:text-white/60">
            {filteredItems.length > 0
              ? `Showing ${startIdx}–${endIdx} of ${filteredItems.length}`
              : "0 matching"}
          </p>
        </div>
      </div>

      {pageItems.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {pageItems.map((item) => (
            <ResizerImageCard
              key={item.id}
              item={item}
              config={config}
              configSignature={configSignature}
              isBusy={isBusy}
              onResizeOne={onResizeOne}
              onRemoveOne={onRemoveOne}
              onPreviewOne={onPreviewOne}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-black/12 py-10 text-center dark:border-white/15">
          <p className="text-sm text-[#141414]/65 dark:text-white/65">
            No images currently match this filter.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setFilter("all");
              setPage(1);
            }}
          >
            Show all ({items.length})
          </Button>
        </div>
      )}

      {totalPages > 1 && (
        <nav
          aria-label="Queue pagination"
          className="flex flex-wrap items-center justify-center gap-1.5 pt-2"
        >
          <button
            type="button"
            onClick={() => setPage(Math.max(1, safePage - 1))}
            disabled={safePage === 1}
            aria-label="Previous page"
            className="flex size-9 items-center justify-center rounded-xl border border-black/10 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] text-[#141414] transition hover:border-[#1856FF]/40 hover:text-[#1856FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50 disabled:cursor-not-allowed disabled:opacity-35 dark:border-white/12 dark:text-white"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>

          {paginationButtons.map((entry, idx) =>
            entry === "..." ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-2 text-xs text-[#141414]/50 dark:text-white/50"
                aria-hidden="true"
              >
                ···
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                onClick={() => setPage(entry)}
                aria-label={`Go to page ${entry}`}
                aria-current={safePage === entry ? "page" : undefined}
                className={cn(
                  "flex size-9 items-center justify-center rounded-xl border font-mono text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50",
                  safePage === entry
                    ? "border-[#1856FF] bg-[#1856FF] text-white shadow-[0_4px_14px_-4px_rgba(24,86,255,0.55)]"
                    : "border-black/10 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] text-[#141414]/75 hover:border-[#1856FF]/40 hover:text-[#1856FF] dark:border-white/12 dark:text-white/75",
                )}
              >
                {entry}
              </button>
            ),
          )}

          <button
            type="button"
            onClick={() => setPage(Math.min(totalPages, safePage + 1))}
            disabled={safePage === totalPages}
            aria-label="Next page"
            className="flex size-9 items-center justify-center rounded-xl border border-black/10 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] text-[#141414] transition hover:border-[#1856FF]/40 hover:text-[#1856FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50 disabled:cursor-not-allowed disabled:opacity-35 dark:border-white/12 dark:text-white"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </nav>
      )}
    </section>
  );
}
