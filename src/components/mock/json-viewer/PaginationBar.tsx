"use client";

import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { buildPaginationPages } from "@/lib/pagination";

const PAGE_SIZE_OPTIONS = [12, 24, 48, 96];

export default function PaginationBar({
  page,
  totalPages,
  pageSize,
  totalItems,
  onPage,
  onPageSize,
}: {
  page: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  onPage: (p: number) => void;
  onPageSize: (s: number) => void;
}) {
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalItems);
  const pages = buildPaginationPages(page, totalPages, 1);

  return (
    <div className="flex flex-col items-center justify-between gap-3 pt-2 sm:flex-row">
      <span className="text-xs text-[#141414]/60 dark:text-white/50">
        Showing{" "}
        <span className="font-semibold text-[#141414] dark:text-white">
          {from}–{to}
        </span>{" "}
        of{" "}
        <span className="font-semibold text-[#141414] dark:text-white">
          {totalItems.toLocaleString()}
        </span>{" "}
        entries
      </span>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPage(1)}
          disabled={page === 1}
          aria-label="First page"
          className="inline-flex size-8 items-center justify-center rounded-lg border border-black/10 text-[#141414]/60 transition-colors hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-30 dark:border-white/10 dark:text-white/55 dark:hover:bg-white/10"
        >
          <ChevronsLeft className="size-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onPage(page - 1)}
          disabled={page === 1}
          aria-label="Previous page"
          className="inline-flex size-8 items-center justify-center rounded-lg border border-black/10 text-[#141414]/60 transition-colors hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-30 dark:border-white/10 dark:text-white/55 dark:hover:bg-white/10"
        >
          <ChevronLeft className="size-3.5" aria-hidden="true" />
        </button>

        {pages.map((p, i) =>
          p === "..." ? (
            <span
              key={`ellipsis-${i}`}
              className="px-1 text-xs text-[#141414]/45 dark:text-white/40"
            >
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPage(p as number)}
              aria-current={p === page ? "page" : undefined}
              className={`h-8 min-w-8 rounded-lg border px-2 text-xs font-medium transition-colors ${
                p === page
                  ? "border-[#1856FF] bg-[#1856FF] text-white shadow-sm"
                  : "border-black/10 text-[#141414]/70 hover:bg-black/5 dark:border-white/10 dark:text-white/70 dark:hover:bg-white/10"
              }`}
            >
              {p}
            </button>
          ),
        )}

        <button
          type="button"
          onClick={() => onPage(page + 1)}
          disabled={page === totalPages}
          aria-label="Next page"
          className="inline-flex size-8 items-center justify-center rounded-lg border border-black/10 text-[#141414]/60 transition-colors hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-30 dark:border-white/10 dark:text-white/55 dark:hover:bg-white/10"
        >
          <ChevronRight className="size-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onPage(totalPages)}
          disabled={page === totalPages}
          aria-label="Last page"
          className="inline-flex size-8 items-center justify-center rounded-lg border border-black/10 text-[#141414]/60 transition-colors hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-30 dark:border-white/10 dark:text-white/55 dark:hover:bg-white/10"
        >
          <ChevronsRight className="size-3.5" aria-hidden="true" />
        </button>

        <label htmlFor="json-cards-page-size" className="sr-only">
          Cards per page
        </label>
        <select
          id="json-cards-page-size"
          value={pageSize}
          onChange={(e) => {
            onPageSize(Number(e.target.value));
            onPage(1);
          }}
          className="ml-1 h-8 cursor-pointer rounded-lg border border-black/10 bg-[var(--surface)] px-2 text-xs font-medium text-[#141414]/80 outline-none focus-visible:border-[#1856FF] dark:border-white/12 dark:bg-white/5 dark:text-white/80"
        >
          {PAGE_SIZE_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s} / page
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
