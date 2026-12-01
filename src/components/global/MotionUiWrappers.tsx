"use client";

import {
  motion,
  type Transition,
  type Variants,
} from "framer-motion";
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Hydration-safe reduced-motion subscription
// Framer Motion's `useReducedMotion()` reads `matchMedia` synchronously on
// initial client render, which can mismatch SSR when reduced motion is active.
// `useSyncExternalStore` guarantees `false` during SSR + hydration, then
// reflects the live media query right after hydration commits.
// ---------------------------------------------------------------------------
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export function useSafeReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false
  );
}

// ---------------------------------------------------------------------------
// Shared semantic tag map & viewport types
// ---------------------------------------------------------------------------
export type MotionTag =
  | "div"
  | "main"
  | "li"
  | "ul"
  | "ol"
  | "section"
  | "article"
  | "header"
  | "footer"
  | "nav"
  | "aside"
  | "span"
  | "p"
  | "h1"
  | "h2"
  | "h3"
  | "h4";

const MOTION_COMPONENTS = {
  div: motion.div,
  main: motion.main,
  li: motion.li,
  ul: motion.ul,
  ol: motion.ol,
  section: motion.section,
  article: motion.article,
  header: motion.header,
  footer: motion.footer,
  nav: motion.nav,
  aside: motion.aside,
  span: motion.span,
  p: motion.p,
  h1: motion.h1,
  h2: motion.h2,
  h3: motion.h3,
  h4: motion.h4,
} as const;

export interface ViewportOptions {
  once?: boolean;
  margin?: string;
  amount?: number | "some" | "all";
}

export interface MotionWrapperProps {
  children?: ReactNode;
  className?: string;
  as?: MotionTag;
  delay?: number;
  duration?: number;
  viewport?: ViewportOptions;
  yOffset?: number;
  role?: string;
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}

type RevealPhase = "ssr" | "armed" | "visible";

function parseBottomMarginInset(margin?: string): number {
  if (!margin) return 0;
  const parts = margin.trim().split(/\s+/);
  // CSS margin shorthand order: 1 -> all, 2 -> vertical, 3/4 -> bottom is index 2
  const bottomToken =
    parts.length === 1
      ? parts[0]
      : parts.length === 2
        ? parts[0]
        : parts[2];
  const parsed = Number.parseFloat(bottomToken ?? "0");
  if (Number.isNaN(parsed) || parsed >= 0) return 0;
  return Math.abs(parsed);
}

function getScrollableAncestors(el: HTMLElement): HTMLElement[] {
  const ancestors: HTMLElement[] = [];
  let current = el.parentElement;
  while (current && current !== document.body && current !== document.documentElement) {
    const style = window.getComputedStyle(current);
    const overflow = `${style.overflow} ${style.overflowX} ${style.overflowY}`;
    if (/(auto|scroll|overlay)/.test(overflow)) {
      ancestors.push(current);
    }
    current = current.parentElement;
  }
  return ancestors;
}

function isVerticallyInTriggerZone(
  rect: DOMRect,
  vh: number,
  bottomInset: number,
  amount?: number | "some" | "all"
): boolean {
  const triggerY = Math.max(0, vh - bottomInset);
  if (rect.top >= triggerY) return false;
  if (amount === "all") {
    return rect.bottom <= vh;
  }
  if (typeof amount === "number") {
    const visibleHeight = Math.min(rect.bottom, triggerY) - Math.max(rect.top, 0);
    return rect.height > 0
      ? visibleHeight / rect.height >= amount
      : rect.top < triggerY;
  }
  return true;
}

/**
 * Hydration-safe scroll reveal hook.
 *
 * - During SSR and the initial hydration commit (`phase === "ssr"`), elements
 *   render at full visibility (`opacity: 1`, zero `opacity: 0` inline styles).
 * - After mount & Next.js client-navigation scroll reset settle (via
 *   `useEffect` + `requestAnimationFrame`), elements that are genuinely below
 *   the fold (or horizontally off-screen) snap to their hidden state
 *   off-screen (`"armed"`) and animate smoothly to `"visible"` when
 *   intersecting the viewport.
 * - Elements already in or above the viewport remain `"visible"` with zero
 *   flicker. Under `prefers-reduced-motion: reduce`, wrappers still transition
 *   gently using opacity-only fades without spatial transforms or infinite loops.
 * - Includes scroll, bottom-of-page, resize, hashchange, and focus fallbacks so
 *   content can never get stuck invisible if IntersectionObserver misses it.
 */
