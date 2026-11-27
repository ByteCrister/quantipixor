// components/layout/client/HeaderScrollShell.tsx
// Client Component — owns ONLY the sticky scroll elevation state for <header>.
// All inner header markup (logo, links, dropdown contents, CTAs) is passed as
// React Server Component children from Header.tsx.
"use client";

import { type ReactNode, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

function subscribeScroll(callback: () => void): () => void {
  window.addEventListener("scroll", callback, { passive: true });
  return () => window.removeEventListener("scroll", callback);
}

function getScrolledSnapshot(): boolean {
  return window.scrollY > 8;
}

export default function HeaderScrollShell({
  children,
}: {
  children: ReactNode;
}) {
  const scrolled = useSyncExternalStore(
    subscribeScroll,
    getScrolledSnapshot,
    () => false
  );

  return (
    <header
      className={cn(
        "sticky top-0 z-40 w-full border-b transition-[background-color,box-shadow,backdrop-filter] duration-300",
        "bg-[color-mix(in_srgb,var(--surface)_68%,transparent)] backdrop-blur-2xl backdrop-saturate-150 supports-backdrop-filter:bg-[color-mix(in_srgb,var(--surface)_55%,transparent)]",
        "dark:bg-[color-mix(in_srgb,var(--surface)_45%,transparent)] dark:supports-backdrop-filter:bg-[color-mix(in_srgb,var(--surface)_38%,transparent)]",
        scrolled
          ? "border-[#1856FF]/15 shadow-[0_12px_40px_-12px_rgba(24,86,255,0.2)] dark:border-white/10 dark:shadow-[0_12px_48px_-12px_rgba(0,0,0,0.55)]"
          : "border-black/6 shadow-[inset_0_1px_0_0_var(--glass-highlight)] dark:border-white/8"
      )}
    >
      {children}
    </header>
  );
}
