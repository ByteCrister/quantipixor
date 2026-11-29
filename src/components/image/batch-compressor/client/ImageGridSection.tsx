"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, Eye, Loader2, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatBytes } from "@/utils/image/shared/formatBytes";
import { cn } from "@/lib/utils";
import type { ImageItem } from "@/types/index.types";

export function ImageGridSection({
  imagesCount,
  pagedImages,
  safePage,
  totalPages,
  itemsPerPage,
  pageNumbers,
  completedCount,
  pendingCount,
  errorCount,
  isCompressing,
  isDownloading,
  onRemoveImage,
  onPreviewImage,
  onPageChange,
}: {
  imagesCount: number;
  pagedImages: ImageItem[];
  safePage: number;
  totalPages: number;
  itemsPerPage: number;
  pageNumbers: (number | "...")[];
  completedCount: number;
  pendingCount: number;
  errorCount: number;
  isCompressing: boolean;
  isDownloading: boolean;
  onRemoveImage: (image: ImageItem, globalIndex: number) => void;
  onPreviewImage: (id: string) => void;
  onPageChange: (page: number) => void;
}) {
  return (
    <>
      <div className="mb-6 flex flex-wrap gap-2">
        <Badge variant="default">Done: {completedCount}</Badge>
        <Badge variant="warning">Pending: {pendingCount}</Badge>
        {errorCount > 0 && (
          <Badge
            variant="secondary"
            className="border-[#EA2143]/30 text-[#EA2143]"
          >
            Errors: {errorCount}
          </Badge>
        )}
        {totalPages > 1 && (
          <Badge variant="outline" className="font-mono text-[10px]">
            Page {safePage}/{totalPages} · {imagesCount} total
          </Badge>
        )}
      </div>

      {imagesCount > 0 ? (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
            {pagedImages.map((image, localIndex) => {
              const globalIndex = (safePage - 1) * itemsPerPage + localIndex;
              return (
                <Card
                  key={image.id}
                  className="overflow-hidden border-black/6 transition-shadow hover:shadow-[0_12px_40px_-16px_rgba(24,86,255,0.2)] dark:border-white/10"
                >
                  <CardContent className="p-3">
                    {image.previewUrl && (
                      <div className="relative mb-2 aspect-square w-full overflow-hidden rounded-xl bg-[#3A344E]/5 dark:bg-white/5">
                        <Image
                          src={image.previewUrl}
                          alt={image.originalName}
                          fill
                          className="object-cover"
                          sizes="(max-width: 768px) 50vw, 25vw"
                          decoding="async"
                          unoptimized
                        />
                        {image.status === "processing" && (
                          <div className="absolute inset-0 flex items-center justify-center bg-[#141414]/40 backdrop-blur-[2px]">
                            <Loader2
                              className="size-8 animate-spin text-white"
                              aria-hidden
                            />
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={isCompressing || isDownloading}
                          onClick={() => onRemoveImage(image, globalIndex)}
                          className={cn(
                            "absolute right-2 top-2 flex size-9 items-center justify-center rounded-full border border-white/25 bg-[#141414]/55 text-white shadow-md backdrop-blur-sm transition",
                            "hover:border-white/40 hover:bg-[#EA2143]/90",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80",
                            (isCompressing || isDownloading) &&
                              "cursor-not-allowed opacity-40",
                          )}
                          aria-label={`Remove ${image.originalName}`}
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPreviewImage(image.id)}
                          className={cn(
                            "absolute bottom-2 right-2 flex size-9 items-center justify-center rounded-full border border-white/25 bg-[#141414]/55 text-white shadow-md backdrop-blur-sm transition",
                            "hover:border-white/40 hover:bg-[#1856FF]/85",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80",
                          )}
                          aria-label={`Preview ${image.originalName}`}
                        >
                          <Eye className="size-4" aria-hidden />
                        </button>
                      </div>
                    )}
                    <p className="truncate font-mono text-[10px] text-[#3A344E] dark:text-white/50">
                      {image.originalName}
                    </p>
                    <p className="mt-1 text-xs text-[#141414]/60 dark:text-white/55">
                      {formatBytes(image.size)}
                      {image.compressedBlob && (
                        <>
                          {" → "}
                          <span className="font-medium text-[#07CA6B]">
                            {formatBytes(image.compressedBlob.size)}
                          </span>
                        </>
                      )}
                    </p>
                    <p className="mt-1 text-xs">
                      <span
                        className={cn(
                          "font-semibold",
                          image.status === "completed" && "text-[#07CA6B]",
                          image.status === "error" && "text-[#EA2143]",
                          image.status === "processing" && "text-[#E89558]",
                          image.status === "pending" &&
                            "text-[#141414]/55 dark:text-white/45",
                        )}
                      >
                        {image.status}
                      </span>
                    </p>
                    {image.error && (
                      <p className="mt-1 text-xs text-[#EA2143]">
                        {image.error}
                      </p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="mt-8">
              <div className="flex items-center justify-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onPageChange(Math.max(1, safePage - 1))}
                  disabled={safePage === 1}
                  className={cn(
                    "flex size-9 items-center justify-center rounded-xl border border-black/8 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] text-[#141414] transition dark:border-white/10 dark:text-white",
                    "hover:border-[#1856FF]/40 hover:bg-[#1856FF]/8 hover:text-[#1856FF]",
                    "disabled:cursor-not-allowed disabled:opacity-35",
                  )}
                  aria-label="Previous page"
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </button>

                {pageNumbers.map((page, i) =>
                  page === "..." ? (
                    <span
                      key={`ellipsis-${i}`}
                      className="flex size-9 items-center justify-center text-sm text-[#141414]/35 dark:text-white/35"
                      aria-hidden
                    >
                      ···
                    </span>
                  ) : (
                    <button
                      key={page}
                      type="button"
                      onClick={() => onPageChange(page)}
                      className={cn(
                        "flex size-9 items-center justify-center rounded-xl border text-sm font-semibold transition",
                        safePage === page
                          ? "border-[#1856FF] bg-[#1856FF] text-white shadow-[0_4px_14px_-4px_rgba(24,86,255,0.55)]"
                          : "border-black/8 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] text-[#141414] hover:border-[#1856FF]/40 hover:bg-[#1856FF]/8 hover:text-[#1856FF] dark:border-white/10 dark:text-white",
                      )}
                      aria-label={`Go to page ${page}`}
                      aria-current={safePage === page ? "page" : undefined}
                    >
                      {page}
                    </button>
                  ),
                )}

                <button
                  type="button"
                  onClick={() =>
                    onPageChange(Math.min(totalPages, safePage + 1))
                  }
                  disabled={safePage === totalPages}
                  className={cn(
                    "flex size-9 items-center justify-center rounded-xl border border-black/8 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] text-[#141414] transition dark:border-white/10 dark:text-white",
                    "hover:border-[#1856FF]/40 hover:bg-[#1856FF]/8 hover:text-[#1856FF]",
                    "disabled:cursor-not-allowed disabled:opacity-35",
                  )}
                  aria-label="Next page"
                >
                  <ChevronRight className="size-4" aria-hidden />
                </button>
              </div>

              <p className="mt-2 text-center text-xs text-[#141414]/40 dark:text-white/35">
                Showing{" "}
                <span className="font-medium text-[#141414]/65 dark:text-white/55">
                  {(safePage - 1) * itemsPerPage + 1}–
                  {Math.min(safePage * itemsPerPage, imagesCount)}
                </span>{" "}
                of {imagesCount} images
              </p>
            </div>
          )}
        </>
      ) : (
        <p className="py-12 text-center text-sm text-[#141414]/50 dark:text-white/45">
          No images yet — upload to see stats and progress.
        </p>
      )}
    </>
  );
}