function useSafeInViewReveal(
  ref: React.RefObject<HTMLElement | null>,
  viewport: ViewportOptions = { once: true, margin: "0px" }
) {
  const [phase, setPhase] = useState<RevealPhase>("ssr");
  const shouldReduceMotion = useSafeReducedMotion();

  const once = viewport.once ?? true;
  const margin = viewport.margin ?? "0px";
  const amount = viewport.amount;

  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }

    let cancelled = false;
    let disconnectAll: (() => void) | null = null;

    // Defer viewport measurement by one animation frame so:
    // 1) Next.js App Router finishes resetting window.scrollY on client-side
    //    <Link> navigations before we evaluate rect.top.
    // 2) Framer Motion's mount useEffect has cleared `isInitialRender`, so
    //    transitioning `animate` from "visible" -> "hidden" when `initial={false}`
    //    is never suppressed.
    const rafId = window.requestAnimationFrame(() => {
      if (cancelled) return;

      const vh = window.innerHeight || document.documentElement.clientHeight;
      const vw = window.innerWidth || document.documentElement.clientWidth;
      const rect = el.getBoundingClientRect();
      const isHorizontallyOutside = rect.left >= vw || rect.right <= 0;
      const bottomInset = parseBottomMarginInset(margin);
      const atPageBottom =
        window.scrollY + vh >= document.documentElement.scrollHeight - 8;

      if (
        rect.bottom <= 0 ||
        (!isHorizontallyOutside &&
          (isVerticallyInTriggerZone(rect, vh, bottomInset, amount) ||
            (atPageBottom && rect.top < vh)))
      ) {
        setPhase("visible");
        return;
      }

      setPhase("armed");

      if (typeof IntersectionObserver === "undefined") {
        setPhase("visible");
        return;
      }

      const threshold =
        amount === "all" ? 1 : typeof amount === "number" ? amount : 0;

      let revealed = false;
      const scrollAncestors = getScrollableAncestors(el);

      const cleanupListeners = () => {
        observer.disconnect();
        window.removeEventListener("scroll", onFallbackCheck);
        window.removeEventListener("resize", onFallbackCheck);
        window.removeEventListener("hashchange", onFallbackCheck);
        for (const ancestor of scrollAncestors) {
          ancestor.removeEventListener("scroll", onFallbackCheck);
        }
      };
      disconnectAll = cleanupListeners;

      const reveal = () => {
        if (cancelled || revealed) return;
        revealed = true;
        setPhase("visible");
        if (once) {
          cleanupListeners();
        }
      };

      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              reveal();
              break;
            } else if (!once && revealed) {
              revealed = false;
              setPhase("armed");
            }
          }
        },
        { rootMargin: margin, threshold }
      );

      const onFallbackCheck = () => {
        if (cancelled || revealed) return;
        const r = el.getBoundingClientRect();
        const curVh = window.innerHeight || document.documentElement.clientHeight;
        const curVw = window.innerWidth || document.documentElement.clientWidth;
        const horizontalInView = r.left < curVw && r.right > 0;
        const passedHorizontally = r.right <= 0 && r.top < curVh;
        const curAtBottom =
          window.scrollY + curVh >= document.documentElement.scrollHeight - 8;

        if (
          r.bottom <= 0 ||
          passedHorizontally ||
          (horizontalInView &&
            (isVerticallyInTriggerZone(r, curVh, bottomInset, amount) ||
              curAtBottom))
        ) {
          reveal();
        }
      };

      observer.observe(el);
      window.addEventListener("scroll", onFallbackCheck, { passive: true });
      window.addEventListener("resize", onFallbackCheck, { passive: true });
      window.addEventListener("hashchange", onFallbackCheck, { passive: true });
      for (const ancestor of scrollAncestors) {
        ancestor.addEventListener("scroll", onFallbackCheck, { passive: true });
      }
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      disconnectAll?.();
    };
  }, [ref, once, margin, amount]);

  const revealOnFocus = () => {
    if (phase === "armed") {
      setPhase("visible");
    }
  };

  return { phase, shouldReduceMotion, revealOnFocus };
}

