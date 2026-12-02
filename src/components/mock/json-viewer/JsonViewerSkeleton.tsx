"use client";

function Sk({
  className = "",
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={`animate-pulse bg-black/[0.06] dark:bg-white/[0.08] ${className}`}
      style={style}
    />
  );
}

export default function JsonViewerSkeleton() {
  return (
    <main className="relative w-full overflow-x-clip">
      <div className="relative mx-auto max-w-7xl px-4 py-8 md:px-6 md:py-10">
        {/* Header Skeleton matching ToolPageHeader */}
        <header className="mb-6 flex flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-3">
              <Sk className="h-6 w-40 rounded-full" />
              <Sk className="h-10 w-80 rounded-xl" />
              <Sk className="h-4 w-full max-w-xl rounded-full" />
            </div>
            <div className="flex gap-2">
              <Sk className="h-7 w-32 rounded-full" />
              <Sk className="h-7 w-36 rounded-full" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            {[96, 108, 112, 104, 100, 112, 116].map((w, i) => (
              <Sk
                key={i}
                className="h-6 rounded-full"
                style={{ width: `${w}px` }}
              />
            ))}
          </div>
        </header>

        {/* Split Workbench Skeleton */}
        <section className="overflow-hidden rounded-3xl border border-black/10 bg-[color-mix(in_srgb,var(--surface)_90%,transparent)] dark:border-white/12">
          {/* Top toolbar */}
          <div className="flex items-center justify-between gap-2 border-b border-black/8 px-3.5 py-2.5 dark:border-white/10">
            <Sk className="h-9 w-52 rounded-xl" />
            <div className="flex gap-2">
              <Sk className="h-8 w-24 rounded-xl" />
              <Sk className="h-8 w-20 rounded-xl" />
              <Sk className="h-8 w-16 rounded-xl" />
              <Sk className="h-8 w-24 rounded-xl" />
            </div>
          </div>

          {/* Split body */}
          <div className="grid h-[620px] grid-cols-1 lg:grid-cols-[44%_1fr]">
            <div className="flex flex-col border-r border-black/8 p-3.5 dark:border-white/10">
              <div className="mb-3 flex justify-between">
                <Sk className="h-6 w-24 rounded-lg" />
                <Sk className="h-6 w-40 rounded-lg" />
              </div>
              <Sk className="flex-1 rounded-xl" />
            </div>
            <div className="hidden flex-col p-3.5 lg:flex">
              <div className="mb-3 flex gap-2">
                <Sk className="h-8 w-24 rounded-lg" />
                <Sk className="h-8 w-24 rounded-lg" />
                <Sk className="h-8 w-20 rounded-lg" />
                <Sk className="h-8 w-28 rounded-lg" />
              </div>
              <div className="space-y-2.5 pt-2">
                {[85, 70, 92, 60, 78, 88, 52, 74, 82, 65].map((w, idx) => (
                  <Sk
                    key={idx}
                    className="h-6 rounded-lg"
                    style={{ width: `${w}%` }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Bottom status bar */}
          <div className="flex items-center justify-between border-t border-black/8 px-3.5 py-2 dark:border-white/10">
            <Sk className="h-5 w-28 rounded-full" />
            <Sk className="h-4 w-72 rounded-full" />
          </div>
        </section>
      </div>
    </main>
  );
}
