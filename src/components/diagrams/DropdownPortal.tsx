"use client";

import { createPortal } from "react-dom";
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from "react";

interface DropdownPortalProps {
    open: boolean;
    anchorRef: RefObject<HTMLElement | null>;
    children: ReactNode;
    /** Panel width in px */
    width?: number;
    align?: "start" | "end";
}

function computePosition(
    anchor: HTMLElement,
    panel: HTMLElement,
    width: number,
    align: "start" | "end"
): CSSProperties {
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const gap = 6;
    const panelWidth = Math.min(width, vw - margin * 2);
    const measuredH = panel.offsetHeight || 260;

    const spaceBelow = vh - rect.bottom - margin - gap;
    const spaceAbove = rect.top - margin - gap;
    const placeAbove = spaceBelow < measuredH && spaceAbove > spaceBelow;

    const availH = Math.max(140, placeAbove ? spaceAbove : spaceBelow);
    const clampedH = Math.min(measuredH, availH);
    const top = placeAbove
        ? Math.max(margin, rect.top - clampedH - gap)
        : Math.max(margin, Math.min(rect.bottom + gap, vh - clampedH - margin));

    const rawLeft = align === "end" ? rect.right - panelWidth : rect.left;
    const left = Math.max(margin, Math.min(rawLeft, vw - panelWidth - margin));

    return {
        position: "fixed",
        top,
        left,
        width: panelWidth,
        maxHeight: availH,
        zIndex: 9999,
    };
}

function applyStyle(el: HTMLElement, style: CSSProperties) {
    Object.assign(el.style, {
        position: "fixed",
        top: `${style.top}px`,
        left: `${style.left}px`,
        right: "",
        width: `${style.width}px`,
        maxHeight: `${style.maxHeight}px`,
        overflowY: "auto",
        zIndex: "9999",
        visibility: "visible",
    });
}

export function DropdownPortal({
    open,
    anchorRef,
    children,
    width = 224,
    align = "end",
}: DropdownPortalProps) {
    const panelRef = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        if (!open) return;
        let rafId: number | null = null;

        const update = () => {
            const anchor = anchorRef.current;
            const panel = panelRef.current;
            if (!anchor || !panel) return;
            applyStyle(panel, computePosition(anchor, panel, width, align));
        };

        const scheduleUpdate = () => {
            if (rafId !== null) return;
            rafId = window.requestAnimationFrame(() => {
                rafId = null;
                update();
            });
        };

        const panel = panelRef.current;
        if (panel) {
            panel.style.visibility = "hidden";
        }

        update();
        window.addEventListener("resize", scheduleUpdate);
        window.addEventListener("scroll", scheduleUpdate, true);
        return () => {
            if (rafId !== null) window.cancelAnimationFrame(rafId);
            window.removeEventListener("resize", scheduleUpdate);
            window.removeEventListener("scroll", scheduleUpdate, true);
        };
    }, [open, anchorRef, width, align]);

    if (!open || typeof document === "undefined") return null;

    return createPortal(
        <div
            ref={panelRef}
            data-diagram-dropdown-portal
            data-lenis-prevent
            style={{ position: "fixed", visibility: "hidden", zIndex: 9999 }}
        >
            {children}
        </div>,
        document.body
    );
}