// ---------------------------------------------------------------------------
// PulseGlow
// Reusable infinite opacity+scale pulse for decorative ambient glow orbs.
// Respects prefers-reduced-motion without SSR hydration mismatches.
// ---------------------------------------------------------------------------
export interface PulseGlowProps {
  className?: string;
  /** Opacity keyframes [min, max, min]. Defaults to [0.5, 0.9, 0.5]. */
  opacityRange?: [number, number, number];
  /** Scale keyframes [base, peak, base]. Defaults to [1, 1.06, 1]. */
  scaleRange?: [number, number, number];
  /** Cycle duration in seconds. Defaults to 6. */
  duration?: number;
  /** Animation start delay in seconds. Defaults to 0. */
  delay?: number;
}

export function PulseGlow({
  className,
  opacityRange = [0.5, 0.9, 0.5],
  scaleRange = [1, 1.06, 1],
  duration = 6,
  delay = 0,
}: PulseGlowProps) {
  const shouldReduceMotion = useSafeReducedMotion();

  if (shouldReduceMotion) {
    return (
      <div
        className={className}
        style={{ opacity: opacityRange[0] }}
        aria-hidden
      />
    );
  }

  return (
    <motion.div
      className={className}
      animate={{ opacity: opacityRange, scale: scaleRange }}
      transition={{ duration, delay, repeat: Infinity, ease: "easeInOut" }}
      aria-hidden
    />
  );
}

// ---------------------------------------------------------------------------
// AnimateOnMount
// Progressive-enhancement fade-up entrance for above-the-fold hero content.
// Driven by CSS keyframes (`.qx-mount-fade-up` in globals.css) gated inside
// `@media (prefers-reduced-motion: no-preference)`, so:
//   - Raw SSR HTML contains zero `opacity: 0` inline styles.
//   - Content animates seamlessly from frame 1 with no hydration flash.
//   - Content stays readable even if JavaScript fails or is disabled.
// ---------------------------------------------------------------------------
export interface AnimateOnMountProps {
  children?: ReactNode;
  className?: string;
  as?: MotionTag;
  /** Stagger index — multiplied by `staggerStep` to produce the delay. */
  index?: number;
  /** Delay per stagger step in seconds. Defaults to 0.08. */
  staggerStep?: number;
  /** Total animation duration in seconds. Defaults to 0.55. */
  duration?: number;
  /** Vertical offset to animate from. Defaults to 24 (px). */
  yOffset?: number;
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}

