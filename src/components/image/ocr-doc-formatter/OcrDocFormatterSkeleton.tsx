function Sk({ className = "" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-xl bg-black/8 dark:bg-white/10 ${className}`}
    />
  );
}

export default function OcrDocFormatterSkeleton() {
  return (
    <main className="relative w-full overflow-x-clip">
      <div className="relative mx-auto max-w-5xl px-4 py-8 md:px-6 md:py-12">
        <header className="mb-8 space-y-3">
          <Sk className="h-5 w-36 rounded-full" />
          <Sk className="h-10 w-80 max-w-full" />
          <Sk className="h-4 w-[520px] max-w-full" />
          <div className="flex flex-wrap gap-2 pt-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Sk key={i} className="h-6 w-20 rounded-full" />
            ))}
          </div>
        </header>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-3xl border border-black/8 bg-white/75 p-8 dark:border-white/10 dark:bg-white/[0.04] lg:col-span-7">
            <Sk className="mx-auto mb-4 h-12 w-12 rounded-2xl" />
            <Sk className="mx-auto mb-3 h-10 w-44 rounded-full" />
            <Sk className="mx-auto h-3.5 w-72 max-w-full" />
          </div>

          <div className="space-y-4 rounded-2xl border border-black/8 bg-white/75 p-6 dark:border-white/10 dark:bg-white/[0.04] lg:col-span-5">
            <Sk className="h-5 w-40" />
            <Sk className="h-14 w-full" />
            <Sk className="h-14 w-full" />
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Sk key={i} className="h-8 w-20 rounded-full" />
              ))}
            </div>
            <Sk className="h-10 w-full" />
          </div>
        </div>
      </div>
    </main>
  );
}
