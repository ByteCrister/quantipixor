"use client";

// Client boundary: progressive enhancement for react-type-animation.
// Server-rendered initial text is passed via `children` so it appears in the
// initial HTML response before hydration, remains readable if JS fails, and
// stays static when prefers-reduced-motion is enabled.

import { type ReactNode, useSyncExternalStore } from "react";
import { TypeAnimation } from "react-type-animation";
import { useSafeReducedMotion } from "@/components/global/MotionUiWrappers";

type TypeSequence = Array<
  string | number | ((element: HTMLElement | null) => void | Promise<void>)
>;

export interface HeroTypewriterProps {
  /** Server-rendered initial phrase (rendered before hydration & under reduced motion). */
  children: ReactNode;
  /** Animation sequence passed to react-type-animation. */
  sequence: TypeSequence;
  speed?: number;
  repeat?: number;
  className?: string;
}

const emptySubscribe = () => () => {};

function useHasHydrated() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export function HeroTypewriter({
  children,
  sequence,
  speed = 40,
  repeat = Infinity,
  className,
}: HeroTypewriterProps) {
  const hydrated = useHasHydrated();
  const shouldReduceMotion = useSafeReducedMotion();

  if (!hydrated || shouldReduceMotion) {
    return <span className={className}>{children}</span>;
  }

  return (
    <span className={className}>
      <span className="sr-only">{children}</span>
      <span aria-hidden="true">
        <TypeAnimation
          sequence={sequence}
          preRenderFirstString
          wrapper="span"
          speed={speed as 40}
          repeat={repeat}
        />
      </span>
    </span>
  );
}
