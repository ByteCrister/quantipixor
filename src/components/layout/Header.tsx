// components/layout/Header.tsx
// React Server Component — owns all SEO-relevant navigation markup, branding,
// category icons, labels, descriptions, and semantic <Link> elements.
// Only interactive state (scroll elevation, dropdown toggle, mobile drawer open/close)
// is delegated to thin client wrappers in ./client/.

import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import QuantipixorIcon from "@/components/global/QuantipixorIcon";
import HeaderScrollShell from "@/components/layout/client/HeaderScrollShell";
import NavDropdown from "@/components/layout/client/NavDropdown";
import MobileNavDrawer, {
  MobileNavProvider,
  MobileNavTrigger,
} from "@/components/layout/client/MobileNavDrawer";
import { navCategories, staticLinks } from "@/data/navigation";

const navPillLink =
  "inline-flex items-center rounded-full px-4 py-2 text-sm font-medium text-foreground/75 transition-colors hover:text-[#1856FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/40 focus-visible:ring-offset-2 dark:text-white/70 dark:hover:text-white dark:focus-visible:ring-offset-[#0c0b10]";

const dropdownItemLink = cn(
  "group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-150",
  "text-foreground/80 hover:bg-[#1856FF]/6 hover:text-[#1856FF]",
  "dark:text-white/70 dark:hover:bg-white/6 dark:hover:text-white",
  "focus-visible:outline-none focus-visible:bg-[#1856FF]/6 focus-visible:ring-2 focus-visible:ring-[#1856FF]/40"
);

const mobileNavItem =
  "block w-full rounded-xl px-4 py-3 text-left text-base font-medium text-foreground/80 transition-all hover:bg-[#1856FF]/10 hover:text-[#1856FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/40 dark:text-white/80 dark:hover:bg-white/10 dark:hover:text-white";

