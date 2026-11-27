"use client";

import { useEffect } from "react";
import Lenis from "lenis";

export default function SmoothScroll({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let lenis: Lenis | null = null;
    let rafId: number | null = null;

    const start = () => {
      if (mq.matches || lenis) return;

      lenis = new Lenis({
        duration: 1.2,
        easing: (t) => 1 - Math.pow(1 - t, 3),
        smoothWheel: true,
        touchMultiplier: 2,
      });

      if (document.documentElement.dataset.scrollLocked === "true") {
        lenis.stop();
      }

      const raf = (time: number) => {
        lenis?.raf(time);
        rafId = requestAnimationFrame(raf);
      };
      rafId = requestAnimationFrame(raf);
    };

    const stop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (lenis) {
        lenis.destroy();
        lenis = null;
      }
    };

    const onPreferenceChange = () => {
      if (mq.matches) stop();
      else start();
    };

    const onScrollLock = (event: Event) => {
      const locked = (event as CustomEvent<{ locked?: boolean }>).detail?.locked;
      if (!lenis) return;
      if (locked) lenis.stop();
      else lenis.start();
    };

    start();
    mq.addEventListener("change", onPreferenceChange);
    window.addEventListener("qx:scroll-lock", onScrollLock);

    return () => {
      mq.removeEventListener("change", onPreferenceChange);
      window.removeEventListener("qx:scroll-lock", onScrollLock);
      stop();
    };
  }, []);

  return <>{children}</>;
}
