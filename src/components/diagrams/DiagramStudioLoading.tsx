export default function DiagramStudioLoading() {
    return (
        <div className="flex h-[calc(100vh-4.85rem)] min-h-[480px] flex-col overflow-hidden bg-[var(--background)]">
            <div className="flex min-h-0 flex-1 overflow-hidden">
                <aside
                    className="hidden w-[216px] shrink-0 flex-col overflow-hidden border-r border-black/6 bg-[var(--surface)] lg:flex dark:border-white/8"
                >
                    <div className="flex items-center justify-between border-b border-black/6 px-3 py-2.5 dark:border-white/8">
                        <span className="text-xs font-semibold uppercase tracking-widest text-[#141414]/35 dark:text-white/30">
                            Diagrams
                        </span>
                        <div className="h-5 w-5 animate-pulse rounded-md bg-black/6 dark:bg-white/8" />
                    </div>
                    <div className="space-y-1 py-1">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="mx-1 px-2.5 py-2">
                                <div className="flex items-center gap-2.5">
                                    <div className="size-1.5 animate-pulse rounded-full bg-black/8 dark:bg-white/10" />
                                    <div className="h-3 w-24 animate-pulse rounded bg-black/6 dark:bg-white/8" />
                                </div>
                            </div>
                        ))}
                    </div>
                </aside>

                <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                    <header className="flex shrink-0 items-center gap-3 border-b border-black/6 px-4 py-2.5 dark:border-white/8">
                        <div className="h-7 w-7 animate-pulse rounded-lg bg-black/6 dark:bg-white/8" />
                        <div className="h-4 w-32 animate-pulse rounded bg-black/6 dark:bg-white/8" />
                        <div className="h-5 w-16 animate-pulse rounded-full bg-black/6 dark:bg-white/8" />
                        <div className="h-7 w-44 animate-pulse rounded-lg bg-black/6 dark:bg-white/8" />
                        <div className="flex-1" />
                        <div className="h-8 w-24 animate-pulse rounded-lg bg-black/6 dark:bg-white/8" />
                        <div className="h-8 w-20 animate-pulse rounded-lg bg-black/6 dark:bg-white/8" />
                    </header>

                    <div className="flex min-h-0 flex-1 overflow-hidden">
                        <div className="hidden w-64 shrink-0 border-r border-black/6 p-3 md:block dark:border-white/8">
                            <div className="mb-3 h-8 w-full animate-pulse rounded-lg bg-black/6 dark:bg-white/8" />
                            <div className="grid grid-cols-2 gap-2">
                                {[1, 2, 3, 4, 5, 6].map((i) => (
                                    <div key={i} className="h-16 animate-pulse rounded-lg bg-black/6 dark:bg-white/8" />
                                ))}
                            </div>
                        </div>
                        <div className="flex flex-1 items-center justify-center bg-[#f8fafd] p-8 dark:bg-[#0c0b10]">
                            <div className="h-56 w-3/4 max-w-md animate-pulse rounded-2xl bg-black/6 dark:bg-white/8" />
                        </div>
                        <div className="hidden w-68 shrink-0 border-l border-black/6 p-3 lg:block dark:border-white/8">
                            <div className="space-y-3">
                                {[1, 2, 3, 4].map((i) => (
                                    <div key={i} className="h-12 animate-pulse rounded-lg bg-black/6 dark:bg-white/8" />
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
