import type React from "react";

function Sk({
  className = "",
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={`animate-pulse bg-black/[0.07] dark:bg-white/8 ${className}`}
      style={style}
    />
  );
}

function StatCardSk({ accent }: { accent?: boolean }) {
  return (
    <div
      className={`rounded-2xl border bg-white p-5 shadow-sm dark:bg-white/4 ${
        accent
          ? "border-[#07CA6B]/25 ring-1 ring-[#07CA6B]/10"
          : "border-black/6 dark:border-white/10"
      }`}
    >
      <div className="flex gap-4">
        <Sk
          className={`h-12 w-12 shrink-0 rounded-2xl ${
            accent ? "bg-[#07CA6B]/10" : "bg-[#1856FF]/10"
          }`}
        />
        <div className="min-w-0 flex-1 space-y-1.5">
          <Sk className="h-2.5 w-20 rounded-full" />
          <Sk className="h-6 w-16 rounded-lg" />
          <Sk className="h-2.5 w-28 rounded-full" />
        </div>
      </div>
    </div>
  );
}

function ImageCardSk({ index }: { index: number }) {
  return (
    <div
      className="overflow-hidden rounded-2xl border border-black/6 bg-white shadow-sm dark:border-white/10 dark:bg-white/4"
      style={{ animationDelay: `${index * 30}ms` }}
    >
      <div className="p-3">
        <Sk className="mb-2 aspect-square w-full rounded-xl" />
        <Sk className="mb-1.5 h-2.5 w-3/4 rounded-full" />
        <Sk className="mb-1.5 h-2.5 w-1/2 rounded-full" />
        <Sk className="h-2.5 w-14 rounded-full" />
      </div>
    </div>
  );
}

export default function BatchCompressorSkeleton({
  gridCount = 8,
}: {
  gridCount?: number;
}) {
  return (
    <section
      className="relative w-full overflow-x-clip"
      aria-busy="true"
      aria-label="Loading batch image compressor"
    >
      <div
        className="pointer-events-none absolute left-0 top-0 h-72 w-72 -translate-x-1/3 rounded-full bg-[#1856FF]/10 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute right-0 top-32 h-56 w-56 translate-x-1/4 rounded-full bg-[#3A344E]/15 blur-3xl"
        aria-hidden
      />

      <div className="relative mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12">
        <div className="relative mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-3">
            <Sk className="h-5 w-24 rounded-full" />
            <Sk className="h-9 w-64 rounded-xl" />
            <Sk className="h-3.5 w-72 rounded-full" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Sk className="h-5 w-16 rounded-full" />
            <Sk className="h-5 w-24 rounded-full" />
            <Sk className="h-5 w-20 rounded-full" />
            <Sk className="h-5 w-16 rounded-full" />
          </div>
        </div>

        <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCardSk />
          <StatCardSk />
          <StatCardSk />
          <StatCardSk accent />
        </div>

        <div className="mb-6 space-y-3 rounded-2xl border border-[#1856FF]/25 bg-[#1856FF]/4 p-4 shadow-sm dark:border-[#1856FF]/30">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sk className="h-4 w-4 rounded-full" />
              <Sk className="h-3.5 w-28 rounded-full" />
            </div>
            <Sk className="h-3 w-12 rounded-full" />
          </div>
          <Sk className="h-2.5 w-full rounded-full" />
        </div>

        <div className="mb-6 rounded-2xl border border-black/6 bg-white shadow-sm dark:border-white/10 dark:bg-white/4">
          <div className="grid gap-6 p-6 md:grid-cols-3">
            <div className="space-y-2">
              <Sk className="h-3.5 w-20 rounded-full" />
              <Sk className="h-3 w-40 rounded-full" />
              <Sk className="h-9 w-full rounded-xl" />
            </div>
            <div className="space-y-2">
              <Sk className="h-3.5 w-32 rounded-full" />
              <Sk className="h-3 w-44 rounded-full" />
              <Sk className="h-9 w-full rounded-xl" />
            </div>
            <div className="space-y-2">
              <Sk className="h-3.5 w-24 rounded-full" />
              <Sk className="h-3 w-40 rounded-full" />
              <Sk className="mt-3 h-2 w-full rounded-full" />
            </div>
          </div>
        </div>

        <div className="relative mb-6 rounded-3xl border-2 border-dashed border-[#3A344E]/20 bg-[#3A344E]/3 p-10 text-center dark:border-white/10">
          <Sk className="mx-auto mb-4 h-12 w-12 rounded-full" />
          <Sk className="mx-auto h-10 w-36 rounded-full" />
          <Sk className="mx-auto mt-3 h-3 w-64 rounded-full" />
        </div>

        <div className="mb-6 flex flex-wrap items-center gap-3">
          <Sk className="h-11 w-44 rounded-xl" />
          <div className="flex items-center gap-2">
            <Sk className="h-9 w-36 rounded-xl" />
            <Sk className="h-11 w-40 rounded-xl" />
          </div>
          <Sk className="h-11 w-24 rounded-xl" />
          <Sk className="h-11 w-24 rounded-xl" />
        </div>

        <div className="mb-6 flex flex-wrap gap-2">
          {[52, 60, 52, 80].map((w, i) => (
            <Sk key={i} className="h-5 rounded-full" style={{ width: w }} />
          ))}
        </div>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: gridCount }).map((_, i) => (
            <ImageCardSk key={i} index={i} />
          ))}
        </div>
      </div>
    </section>
  );
}
