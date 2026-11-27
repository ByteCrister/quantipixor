// components/layout/client/MobileNavDrawer.tsx
// Client Component — manages ONLY mobile drawer open/close state, Escape key,
// focus containment/restoration, and body scroll locking without layout shift.
// All navigation links, descriptions, and branding live in Server Component children.
"use client";

import React, {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface MobileNavContextValue {
  open: boolean;
  drawerId: string;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  toggleDrawer: () => void;
  closeDrawer: (restoreFocus?: boolean) => void;
}

const MobileNavContext = createContext<MobileNavContextValue | null>(null);

function useMobileNav() {
  const ctx = useContext(MobileNavContext);
  if (!ctx) {
    throw new Error("MobileNav components must be rendered inside MobileNavProvider");
  }
  return ctx;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function MobileNavProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const drawerId = `mobile-nav-drawer-${useId()}`;
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const closeDrawer = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus({ preventScroll: true });
      });
    }
  }, []);

  const toggleDrawer = useCallback(() => {
    setOpen((prev) => !prev);
  }, []);

  // Lock background scroll with scrollbar-width compensation and Lenis coordination
  useEffect(() => {
    if (!open) return;

    const html = document.documentElement;
    const body = document.body;
    const prevOverflow = body.style.overflow;
    const prevPaddingRight = body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - html.clientWidth;

    html.dataset.scrollLocked = "true";
    window.dispatchEvent(
      new CustomEvent("qx:scroll-lock", { detail: { locked: true } })
    );

    if (scrollbarWidth > 0) {
      body.style.paddingRight = `${scrollbarWidth}px`;
    }
    body.style.overflow = "hidden";

    return () => {
      delete html.dataset.scrollLocked;
      window.dispatchEvent(
        new CustomEvent("qx:scroll-lock", { detail: { locked: false } })
      );
      body.style.overflow = prevOverflow;
      body.style.paddingRight = prevPaddingRight;
    };
  }, [open]);

  // Auto-close when viewport widens to desktop breakpoint (md: 768px)
  useEffect(() => {
    if (!open || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(min-width: 768px)");
    const handleChange = (e: MediaQueryListEvent) => {
      if (e.matches) closeDrawer(false);
    };
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, [open, closeDrawer]);

  return (
    <MobileNavContext.Provider
      value={{ open, drawerId, triggerRef, toggleDrawer, closeDrawer }}
    >
      {children}
    </MobileNavContext.Provider>
  );
}

export function MobileNavTrigger() {
  const { open, drawerId, triggerRef, toggleDrawer } = useMobileNav();

  return (
    <button
      ref={triggerRef}
      type="button"
      onClick={toggleDrawer}
      className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1856FF]/10 text-[#1856FF] transition-colors hover:bg-[#1856FF]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/40 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
      aria-label={open ? "Close menu" : "Open menu"}
      aria-expanded={open}
      aria-controls={drawerId}
    >
      {open ? (
        <X className="h-5 w-5" aria-hidden="true" />
      ) : (
        <Menu className="h-5 w-5" aria-hidden="true" />
      )}
    </button>
  );
}

export interface MobileNavDrawerProps {
  brandLockup: ReactNode;
  children: ReactNode;
  footer: ReactNode;
}

export default function MobileNavDrawer({
  brandLockup,
  children,
  footer,
}: MobileNavDrawerProps) {
  const { open, drawerId, closeDrawer } = useMobileNav();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // Move focus into the drawer when opened
  useEffect(() => {
    if (!open) return;
    const rafId = requestAnimationFrame(() => {
      closeButtonRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(rafId);
  }, [open]);

  // Escape dismissal + focus trap inside open drawer
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeDrawer(true);
        return;
      }

      if (e.key !== "Tab" || !panelRef.current) return;

      const focusables = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter(
        (el) =>
          !el.hasAttribute("disabled") &&
          el.getClientRects().length > 0 &&
          window.getComputedStyle(el).visibility !== "hidden"
      );

      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (e.shiftKey) {
        if (active === first || !panelRef.current.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !panelRef.current.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, closeDrawer]);

  const handlePanelClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("a")) {
      closeDrawer(false);
    }
  };

  return (
    <div
      id={drawerId}
      role="dialog"
      aria-modal="true"
      aria-label="Mobile navigation"
      inert={!open}
      aria-hidden={!open}
      className={cn(
        "fixed inset-0 z-50 transition-all duration-300 motion-reduce:transition-none md:hidden",
        open ? "pointer-events-auto" : "pointer-events-none"
      )}
    >
      {/* Backdrop */}
      <div
        className={cn(
          "absolute inset-0 overscroll-contain bg-black/30 backdrop-blur-sm transition-opacity duration-300 motion-reduce:transition-none dark:bg-black/50",
          open ? "opacity-100" : "opacity-0"
        )}
        onClick={() => closeDrawer(true)}
        aria-hidden="true"
      />

      {/* Drawer panel */}
      <div
        ref={panelRef}
        onClick={handlePanelClick}
        className={cn(
          "absolute right-0 top-0 flex h-full w-80 flex-col backdrop-blur-2xl transition-transform duration-300 ease-out motion-reduce:transition-none",
          "bg-[color-mix(in_srgb,var(--surface)_98%,transparent)] border-l border-black/10 shadow-2xl",
          "dark:bg-[color-mix(in_srgb,var(--surface)_95%,transparent)] dark:border-white/10",
          open ? "translate-x-0" : "translate-x-full"
        )}
      >
        {/* Drawer header */}
        <div className="flex items-center justify-between border-b border-black/10 p-4 dark:border-white/10">
          {brandLockup}
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => closeDrawer(true)}
            className="rounded-full p-1 text-foreground/60 transition-colors hover:bg-black/5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/40 dark:text-white/60 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Server-rendered navigation links */}
        {children}

        {/* Server-rendered drawer footer CTA */}
        <div className="border-t border-black/10 p-4 dark:border-white/10">
          {footer}
        </div>
      </div>
    </div>
  );
}