export function AnimateOnMount({
  children,
  className,
  as = "div",
  index = 0,
  staggerStep = 0.08,
  duration = 0.55,
  yOffset = 24,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: AnimateOnMountProps) {
  const Component = as;
  const delay = Number((staggerStep * index).toFixed(4));

  return (
    <Component
      id={id}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={cn("qx-mount-fade-up", className)}
      style={
        {
          "--qx-delay": `${delay}s`,
          "--qx-duration": `${duration}s`,
          "--qx-y": `${yOffset}px`,
        } as CSSProperties
      }
    >
      {children}
    </Component>
  );
}

// ---------------------------------------------------------------------------
// Shared ScrollReveal primitive (SSR-visible, hydration-safe)
// ---------------------------------------------------------------------------
interface ScrollRevealInternalProps extends MotionWrapperProps {
  hiddenTransform?: { x?: number; y?: number; scale?: number };
  visibleTransform?: { x?: number; y?: number; scale?: number };
  ease?: Transition["ease"];
}

function ScrollReveal({
  children,
  className,
  as = "div",
  delay = 0,
  duration = 0.45,
  viewport = { once: true, margin: "0px" },
  hiddenTransform,
  visibleTransform,
  ease = "easeOut",
  role,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: ScrollRevealInternalProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { phase, shouldReduceMotion, revealOnFocus } = useSafeInViewReveal(
    ref,
    viewport
  );
  const MotionTag = MOTION_COMPONENTS[as] as typeof motion.div;

  const hiddenX = hiddenTransform?.x;
  const hiddenY = hiddenTransform?.y;
  const hiddenScale = hiddenTransform?.scale;
  const visibleX = visibleTransform?.x;
  const visibleY = visibleTransform?.y;
  const visibleScale = visibleTransform?.scale;
  const easeKey = Array.isArray(ease) ? ease.join(",") : String(ease);

  const variants: Variants = useMemo(
    () =>
      shouldReduceMotion
        ? {
            hidden: {
              opacity: 0,
              transition: { duration: 0 },
            },
            visible: {
              opacity: 1,
              transition: {
                duration: Math.min(duration, 0.35),
                delay: Math.min(delay, 0.1),
                ease: "easeOut",
              },
            },
          }
        : {
            hidden: {
              opacity: 0,
              ...(hiddenX !== undefined ? { x: hiddenX } : {}),
              ...(hiddenY !== undefined ? { y: hiddenY } : {}),
              ...(hiddenScale !== undefined ? { scale: hiddenScale } : {}),
              transition: { duration: 0 },
            },
            visible: {
              opacity: 1,
              ...(visibleX !== undefined ? { x: visibleX } : {}),
              ...(visibleY !== undefined ? { y: visibleY } : {}),
              ...(visibleScale !== undefined ? { scale: visibleScale } : {}),
              transition: { duration, delay, ease },
            },
          },
    // easeKey captures tuple stability even when callers pass inline arrays
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      hiddenX,
      hiddenY,
      hiddenScale,
      visibleX,
      visibleY,
      visibleScale,
      shouldReduceMotion,
      duration,
      delay,
      easeKey,
    ]
  );

  return (
    <MotionTag
      ref={ref}
      id={id}
      role={role}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      initial={false}
      animate={phase === "armed" ? "hidden" : "visible"}
      variants={variants}
      onFocusCapture={revealOnFocus}
      className={className}
    >
      {children}
    </MotionTag>
  );
}

// ---------------------------------------------------------------------------
// Scroll-Triggered Reveal Wrappers (SSR-visible, hydration-safe)
// ---------------------------------------------------------------------------
export function FadeIn({
  duration = 0.45,
  viewport = { once: true, margin: "0px" },
  ...props
}: MotionWrapperProps) {
  return (
    <ScrollReveal
      {...props}
      duration={duration}
      viewport={viewport}
      ease="easeOut"
    />
  );
}

export function FadeInUp({
  duration = 0.45,
  viewport = { once: true, margin: "0px" },
  yOffset = 18,
  ease = [0.21, 0.47, 0.32, 0.98],
  ...props
}: MotionWrapperProps & {
  ease?: Transition["ease"];
}) {
  return (
    <ScrollReveal
      {...props}
      duration={duration}
      viewport={viewport}
      ease={ease}
      hiddenTransform={{ y: yOffset }}
      visibleTransform={{ y: 0 }}
    />
  );
}

export function FadeInRight({
  duration = 0.5,
  viewport = { once: true, margin: "-50px" },
  ...props
}: MotionWrapperProps) {
  return (
    <ScrollReveal
      {...props}
      duration={duration}
      viewport={viewport}
      ease="easeOut"
      hiddenTransform={{ x: -30 }}
      visibleTransform={{ x: 0 }}
    />
  );
}

export function FadeInLeft({
  duration = 0.5,
  viewport = { once: true, margin: "-50px" },
  ...props
}: MotionWrapperProps) {
  return (
    <ScrollReveal
      {...props}
      duration={duration}
      viewport={viewport}
      ease="easeOut"
      hiddenTransform={{ x: 30 }}
      visibleTransform={{ x: 0 }}
    />
  );
}

export function ScaleIn({
  duration = 0.5,
  viewport = { once: true, margin: "-50px" },
  ...props
}: MotionWrapperProps) {
  return (
    <ScrollReveal
      {...props}
      duration={duration}
      viewport={viewport}
      ease="easeOut"
      hiddenTransform={{ scale: 0.9 }}
      visibleTransform={{ scale: 1 }}
    />
  );
}

// ---------------------------------------------------------------------------
// StaggerContainer & StaggerItem
// Composes Server Component lists (`as="ul"` + `as="li"`) with hydration-safe
// staggered entrance orchestration.
// ---------------------------------------------------------------------------
export function StaggerContainer({
  children,
  className,
  as = "div",
  delay = 0,
  staggerDelay = 0.08,
  viewport = { once: true, margin: "0px" },
  role,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: MotionWrapperProps & { staggerDelay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const { phase, shouldReduceMotion, revealOnFocus } = useSafeInViewReveal(
    ref,
    viewport
  );
  const MotionTag = MOTION_COMPONENTS[as] as typeof motion.div;

  const containerVariants: Variants = useMemo(
    () => ({
      hidden: { opacity: 0, transition: { duration: 0 } },
      visible: {
        opacity: 1,
        transition: shouldReduceMotion
          ? {
              staggerChildren: Math.min(staggerDelay, 0.04),
              delayChildren: Math.min(delay, 0.05),
            }
          : {
              staggerChildren: staggerDelay,
              delayChildren: delay,
            },
      },
    }),
    [shouldReduceMotion, staggerDelay, delay]
  );

  return (
    <MotionTag
      ref={ref}
      id={id}
      role={role}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      initial={false}
      animate={phase === "armed" ? "hidden" : "visible"}
      variants={containerVariants}
      onFocusCapture={revealOnFocus}
      className={className}
    >
      {children}
    </MotionTag>
  );
}

export function StaggerItem({
  children,
  className,
  as = "div",
  yOffset = 12,
  duration = 0.35,
  ease = [0.21, 0.47, 0.32, 0.98],
  role,
}: {
  children?: ReactNode;
  className?: string;
  as?: MotionTag;
  yOffset?: number;
  duration?: number;
  ease?: Transition["ease"];
  role?: string;
}) {
  const shouldReduceMotion = useSafeReducedMotion();
  const MotionTag = MOTION_COMPONENTS[as] as typeof motion.div;

  const easeKey = Array.isArray(ease) ? ease.join(",") : String(ease);

  const itemVariants: Variants = useMemo(
    () =>
      shouldReduceMotion
        ? {
            hidden: { opacity: 0, transition: { duration: 0 } },
            visible: {
              opacity: 1,
              transition: { duration: Math.min(duration, 0.28), ease: "easeOut" },
            },
          }
        : {
            hidden: { opacity: 0, y: yOffset, transition: { duration: 0 } },
            visible: {
              opacity: 1,
              y: 0,
              transition: { duration, ease },
            },
          },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [yOffset, shouldReduceMotion, duration, easeKey]
  );

  return (
    <MotionTag role={role} variants={itemVariants} className={className}>
      {children}
    </MotionTag>
  );
}

// ---------------------------------------------------------------------------
// HoverCard & HoverLift
// Preserves Framer Motion spring hover physics around server-rendered children
// while respecting prefers-reduced-motion without hydration mismatches.
// ---------------------------------------------------------------------------
const cardHoverVariants: Variants = {
  rest: { scale: 1, y: 0, boxShadow: "0 1px 3px 0 rgb(0 0 0 / 0.05)" },
  hover: {
    scale: 1.02,
    y: -6,
    boxShadow: "0 24px 60px -20px rgba(24, 86, 255, 0.4)",
    transition: {
      type: "spring",
      stiffness: 300,
      damping: 20,
      mass: 0.5,
    },
  },
};

const reducedCardHoverVariants: Variants = {
  rest: { boxShadow: "0 1px 3px 0 rgb(0 0 0 / 0.05)" },
  hover: {
    boxShadow: "0 20px 48px -18px rgba(24, 86, 255, 0.35)",
    transition: { duration: 0.2, ease: "easeOut" },
  },
};

export function HoverCard({
  children,
  className,
  as = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: MotionTag;
}) {
  const shouldReduceMotion = useSafeReducedMotion();
  const MotionTag = MOTION_COMPONENTS[as] as typeof motion.div;

  return (
    <MotionTag
      initial="rest"
      animate="rest"
      whileHover="hover"
      variants={shouldReduceMotion ? reducedCardHoverVariants : cardHoverVariants}
      transition={
        shouldReduceMotion
          ? { duration: 0.2, ease: "easeOut" }
          : { type: "spring", stiffness: 300, damping: 20 }
      }
      className={className}
    >
      {children}
    </MotionTag>
  );
}

export interface HoverLiftProps {
  children: ReactNode;
  className?: string;
  as?: MotionTag;
  y?: number;
  scale?: number;
  stiffness?: number;
  damping?: number;
}

export function HoverLift({
  children,
  className,
  as = "div",
  y = 0,
  scale = 1,
  stiffness = 400,
  damping = 20,
}: HoverLiftProps) {
  const shouldReduceMotion = useSafeReducedMotion();
  const MotionTag = MOTION_COMPONENTS[as] as typeof motion.div;

  if (shouldReduceMotion) {
    const StaticTag = as;
    return <StaticTag className={className}>{children}</StaticTag>;
  }

  return (
    <MotionTag
      initial={false}
      whileHover={{
        y,
        scale,
        transition: { type: "spring", stiffness, damping },
      }}
      className={className}
    >
      {children}
    </MotionTag>
  );
}
