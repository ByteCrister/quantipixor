// Matches FaviconGeneratorPage's Card / #1856FF / #3A344E token palette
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

export default function FaviconGeneratorSkeleton() {
  return (
    <main className="relative w-full overflow-x-clip">
      <div className="pointer-events-none absolute left-0 top-0 h-72 w-72 -translate-x-1/3 rounded-full bg-[#1856FF]/10 blur-3xl" />
      <div className="pointer-events-none absolute right-0 top-32 h-56 w-56 translate-x-1/4 rounded-full bg-[#3A344E]/15 blur-3xl" />

      <div className="relative mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12">
        {/* Page header */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-3">
            <Sk className="h-5 w-24 rounded-full" />
            <Sk className="h-10 w-64 max-w-full rounded-xl" />
            <Sk className="h-3.5 w-full max-w-xl rounded-full" />
            <Sk className="h-3.5 w-3/4 max-w-md rounded-full" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Sk className="h-6 w-28 rounded-full" />
            <Sk className="h-6 w-20 rounded-full" />
          </div>
        </div>

        {/* Format chips */}
        <div className="mb-8 flex flex-wrap gap-2">
          {[116, 84, 108, 128, 104, 100, 118].map((w, i) => (
            <Sk key={i} className="h-6 rounded-full" style={{ width: w }} />
          ))}
        </div>

        {/* Upload dropzone card */}
        <div className="mb-4 rounded-2xl border border-black/6 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-white/4">
          <div className="rounded-3xl border-2 border-dashed border-[#3A344E]/20 bg-[#3A344E]/3 p-8 text-center dark:border-white/10">
            <Sk className="mx-auto mb-4 size-12 rounded-full" />
            <Sk className="mx-auto mt-4 h-10 w-44 rounded-full" />
            <Sk className="mx-auto mt-3 h-3.5 w-80 max-w-full rounded-full" />
          </div>
        </div>

        {/* 3 highlight cards */}
        <div className="grid gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="flex items-start gap-3 rounded-2xl border border-black/6 bg-white p-4 dark:border-white/10 dark:bg-white/4"
            >
              <Sk className="size-9 shrink-0 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Sk className="h-3.5 w-28 rounded-full" />
                <Sk className="h-3 w-full rounded-full" />
                <Sk className="h-3 w-4/5 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
