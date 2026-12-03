export default function StripePageSkeleton() {
  return (
    <div className="relative min-h-screen w-full overflow-x-clip">
      <div
        className="pointer-events-none absolute left-0 top-0 h-72 w-72 -translate-x-1/3 rounded-full bg-[#1856FF]/10 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute right-0 top-32 h-56 w-56 translate-x-1/4 rounded-full bg-[#3A344E]/15 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-5xl px-4 py-8 md:px-6 md:py-12">
        {/* Header skeleton */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-3">
            <div className="h-5 w-40 animate-pulse rounded-full bg-black/8 dark:bg-white/10" />
            <div className="h-9 w-72 animate-pulse rounded-lg bg-black/8 dark:bg-white/10 md:h-10 md:w-96" />
            <div className="space-y-2 max-w-2xl">
              <div className="h-3.5 w-full animate-pulse rounded bg-black/8 dark:bg-white/10" />
              <div className="h-3.5 w-4/5 animate-pulse rounded bg-black/8 dark:bg-white/10" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="h-6 w-28 animate-pulse rounded-full bg-black/8 dark:bg-white/10" />
            <div className="h-6 w-40 animate-pulse rounded-full bg-black/8 dark:bg-white/10" />
          </div>
        </div>

        {/* Credential panel skeleton */}
        <div className="rounded-2xl border border-black/8 bg-white/75 p-6 backdrop-blur-xl dark:border-white/10 dark:bg-white/[0.04]">
          <div className="mb-5 flex items-center gap-3">
            <div className="h-10 w-10 animate-pulse rounded-xl bg-[#1856FF]/15" />
            <div className="space-y-2">
              <div className="h-4 w-52 animate-pulse rounded bg-black/8 dark:bg-white/10" />
              <div className="h-3 w-72 animate-pulse rounded bg-black/8 dark:bg-white/10" />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="h-24 animate-pulse rounded-xl bg-black/6 dark:bg-white/8" />
            <div className="h-24 animate-pulse rounded-xl bg-black/6 dark:bg-white/8" />
          </div>

          <div className="mt-5 space-y-2">
            <div className="h-3 w-44 animate-pulse rounded bg-black/8 dark:bg-white/10" />
            <div className="h-10.5 w-full animate-pulse rounded-xl bg-black/8 dark:bg-white/10" />
          </div>

          <div className="mt-4 h-14 w-full animate-pulse rounded-xl bg-[#07CA6B]/10" />
        </div>
      </div>
    </div>
  );
}
