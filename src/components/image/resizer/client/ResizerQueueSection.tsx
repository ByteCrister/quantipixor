"use client";

import { useMemo, useState } from "react";
import { buildPaginationPages } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import type { ResizerFilter, ResizerQueueItem } from "../resizerTypes";
import ResizerImageCard from "./ResizerImageCard";

interface ResizerQueueSectionProps {
  items: readonly ResizerQueueItem[];
  isBatchRunning: boolean;
  onResizeOne: (id: string) => void;
  onRemoveOne: (id: string) => void;
}

const ITEMS_PER_PAGE = 12;

export default function ResizerQueueSection({
  items,
  isBatchRunning,
  onResizeOne,
  onRemoveOne,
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

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / ITEMS_PER_PAGE));
  // Derive clamped current page instead of calling setState inside useEffect
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredItems.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE,
  );
  const paginationButtons = buildPaginationPages(safePage, totalPages);

  if (items.length === 0) return null;

  return (
    <section aria-label="Queued images to resize" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter queue by status"
          className="inline-flex flex-wrap rounded-xl border border-black/10 bg-black/[0.03] p-1 dark:border-white/15 dark:bg-white/[0.04]"
        >
          {(
            [
              { id: "all", label: `All (${counts.all})` },
              { id: "pending", label: `Pending (${counts.pending})` },
              { id: "done", label: `Resized (${counts.done})` },
              { id: "error", label: `Errors (${counts.error})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => {
                setFilter(tab.id);
                setPage(1);
              }}
              className={cn(
                "rounded-lg px-3 py-1 text-xs font-medium transition",
                filter === tab.id
                  ? "bg-white text-[#141414] shadow-xs dark:bg-[#1856FF] dark:text-white"
                  : "text-[#141414]/65 hover:text-[#141414] dark:text-white/65 dark:hover:text-white",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <p className="font-mono text-xs text-[#141414]/60 dark:text-white/60">
          Showing {pageItems.length} of {filteredItems.length}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {pageItems.map((item) => (
          <ResizerImageCard
            key={item.id}
            item={item}
            isBatchRunning={isBatchRunning}
            onResizeOne={onResizeOne}
            onRemoveOne={onRemoveOne}
          />
        ))}
      </div>

      {totalPages > 1 && (
        <nav
          aria-label="Queue pagination"
          className="flex flex-wrap items-center justify-center gap-1.5 pt-2"
        >
          {paginationButtons.map((entry, idx) =>
            entry === "..." ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-2 text-xs text-[#141414]/50 dark:text-white/50"
              >
                ...
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                onClick={() => setPage(entry)}
                aria-current={safePage === entry ? "page" : undefined}
                className={cn(
                  "min-w-8 rounded-lg border px-2.5 py-1 font-mono text-xs transition",
                  safePage === entry
                    ? "border-[#1856FF] bg-[#1856FF] text-white"
                    : "border-black/10 text-[#141414]/75 hover:border-[#1856FF]/40 dark:border-white/15 dark:text-white/75",
                )}
              >
                {entry}
              </button>
            ),
          )}
        </nav>
      )}
    </section>
  );
}
