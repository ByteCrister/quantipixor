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

export default function DocumentCompressorSkeleton() {
  return (
    <section
      className="relative w-full overflow-x-clip"
      aria-label="Loading document compressor"
    >
      <div className="relative mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12">
        <div className="mb-8 space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-3">
              <Sk className="h-5 w-28 rounded-full" />
              <Sk className="h-9 w-72 rounded-xl" />
              <Sk className="h-4 w-96 max-w-full rounded-full" />
            </div>
            <div className="flex gap-2">
              <Sk className="h-6 w-28 rounded-full" />
              <Sk className="h-6 w-28 rounded-full" />
              <Sk className="h-6 w-20 rounded-full" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 9 }).map((_, idx) => (
              <Sk key={idx} className="h-6 w-16 rounded-full" />
            ))}
          </div>
        </div>

        <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCardSk />
          <StatCardSk />
          <StatCardSk />
          <StatCardSk accent />
        </div>

        <div className="mb-6 rounded-2xl border border-black/6 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-white/4">
          <Sk className="mb-4 h-4 w-36 rounded-full" />
          <div className="grid gap-3 md:grid-cols-3">
            <Sk className="h-24 rounded-2xl" />
            <Sk className="h-24 rounded-2xl" />
            <Sk className="h-24 rounded-2xl" />
          </div>
          <Sk className="mt-4 h-14 w-full rounded-2xl" />
        </div>

        <div className="mb-6 rounded-3xl border-2 border-dashed border-[#3A344E]/20 bg-[#3A344E]/3 p-10 text-center dark:border-white/10">
          <Sk className="mx-auto mb-4 h-12 w-12 rounded-full" />
          <Sk className="mx-auto h-11 w-48 rounded-full" />
          <Sk className="mx-auto mt-3 h-3.5 w-72 max-w-full rounded-full" />
        </div>

        <div className="mb-6 flex flex-wrap gap-3">
          <Sk className="h-12 w-44 rounded-full" />
          <Sk className="h-12 w-40 rounded-full" />
          <Sk className="h-12 w-24 rounded-full" />
          <Sk className="h-12 w-24 rounded-full" />
        </div>

        <div className="rounded-2xl border border-black/6 bg-white p-8 shadow-sm dark:border-white/10 dark:bg-white/4">
          <Sk className="mx-auto h-4 w-80 max-w-full rounded-full" />
        </div>
      </div>
    </section>
  );
}
