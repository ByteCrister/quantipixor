// components/layout/client/NavDropdown.tsx
// Client Component — manages open/close state, click-outside, Escape,
// focusout, and Framer Motion spring animations around server-rendered children.
// Dropdown links stay mounted in the SSR HTML (collapsed & inert when closed)
// so crawlers discover every route and description before JS executes.
"use client";

import React, {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { ChevronDown } from "lucide-react";
import { motion, type Variants } from "framer-motion";
import { cn } from "@/lib/utils";
import { useSafeReducedMotion } from "@/components/global/MotionUiWrappers";

export interface NavDropdownProps {
  /** Optional stable ID prefix for aria-controls and panel labeling. */
  id?: string;
  /** Server-rendered trigger content (category icon + label). */
  triggerLabel: ReactNode;
  /** Server-rendered dropdown navigation content (<ul><li><Link>...). */
  children: ReactNode;
  className?: string;
}

export default function NavDropdown({
  id,
  triggerLabel,
  children,
  className,
}: NavDropdownProps) {
  const generatedId = useId();
  const baseId = id ?? `nav-dropdown-${generatedId}`;
  const triggerId = `${baseId}-trigger`;
  const panelId = `${baseId}-panel`;

  const [open, setOpen] = useState(false);
  const [panelVisible, setPanelVisible] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const isOpenRef = useRef(false);

  const shouldReduceMotion = useSafeReducedMotion();

  useEffect(() => {
    isOpenRef.current = open;
  }, [open]);

  const closeDropdown = useCallback(
    (restoreFocus = false) => {
      setOpen(false);
      if (restoreFocus) {
        triggerRef.current?.focus({ preventScroll: true });
      }
    },
    []
  );

  const toggleDropdown = useCallback(() => {
    if (isOpenRef.current) {
      closeDropdown(false);
    } else {
      setPanelVisible(true);
      setOpen(true);
    }
  }, [closeDropdown]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        closeDropdown(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open, closeDropdown]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        const focusWasInside = Boolean(
          containerRef.current?.contains(document.activeElement)
        );
        closeDropdown(focusWasInside);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, closeDropdown]);

  const handleContainerBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (
      open &&
      e.relatedTarget instanceof Node &&
      !e.currentTarget.contains(e.relatedTarget)
    ) {
      closeDropdown(false);
    }
  };

  const handlePanelClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("a")) {
      closeDropdown(false);
    }
  };

  const panelVariants: Variants = shouldReduceMotion
    ? {
        closed: { opacity: 0, y: 0, scale: 1, transition: { duration: 0 } },
        open: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.16, ease: "easeOut" },
        },
        exit: {
          opacity: 0,
          y: 0,
          scale: 1,
          transition: { duration: 0.12, ease: "easeIn" },
        },
      }
    : {
        closed: { opacity: 0, y: 6, scale: 0.97, transition: { duration: 0 } },
        open: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { type: "spring", stiffness: 500, damping: 35 },
        },
        exit: {
          opacity: 0,
          y: 4,
          scale: 0.97,
          transition: { type: "spring", stiffness: 500, damping: 35 },
        },
      };

  const isCollapsed = !open && !panelVisible;

  return (
    <div
      ref={containerRef}
      onBlur={handleContainerBlur}
      className={cn("relative", className)}
    >
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        onClick={toggleDropdown}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-all",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/40 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0c0b10]",
          open
            ? "border-[#1856FF]/50 bg-[#1856FF]/8 text-[#1856FF] dark:border-[#1856FF]/40 dark:bg-[#1856FF]/10 dark:text-blue-300"
            : "border-black/20 bg-transparent text-foreground/80 hover:border-[#1856FF]/50 hover:bg-[#1856FF]/5 hover:text-[#1856FF] dark:border-white/20 dark:text-white/70 dark:hover:border-white/40 dark:hover:bg-white/5 dark:hover:text-white"
        )}
      >
        {triggerLabel}
        <motion.span
          aria-hidden="true"
          animate={{ rotate: open ? 180 : 0 }}
          transition={
            shouldReduceMotion
              ? { duration: 0.15, ease: "easeInOut" }
              : { duration: 0.2, ease: "easeInOut" }
          }
          className="flex items-center"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </motion.span>
      </button>

      {/* Dropdown panel — always present in SSR HTML for crawlability,
          visually hidden and inert when collapsed, spring-animated on open/close */}
      <motion.div
        id={panelId}
        aria-labelledby={triggerId}
        initial={false}
        animate={open ? "open" : panelVisible ? "exit" : "closed"}
        variants={panelVariants}
        inert={!open}
        aria-hidden={!open}
        onClick={handlePanelClick}
        onAnimationComplete={(definition) => {
          if (definition === "exit" && !isOpenRef.current) {
            setPanelVisible(false);
          }
        }}
        className={cn(
          "absolute right-0 top-full z-50 mt-2 w-64 origin-top-right overflow-hidden rounded-2xl border",
          "bg-white/90 border-black/8 shadow-[0_16px_48px_-12px_rgba(0,0,0,0.18),0_4px_16px_-4px_rgba(0,0,0,0.08)]",
          "dark:bg-[#0f1623]/95 dark:border-white/8 dark:shadow-[0_16px_48px_-12px_rgba(0,0,0,0.6)]",
          "backdrop-blur-2xl",
          !open && "pointer-events-none",
          isCollapsed && "hidden"
        )}
      >
        {/* top highlight line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px"
          style={{
            background:
              "linear-gradient(90deg, transparent, rgba(255,255,255,0.6) 40%, rgba(255,255,255,0.6) 60%, transparent)",
          }}
        />
        {children}
        {/* bottom highlight line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px"
          style={{
            background:
              "linear-gradient(90deg, transparent, rgba(0,0,0,0.06) 40%, rgba(0,0,0,0.06) 60%, transparent)",
          }}
        />
      </motion.div>
    </div>
  );
}
