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
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { cn } from "@/lib/utils";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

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

/**
 * Hydration-safe scroll reveal hook.
 *
 * - During SSR and the first hydration pass (`phase === "ssr"`), elements
 *   render at full visibility (`opacity: 1`, zero `opacity: 0` inline styles).
 * - Immediately after hydration, elements that are genuinely below the fold (or
 *   horizontally off-screen) snap to their hidden state off-screen (`"armed"`)
 *   and animate smoothly to `"visible"` when intersecting the viewport.
 * - Elements already in or above the viewport, or when reduced motion is
 *   preferred, remain `"visible"` with zero flicker.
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

  useIsomorphicLayoutEffect(() => {
    if (shouldReduceMotion) {
      setPhase("visible");
      return;
    }

    const el = ref.current;
    if (!el) {
      setPhase("visible");
      return;
    }

    const vh = window.innerHeight || document.documentElement.clientHeight;
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const rect = el.getBoundingClientRect();
    const isHorizontallyOutside = rect.left >= vw || rect.right <= 0;

    if (rect.top < vh && !isHorizontallyOutside) {
      setPhase("visible");
      return;
    }

    setPhase("armed");

    if (typeof IntersectionObserver === "undefined") {
      setPhase("visible");
      return;
    }

    const bottomInset = parseBottomMarginInset(margin);
    const threshold =
      amount === "all" ? 1 : typeof amount === "number" ? amount : 0;

    let revealed = false;

    const disconnectAll = () => {
      observer.disconnect();
      window.removeEventListener("scroll", onFallbackCheck);
      window.removeEventListener("resize", onFallbackCheck);
      window.removeEventListener("hashchange", onFallbackCheck);
      for (const ancestor of scrollAncestors) {
        ancestor.removeEventListener("scroll", onFallbackCheck);
      }
    };

    const reveal = () => {
      if (revealed) return;
      revealed = true;
      setPhase("visible");
      if (once) {
        disconnectAll();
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
      if (revealed) return;
      const r = el.getBoundingClientRect();
      const curVh = window.innerHeight || document.documentElement.clientHeight;
      const curVw = window.innerWidth || document.documentElement.clientWidth;
      const horizontalInView = r.left < curVw && r.right > 0;
      const passedHorizontally = r.right <= 0 && r.top < curVh;
      const atPageBottom =
        window.scrollY + curVh >= document.documentElement.scrollHeight - 8;

      if (
        r.bottom <= 0 ||
        passedHorizontally ||
        (horizontalInView && (r.top <= curVh - bottomInset || atPageBottom))
      ) {
        reveal();
      }
    };

    const scrollAncestors = getScrollableAncestors(el);
    observer.observe(el);
    window.addEventListener("scroll", onFallbackCheck, { passive: true });
    window.addEventListener("resize", onFallbackCheck, { passive: true });
    window.addEventListener("hashchange", onFallbackCheck, { passive: true });
    for (const ancestor of scrollAncestors) {
      ancestor.addEventListener("scroll", onFallbackCheck, { passive: true });
    }

    return disconnectAll;
  }, [shouldReduceMotion, once, margin, amount]);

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

  const variants: Variants = {
    hidden: {
      opacity: 0,
      ...hiddenTransform,
      transition: { duration: 0 },
    },
    visible: {
      opacity: 1,
      ...visibleTransform,
      transition: shouldReduceMotion
        ? { duration: 0 }
        : { duration, delay, ease },
    },
  };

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

  const containerVariants: Variants = {
    hidden: { opacity: 0, transition: { duration: 0 } },
    visible: {
      opacity: 1,
      transition: shouldReduceMotion
        ? { duration: 0 }
        : {
            staggerChildren: staggerDelay,
            delayChildren: delay,
          },
    },
  };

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

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: yOffset, transition: { duration: 0 } },
    visible: {
      opacity: 1,
      y: 0,
      transition: shouldReduceMotion ? { duration: 0 } : { duration, ease },
    },
  };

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

  if (shouldReduceMotion) {
    const StaticTag = as;
    return <StaticTag className={className}>{children}</StaticTag>;
  }

  const MotionTag = MOTION_COMPONENTS[as] as typeof motion.div;
  return (
    <MotionTag
      initial="rest"
      animate="rest"
      whileHover="hover"
      variants={cardHoverVariants}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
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

  if (shouldReduceMotion) {
    const StaticTag = as;
    return <StaticTag className={className}>{children}</StaticTag>;
  }

  const MotionTag = MOTION_COMPONENTS[as] as typeof motion.div;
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