export default function Header() {
  return (
    <MobileNavProvider>
      <HeaderScrollShell>
        {/* Decorative bottom-edge gradient line */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-linear-to-r from-transparent via-[#1856FF]/35 to-transparent dark:via-[#1856FF]/45"
          aria-hidden="true"
        />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4 py-3.5 md:py-4">
            {/* ── Logo / home link (server-rendered) ── */}
            <Link
              href="/"
              className="group flex items-center gap-3 rounded-2xl pr-3 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/45 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0c0b10]"
              aria-label="Quantipixor — Go to homepage"
            >
              <span className="relative">
                <span
                  className="absolute -inset-2 rounded-2xl bg-linear-to-br from-[#1856FF]/25 via-transparent to-purple-500/20 opacity-70 blur-lg transition-opacity group-hover:opacity-100 dark:from-[#1856FF]/35 dark:to-purple-500/25"
                  aria-hidden="true"
                />
                <span className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] shadow-[0_8px_24px_-8px_rgba(24,86,255,0.35)] ring-1 ring-[#1856FF]/20 backdrop-blur-md dark:bg-white/[0.07] dark:ring-white/10 md:h-12 md:w-12">
                  <QuantipixorIcon className="h-7 w-7 transition-transform duration-300 group-hover:scale-105 md:h-8 md:w-8" />
                </span>
              </span>
              <span className="flex flex-col items-start text-left">
                <span className="bg-linear-to-r from-[#3A344E] via-[#1856FF] to-[#3A344E] bg-clip-text text-xl font-bold tracking-tight text-transparent dark:from-white dark:via-[#a5b4fc] dark:to-white md:text-2xl">
                  Quantipixor
                </span>
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-foreground/45 dark:text-white/40">
                  Batch · Private · Fast
                </span>
              </span>
            </Link>

            {/* ── Desktop navigation (server-rendered links & descriptions) ── */}
            <nav
              className="hidden md:flex md:items-center md:gap-2"
              aria-label="Primary"
            >
              {/* Static pill links (About, Help) */}
              <ul
                className="flex items-center gap-0.5 rounded-full border border-black/[0.07] bg-black/2 p-1 shadow-inner backdrop-blur-sm dark:border-white/10 dark:bg-white/4"
                aria-label="Information"
              >
                {staticLinks.map((link) => (
                  <li key={link.route}>
                    <Link href={link.route} className={navPillLink}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>

              {/* Dropdown menus driven by server config */}
              {navCategories.map((cat) => (
                <NavDropdown
                  key={cat.id}
                  id={`desktop-nav-${cat.id}`}
                  triggerLabel={
                    <>
                      <span aria-hidden="true">{cat.icon}</span>
                      <span>{cat.label}</span>
                    </>
                  }
                >
                  <ul className="p-1.5" aria-label={cat.label}>
                    {cat.items.map((item) => (
                      <li key={item.route}>
                        <Link href={item.route} className={dropdownItemLink}>
                          <span
                            aria-hidden="true"
                            className={cn(
                              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors duration-150",
                              "border-black/8 bg-black/3 text-foreground/60 group-hover:border-[#1856FF]/25 group-hover:bg-[#1856FF]/8 group-hover:text-[#1856FF]",
                              "dark:border-white/8 dark:bg-white/4 dark:text-white/50 dark:group-hover:border-[#1856FF]/30 dark:group-hover:bg-[#1856FF]/10 dark:group-hover:text-blue-300"
                            )}
                          >
                            {item.icon}
                          </span>
                          <span className="flex min-w-0 flex-col">
                            <span className="text-sm font-semibold leading-tight">
                              {item.label}
                            </span>
                            <span className="text-[11px] font-normal text-foreground/45 group-hover:text-[#1856FF]/60 dark:text-white/35 dark:group-hover:text-blue-300/60">
                              {item.description}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </NavDropdown>
              ))}

              {/* Primary CTA */}
              <Link
                href="/image/batch-compressor"
                className="inline-flex items-center justify-center rounded-full bg-[#1856FF] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_28px_-6px_rgba(24,86,255,0.55)] ring-1 ring-white/20 transition-all hover:-translate-y-0.5 hover:bg-[#0E4ADB] hover:shadow-[0_14px_36px_-6px_rgba(24,86,255,0.65)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] focus-visible:ring-offset-2 active:translate-y-0 active:bg-[#0A3DB0] dark:ring-white/10 dark:focus-visible:ring-offset-[#0c0b10]"
              >
                Batch Compressor
              </Link>
            </nav>

            {/* ── Mobile controls ── */}
            <div className="flex items-center gap-2 md:hidden">
              <Link
                href="/image/batch-compressor"
                className="inline-flex items-center justify-center rounded-full bg-[#1856FF] px-3 py-1.5 text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(24,86,255,0.45)] ring-1 ring-white/20 transition-all hover:bg-[#0E4ADB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50 active:bg-[#0A3DB0] dark:ring-white/10"
              >
                Batch
              </Link>
              <MobileNavTrigger />
            </div>
          </div>
        </div>
      </HeaderScrollShell>

      {/* ── Mobile drawer rendered outside <header> backdrop-filter containing block ── */}
      <MobileNavDrawer
        brandLockup={
          <Link
            href="/"
            className="flex items-center gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/45"
          >
            <QuantipixorIcon className="h-8 w-8" />
            <span className="bg-linear-to-r from-[#3A344E] via-[#1856FF] to-[#3A344E] bg-clip-text text-lg font-bold text-transparent dark:from-white dark:via-[#a5b4fc] dark:to-white">
              Quantipixor
            </span>
          </Link>
        }
        footer={
          <>
            <Link
              href="/image/batch-compressor"
              className="flex w-full items-center justify-center rounded-full bg-[#1856FF] px-4 py-3 text-sm font-semibold text-white shadow-[0_8px_28px_-6px_rgba(24,86,255,0.55)] transition-all hover:bg-[#0E4ADB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] focus-visible:ring-offset-2 active:bg-[#0A3DB0]"
            >
              Batch Compressor
            </Link>
            <p className="mt-3 text-center text-[10px] text-foreground/40 dark:text-white/30">
              Batch · Private · Fast
            </p>
          </>
        }
      >
        <nav
          className="flex-1 space-y-1 overflow-y-auto overscroll-contain p-4"
          aria-label="Mobile"
        >
          <ul className="space-y-1" aria-label="Information">
            {staticLinks.map((link) => (
              <li key={link.route}>
                <Link href={link.route} className={mobileNavItem}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>

          {navCategories.map((cat) => (
            <React.Fragment key={cat.id}>
              <div
                className="my-2 h-px bg-black/8 dark:bg-white/8"
                role="separator"
              />
              <ul className="space-y-1" aria-label={cat.label}>
                {cat.items.map((item) => (
                  <li key={item.route}>
                    <Link
                      href={item.route}
                      className={cn(mobileNavItem, "flex items-center gap-3")}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-black/8 bg-black/3 text-foreground/60 dark:border-white/8 dark:bg-white/4 dark:text-white/50"
                      >
                        {item.icon}
                      </span>
                      <span className="flex flex-col items-start">
                        <span className="text-sm font-semibold leading-tight">
                          {item.label}
                        </span>
                        <span className="text-[11px] text-foreground/45 dark:text-white/35">
                          {item.description}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </React.Fragment>
          ))}
        </nav>
      </MobileNavDrawer>
    </MobileNavProvider>
  );
}
