function Sk({ className = "" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-xl bg-black/[0.07] dark:bg-white/10 ${className}`}
    />
  );
}

export default function ImageResizerSkeleton() {
  return (
    <main className="relative w-full overflow-x-clip">
      <div className="relative mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12">
        <header className="mb-8 space-y-3">
          <Sk className="h-5 w-28 rounded-full" />
          <Sk className="h-9 w-72 max-w-full" />
          <Sk className="h-4 w-[540px] max-w-full" />
          <div className="flex flex-wrap gap-2 pt-2">
            {Array.from({ length: 7 }).map((_, i) => (
              <Sk key={i} className="h-6 w-24 rounded-full" />
            ))}
          </div>
        </header>

        <div className="mb-4 rounded-3xl border border-black/8 bg-white/80 p-8 dark:border-white/10 dark:bg-white/[0.04]">
          <Sk className="mx-auto mb-4 h-12 w-12 rounded-2xl" />
          <Sk className="mx-auto mb-3 h-10 w-48 rounded-full" />
          <Sk className="mx-auto h-3.5 w-80 max-w-full" />
        </div>

        <Sk className="mb-6 h-10 w-full rounded-2xl" />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-black/8 bg-white/80 p-6 dark:border-white/10 dark:bg-white/[0.04]">
            <div className="flex items-center justify-between">
              <Sk className="h-5 w-40" />
              <Sk className="h-8 w-36 rounded-xl" />
            </div>
            <div className="grid grid-cols-[1fr_auto_1fr] gap-2">
              <Sk className="h-10 w-full" />
              <Sk className="h-10 w-20" />
              <Sk className="h-10 w-full" />
            </div>
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Sk key={i} className="h-8 w-28 rounded-full" />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Sk key={i} className="h-14 w-full" />
              ))}
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-black/8 bg-white/80 p-6 dark:border-white/10 dark:bg-white/[0.04]">
            <Sk className="h-5 w-40" />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Sk key={i} className="h-14 w-full" />
              ))}
            </div>
            <Sk className="h-8 w-full" />
            <Sk className="h-10 w-full rounded-full" />
            <Sk className="h-10 w-full rounded-full" />
          </div>
        </div>
      </div>
    </main>
  );
}
