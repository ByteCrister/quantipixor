function Sk({ className = "" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-xl bg-black/[0.07] dark:bg-white/10 ${className}`}
    />
  );
}

export default function RemoveBgSkeleton() {
  return (
    <main className="relative w-full overflow-x-clip">
      <div className="relative mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12">
        <header className="mb-8 space-y-3">
          <Sk className="h-5 w-28 rounded-full" />
          <Sk className="h-9 w-72 max-w-full" />
          <Sk className="h-4 w-[480px] max-w-full" />
          <div className="flex flex-wrap gap-2 pt-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Sk key={i} className="h-6 w-20 rounded-full" />
            ))}
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="rounded-3xl border border-black/8 bg-white/80 p-8 dark:border-white/10 dark:bg-white/[0.04]">
            <Sk className="mx-auto mb-4 h-12 w-12 rounded-2xl" />
            <Sk className="mx-auto mb-3 h-10 w-40 rounded-full" />
            <Sk className="mx-auto h-3.5 w-64 max-w-full" />
          </div>

          <div className="space-y-3 rounded-2xl border border-black/8 bg-white/80 p-5 dark:border-white/10 dark:bg-white/[0.04]">
            <Sk className="h-5 w-36" />
            <Sk className="h-14 w-full" />
            <Sk className="h-14 w-full" />
            <Sk className="h-10 w-full" />
          </div>
        </div>
      </div>
    </main>
  );
}
