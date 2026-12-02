"use client";

import { useEffect, useRef, useState, useCallback, useSyncExternalStore, useMemo } from "react";
import { deflateRaw } from "pako";
import {
    DIAGRAM_TYPE_META,
    ENGINE_META,
    type DiagramType,
    type DiagramEngine,
} from "@/types/diagram.types";
import { sanitizeSvgMarkup } from "@/lib/diagrams/svgSanitize";
import { cn } from "@/lib/utils";
import {
    ZoomIn,
    ZoomOut,
    Maximize2,
    RefreshCw,
    AlertTriangle,
    Map as MapIcon,
    MousePointer2,
    Loader2,
    CheckCircle2,
} from "lucide-react";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";

const MERMAID_LIGHT = {
    primaryColor: "#EEF2F6",
    primaryTextColor: "#141414",
    primaryBorderColor: "#CBD5E1",
    lineColor: "#475569",
    secondaryColor: "#F8F9FC",
    tertiaryColor: "#FFFFFF",
    background: "#FFFFFF",
    mainBkg: "#F8F9FC",
    nodeBorder: "#CBD5E1",
    clusterBkg: "#F1F5F9",
    titleColor: "#141414",
    edgeLabelBackground: "#FFFFFF",
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif",
    fontSize: "14px",
};

const MERMAID_DARK = {
    primaryColor: "#1e293b",
    primaryTextColor: "#f1f5f9",
    primaryBorderColor: "#475569",
    lineColor: "#94a3b8",
    secondaryColor: "#0f172a",
    tertiaryColor: "#1e293b",
    background: "#0f172a",
    mainBkg: "#1e293b",
    nodeBorder: "#475569",
    clusterBkg: "#334155",
    titleColor: "#f1f5f9",
    edgeLabelBackground: "#1e293b",
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif",
    fontSize: "14px",
};

function getMermaidConfig(dark: boolean) {
    return {
        startOnLoad: false,
        theme: "base" as const,
        themeVariables: dark ? MERMAID_DARK : MERMAID_LIGHT,
        flowchart: { curve: "basis" as const, padding: 20, htmlLabels: false },
        sequence: { showSequenceNumbers: false, mirrorActors: true },
        er: { layoutDirection: "TB" as const, diagramPadding: 20, entityPadding: 15 },
    };
}

const PLANTUML_SERVER = "https://www.plantuml.com/plantuml/svg";

function encodePlantUML(code: string): string {
    const deflated = deflateRaw(code, { level: 9 });
    let binaryStr = "";
    for (let i = 0; i < deflated.length; i++) {
        binaryStr += String.fromCharCode(deflated[i]);
    }
    return encode64(binaryStr);
}

function encode64(data: string): string {
    const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
    let result = "";
    let i = 0;
    while (i < data.length) {
        const b1 = data.charCodeAt(i++) & 0xff;
        if (i === data.length) {
            result += alphabet[b1 >> 2];
            result += alphabet[(b1 & 0x03) << 4];
            result += "==";
            break;
        }
        const b2 = data.charCodeAt(i++) & 0xff;
        if (i === data.length) {
            const n = ((b1 & 0x03) << 4) | (b2 >> 4);
            result += alphabet[b1 >> 2];
            result += alphabet[n];
            result += alphabet[(b2 & 0x0f) << 2];
            result += "=";
            break;
        }
        const b3 = data.charCodeAt(i++) & 0xff;
        result +=
            alphabet[b1 >> 2] +
            alphabet[((b1 & 0x03) << 4) | (b2 >> 4)] +
            alphabet[((b2 & 0x0f) << 2) | (b3 >> 6)] +
            alphabet[b3 & 0x3f];
    }
    return result;
}

function subscribeDarkMode(cb: () => void): () => void {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", cb);
    return () => mq.removeEventListener("change", cb);
}

function getDarkModeSnapshot(): boolean {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

const ZOOM_MIN = 0.1;
const ZOOM_MAX = 4;
const ZOOM_STEP = 0.1;
const ZOOM_LEVELS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

export type RenderStatus = "idle" | "rendering" | "success" | "error";

interface DiagramRendererProps {
    code: string;
    type: DiagramType;
    engine: DiagramEngine;
    className?: string;
    onSvgReady?: (svg: string) => void;
    onRenderStatusChange?: (status: RenderStatus, error: string | null) => void;
}

export function DiagramRenderer({
    code,
    type,
    engine,
    className,
    onSvgReady,
    onRenderStatusChange,
}: DiagramRendererProps) {
    const canvasRef = useRef<HTMLDivElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const isDark = useSyncExternalStore(subscribeDarkMode, getDarkModeSnapshot, () => false);

    const [error, setError] = useState<string | null>(null);
    const [status, setStatus] = useState<RenderStatus>("idle");
    const [viewport, setViewport] = useState({ zoom: 1, x: 0, y: 0 });
    const [svgContent, setSvgContent] = useState("");
    const [contentSize, setContentSize] = useState({ width: 0, height: 0 });
    const [isPanning, setIsPanning] = useState(false);
    const [showMinimap, setShowMinimap] = useState(true);
    const [showShortcuts, setShowShortcuts] = useState(false);

    const viewportRef = useRef(viewport);
    useEffect(() => {
        viewportRef.current = viewport;
    }, [viewport]);

    const panStart = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
    const mermaidIdRef = useRef(0);
    const lastMermaidThemeRef = useRef<boolean | null>(null);
    const renderTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
    const renderGeneration = useRef(0);
    const activeAbortRef = useRef<AbortController | null>(null);
    const lastRenderedKey = useRef("");
    const lastCenteredSvg = useRef("");
    const userPanned = useRef(false);
    const onSvgReadyRef = useRef(onSvgReady);
    const onRenderStatusChangeRef = useRef(onRenderStatusChange);
    const isDarkRef = useRef(isDark);
    const svgContentRef = useRef(svgContent);
    const contentSizeRef = useRef(contentSize);
    const codeRef = useRef(code);

    const typeMeta = DIAGRAM_TYPE_META[type];
    const engineMeta = ENGINE_META[engine];
    const isMermaid = engine === "mermaid";

    useEffect(() => {
        onSvgReadyRef.current = onSvgReady;
    }, [onSvgReady]);

    useEffect(() => {
        onRenderStatusChangeRef.current = onRenderStatusChange;
    }, [onRenderStatusChange]);

    useEffect(() => {
        isDarkRef.current = isDark;
    }, [isDark]);

    useEffect(() => {
        svgContentRef.current = svgContent;
    }, [svgContent]);

    useEffect(() => {
        contentSizeRef.current = contentSize;
    }, [contentSize]);

    useEffect(() => {
        codeRef.current = code;
    }, [code]);

    const setRenderState = useCallback((next: RenderStatus, err: string | null = null) => {
        setStatus(next);
        setError(err);
        onRenderStatusChangeRef.current?.(next, err);
    }, []);

    const runRender = useCallback(
        async (src: string, generation: number) => {
            activeAbortRef.current?.abort();
            activeAbortRef.current = null;

            const trimmed = src.trim();
            const hasPreview = !!svgContentRef.current;

            if (!trimmed) {
                if (generation !== renderGeneration.current) return;
                setSvgContent("");
                onSvgReadyRef.current?.("");
                setRenderState("idle", null);
                return;
            }

            setRenderState("rendering", null);

            try {
                let svg: string;

                if (isMermaid) {
                    const mermaidMod = await import("mermaid");
                    const mermaid = mermaidMod.default;
                    const dark = isDarkRef.current;
                    if (lastMermaidThemeRef.current !== dark) {
                        mermaid.initialize(getMermaidConfig(dark));
                        lastMermaidThemeRef.current = dark;
                    }
                    const id = `mermaid-diagram-${++mermaidIdRef.current}`;
                    const result = await mermaid.render(id, trimmed);
                    svg = sanitizeSvgMarkup(result.svg);
                } else {
                    const encoded = encodePlantUML(trimmed);
                    const controller = new AbortController();
                    activeAbortRef.current = controller;
                    const timeout = window.setTimeout(() => controller.abort(), 30000);
                    try {
                        const res = await fetch(`${PLANTUML_SERVER}/${encoded}`, {
                            signal: controller.signal,
                        });
                        if (!res.ok) throw new Error(`PlantUML server returned ${res.status}`);
                        const rawSvg = await res.text();
                        if (!rawSvg.includes("<svg")) {
                            const errMatch = rawSvg.match(/<text[^>]*>([^<]+)</i);
                            throw new Error(errMatch?.[1] ?? "Server did not return a valid SVG");
                        }
                        svg = sanitizeSvgMarkup(rawSvg);
                    } finally {
                        window.clearTimeout(timeout);
                    }
                }

                if (generation !== renderGeneration.current) return;

                setSvgContent(svg);
                onSvgReadyRef.current?.(svg);
                setRenderState("success", null);
            } catch (e) {
                if (generation !== renderGeneration.current) return;
                if (e instanceof Error && e.name === "AbortError") {
                    if (activeAbortRef.current === null) return;
                }
                const message =
                    e instanceof Error
                        ? e.name === "AbortError"
                            ? "PlantUML request timed out"
                            : e.message
                        : "Unknown error";
                if (!hasPreview) setSvgContent("");
                setRenderState("error", message);
            }
        },
        [isMermaid, setRenderState]
    );

    useEffect(() => {
        const renderKey = `${engine}:${isDark}:${code}`;
        if (renderTimeout.current) clearTimeout(renderTimeout.current);

        renderTimeout.current = setTimeout(() => {
            if (renderKey === lastRenderedKey.current) return;
            lastRenderedKey.current = renderKey;
            const generation = ++renderGeneration.current;
            void runRender(code, generation);
        }, 350);

        return () => {
            if (renderTimeout.current) clearTimeout(renderTimeout.current);
        };
    }, [code, engine, isDark, runRender]);

    useEffect(() => {
        return () => {
            activeAbortRef.current?.abort();
            activeAbortRef.current = null;
        };
    }, []);

    useEffect(() => {
        const el = canvasRef.current;
        if (!el) return;
        const onWheel = (e: WheelEvent) => {
            if (!e.ctrlKey && !e.metaKey) return;
            e.preventDefault();
            e.stopPropagation();
            const rect = el.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;
            setViewport((prev) => {
                const delta = e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
                const nextZoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, +(prev.zoom + delta).toFixed(2)));
                if (nextZoom === prev.zoom) return prev;
                const worldX = (mouseX - prev.x) / prev.zoom;
                const worldY = (mouseY - prev.y) / prev.zoom;
                userPanned.current = true;
                return {
                    zoom: nextZoom,
                    x: mouseX - worldX * nextZoom,
                    y: mouseY - worldY * nextZoom,
                };
            });
        };
        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    }, []);

    useEffect(() => {
        if (!contentRef.current) return;
        const observer = new ResizeObserver((entries) => {
            const rect = entries[0].contentRect;
            setContentSize((prev) =>
                Math.abs(prev.width - rect.width) > 1 || Math.abs(prev.height - rect.height) > 1
                    ? { width: rect.width, height: rect.height }
                    : prev
            );
        });
        observer.observe(contentRef.current);
        return () => observer.disconnect();
    }, [svgContent]);

    useEffect(() => {
        if (
            userPanned.current ||
            !svgContent ||
            !canvasRef.current ||
            contentSize.width === 0 ||
            lastCenteredSvg.current === svgContent
        ) {
            return;
        }
        lastCenteredSvg.current = svgContent;
        const containerRect = canvasRef.current.getBoundingClientRect();
        const z = viewportRef.current.zoom;
        setViewport({
            zoom: z,
            x: (containerRect.width - contentSize.width * z) / 2,
            y: (containerRect.height - contentSize.height * z) / 2,
        });
    }, [contentSize, svgContent]);

    const handleFit = useCallback(() => {
        userPanned.current = false;
        const size = contentSizeRef.current;
        if (!canvasRef.current || !contentRef.current || size.width === 0) {
            setViewport({ zoom: 1, x: 0, y: 0 });
            return;
        }
        const containerRect = canvasRef.current.getBoundingClientRect();
        const padding = 48;
        const scaleX = (containerRect.width - padding) / size.width;
        const scaleY = (containerRect.height - padding) / size.height;
        const z = Math.max(ZOOM_MIN, Math.min(scaleX, scaleY, ZOOM_MAX));
        setViewport({
            zoom: z,
            x: (containerRect.width - size.width * z) / 2,
            y: (containerRect.height - size.height * z) / 2,
        });
    }, []);

    const snapToLevel = useCallback((dir: 1 | -1) => {
        setViewport((prev) => {
            const idx = ZOOM_LEVELS.findIndex((l) => l >= prev.zoom);
            const next =
                dir === 1
                    ? ZOOM_LEVELS[Math.min((idx === -1 ? ZOOM_LEVELS.length - 1 : idx) + 1, ZOOM_LEVELS.length - 1)]
                    : ZOOM_LEVELS[Math.max((idx === -1 ? ZOOM_LEVELS.length : idx) - 1, 0)];
            if (!next) return prev;
            return { ...prev, zoom: next };
        });
    }, []);

    const resetZoom = useCallback(() => {
        userPanned.current = false;
        setViewport({ zoom: 1, x: 0, y: 0 });
    }, []);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const active = document.activeElement as HTMLElement | null;
            const tag = active?.tagName;
            if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT") return;
            if (document.querySelector('[role="dialog"], [role="alertdialog"], [data-diagram-dropdown-portal]')) {
                return;
            }
            if (active && active !== document.body && !active.closest("[data-diagram-studio-root]")) {
                return;
            }
            if (e.key === "Escape" && showShortcuts) {
                setShowShortcuts(false);
                return;
            }
            if (!(e.ctrlKey || e.metaKey)) return;
            if (e.key === "=" || e.key === "+") {
                e.preventDefault();
                snapToLevel(1);
            } else if (e.key === "-" || e.key === "_") {
                e.preventDefault();
                snapToLevel(-1);
            } else if (e.key === "0") {
                e.preventDefault();
                handleFit();
            } else if (e.key === "1") {
                e.preventDefault();
                resetZoom();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [handleFit, resetZoom, showShortcuts, snapToLevel]);

    const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button === 0 || e.button === 1) {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            setIsPanning(true);
            userPanned.current = true;
            panStart.current = {
                x: e.clientX,
                y: e.clientY,
                panX: viewportRef.current.x,
                panY: viewportRef.current.y,
            };
        }
    }, []);

    const onPointerMove = useCallback(
        (e: React.PointerEvent<HTMLDivElement>) => {
            if (!isPanning || !panStart.current) return;
            const start = panStart.current;
            setViewport((prev) => ({
                ...prev,
                x: start.panX + (e.clientX - start.x),
                y: start.panY + (e.clientY - start.y),
            }));
        },
        [isPanning]
    );

    const onPointerUp = useCallback(() => {
        setIsPanning(false);
        panStart.current = null;
    }, []);

    const handleRefresh = () => {
        userPanned.current = false;
        lastRenderedKey.current = "";
        lastCenteredSvg.current = "";
        const generation = ++renderGeneration.current;
        void runRender(codeRef.current, generation);
    };

    const statusLabel =
        status === "rendering"
            ? "Rendering…"
            : status === "error"
              ? "Syntax error"
              : status === "success"
                ? "Live preview"
                : "Ready";

    return (
        <TooltipProvider delayDuration={300}>
            <div data-lenis-prevent className={cn("flex h-full min-w-0 flex-col select-none", className)}>
                <div
                    className={cn(
                        "z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2",
                        "border-black/6 bg-[var(--surface)]",
                        "dark:border-white/8"
                    )}
                >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span
                            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
                            style={{
                                background: `${typeMeta.color}18`,
                                color: typeMeta.color,
                                border: `1px solid ${typeMeta.color}30`,
                            }}
                        >
                            <span
                                className="size-1.5 rounded-full"
                                style={{ background: typeMeta.color }}
                            />
                            {typeMeta.label}
                        </span>
                        <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                            style={{
                                background: `${engineMeta.color}18`,
                                color: engineMeta.color,
                                border: `1px solid ${engineMeta.color}30`,
                            }}
                        >
                            {engineMeta.label}
                        </span>
                        <span
                            className={cn(
                                "inline-flex items-center gap-1 text-[10px] font-medium",
                                status === "error"
                                    ? "text-[#EA2143]"
                                    : status === "success"
                                      ? "text-[#07CA6B]"
                                      : "text-[#141414]/50 dark:text-white/45"
                            )}
                        >
                            {status === "rendering" ? (
                                <Loader2 className="size-3 animate-spin" />
                            ) : status === "success" ? (
                                <CheckCircle2 className="size-3" />
                            ) : status === "error" ? (
                                <AlertTriangle className="size-3" />
                            ) : null}
                            {statusLabel}
                        </span>
                    </div>

                    <div className="flex items-center gap-0.5">
                        <ToolBtn icon={ZoomOut} label="Zoom out (Ctrl+−)" onClick={() => snapToLevel(-1)} />
                        <button
                            type="button"
                            onClick={resetZoom}
                            aria-label="Reset zoom to 100%"
                            title="Reset zoom (Ctrl+1)"
                            className="min-w-14 rounded-lg border border-black/8 bg-black/[0.02] px-2 py-1 text-center font-mono text-xs text-[#141414]/75 transition-colors hover:border-[#1856FF]/30 hover:bg-[#1856FF]/8 hover:text-[#1856FF] dark:border-white/10 dark:text-white/75 dark:hover:text-[#7ab0ff]"
                        >
                            {Math.round(viewport.zoom * 100)}%
                        </button>
                        <ToolBtn icon={ZoomIn} label="Zoom in (Ctrl++)" onClick={() => snapToLevel(1)} />
                        <div className="mx-0.5 h-4 w-px bg-black/10 dark:bg-white/10" />
                        <ToolBtn icon={Maximize2} label="Fit to screen (Ctrl+0)" onClick={handleFit} />
                        <ToolBtn icon={RefreshCw} label="Refresh preview" onClick={handleRefresh} />
                        <div className="mx-0.5 h-4 w-px bg-black/10 dark:bg-white/10" />
                        <ToolBtn
                            icon={MapIcon}
                            label="Toggle minimap"
                            onClick={() => setShowMinimap((v) => !v)}
                            active={showMinimap}
                        />
                        <ToolBtn
                            icon={MousePointer2}
                            label="Canvas shortcuts"
                            onClick={() => setShowShortcuts((v) => !v)}
                            active={showShortcuts}
                        />
                    </div>
                </div>

                <div
                    ref={canvasRef}
                    tabIndex={0}
                    aria-label="Diagram preview canvas"
                    className={cn(
                        "relative flex-1 touch-none overflow-hidden outline-none",
                        "bg-[#f8fafd] dark:bg-[#0c0b10]",
                        isPanning ? "cursor-grabbing" : "cursor-grab"
                    )}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerUp}
                >
                    <div
                        className="pointer-events-none absolute inset-0 opacity-60 dark:opacity-40"
                        style={{
                            backgroundImage:
                                "radial-gradient(circle, rgba(148,163,184,0.35) 1px, transparent 1px)",
                            backgroundSize: `${24 * viewport.zoom}px ${24 * viewport.zoom}px`,
                            backgroundPosition: `${viewport.x % (24 * viewport.zoom)}px ${viewport.y % (24 * viewport.zoom)}px`,
                        }}
                    />

                    {status === "rendering" && !svgContent && (
                        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[color-mix(in_srgb,var(--surface)_60%,transparent)]">
                            <div className="flex flex-col items-center gap-2">
                                <Loader2 className="size-7 animate-spin text-[#1856FF]" />
                                <span className="text-sm text-[#141414]/65 dark:text-white/65">
                                    Rendering…
                                </span>
                            </div>
                        </div>
                    )}

                    {!code.trim() && (
                        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                            <p className="text-sm text-[#141414]/40 dark:text-white/35">
                                Start typing in the editor — preview updates live
                            </p>
                        </div>
                    )}

                    {error && (
                        <div className="pointer-events-auto absolute left-3 right-3 top-3 z-20">
                            <div className="flex items-start gap-2 rounded-xl border border-[#EA2143]/25 bg-[color-mix(in_srgb,var(--surface)_92%,#EA2143)] p-3 text-sm text-[#EA2143] dark:bg-[#EA2143]/12">
                                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                                <div className="min-w-0">
                                    <p className="mb-0.5 text-xs font-semibold">Syntax error</p>
                                    <p className="break-all font-mono text-xs leading-relaxed opacity-90">
                                        {error}
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {svgContent && (
                        <div
                            className="absolute inset-0"
                            style={{ pointerEvents: isPanning ? "none" : "auto" }}
                        >
                            <div
                                ref={contentRef}
                                style={{
                                    transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.zoom})`,
                                    transformOrigin: "0 0",
                                }}
                                dangerouslySetInnerHTML={{ __html: svgContent }}
                            />
                        </div>
                    )}

                    {showMinimap && svgContent && (
                        <CodeMinimap svgContent={svgContent} zoom={viewport.zoom} />
                    )}

                    {showShortcuts && <ShortcutsPanel onClose={() => setShowShortcuts(false)} />}
                </div>
            </div>
        </TooltipProvider>
    );
}

function CodeMinimap({ svgContent, zoom }: { svgContent: string; zoom: number }) {
    const dataUri = useMemo(() => {
        if (!svgContent) return "";
        return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgContent)}`;
    }, [svgContent]);

    return (
        <div
            className={cn(
                "pointer-events-none absolute bottom-4 right-3 hidden overflow-hidden rounded-xl border shadow-lg sm:block",
                "border-black/10 bg-[var(--surface)]",
                "dark:border-white/12"
            )}
            style={{ width: 148, height: 96 }}
        >
            <div className="border-b border-black/6 px-2 py-1 text-[10px] font-semibold uppercase tracking-widest text-[#141414]/55 dark:border-white/8 dark:text-white/55">
                Preview
            </div>
            <div className="flex items-center justify-center overflow-hidden p-1.5" style={{ height: 70 }}>
                {dataUri && (
                    /* eslint-disable-next-line @next/next/no-img-element -- isolated SVG data URI prevents duplicate DOM SVG IDs */
                    <img
                        src={dataUri}
                        alt=""
                        className="max-h-full max-w-full object-contain"
                        draggable={false}
                    />
                )}
            </div>
            <div className="absolute bottom-1 right-2 font-mono text-[9px] text-[#141414]/60 dark:text-white/60">
                {Math.round(zoom * 100)}%
            </div>
        </div>
    );
}

function ShortcutsPanel({ onClose }: { onClose: () => void }) {
    const shortcuts = [
        { keys: "Ctrl + Scroll", desc: "Zoom in / out" },
        { keys: "Ctrl + +", desc: "Zoom in" },
        { keys: "Ctrl + −", desc: "Zoom out" },
        { keys: "Ctrl + 0", desc: "Fit to screen" },
        { keys: "Ctrl + 1", desc: "Reset to 100%" },
        { keys: "Drag", desc: "Pan canvas" },
    ];
    return (
        <div
            role="region"
            aria-label="Canvas shortcuts"
            className={cn(
                "absolute right-3 top-3 z-30 min-w-52 overflow-hidden rounded-xl border shadow-xl",
                "border-black/10 bg-[var(--surface)]",
                "dark:border-white/12"
            )}
        >
            <div className="flex items-center justify-between border-b border-black/6 px-3 py-2 dark:border-white/8">
                <span className="text-[10px] font-bold uppercase tracking-widest text-[#141414]/60 dark:text-white/60">
                    Canvas shortcuts
                </span>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close shortcuts"
                    className="rounded px-1.5 text-xs text-[#141414]/60 hover:bg-black/5 dark:text-white/60 dark:hover:bg-white/10"
                >
                    ✕
                </button>
            </div>
            <div className="space-y-1.5 p-3">
                {shortcuts.map(({ keys, desc }) => (
                    <div key={keys} className="flex items-center justify-between gap-4">
                        <span className="text-xs text-[#141414]/75 dark:text-white/75">{desc}</span>
                        <kbd className="whitespace-nowrap rounded border border-black/10 bg-black/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-[#141414]/65 dark:border-white/12 dark:bg-white/[0.06] dark:text-white/65">
                            {keys}
                        </kbd>
                    </div>
                ))}
            </div>
        </div>
    );
}

function ToolBtn({
    icon: Icon,
    label,
    onClick,
    active,
}: {
    icon: React.ElementType;
    label: string;
    onClick: () => void;
    active?: boolean;
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <button
                    type="button"
                    onClick={onClick}
                    aria-label={label}
                    aria-pressed={active}
                    className={cn(
                        "rounded-lg p-1.5 transition-colors",
                        active
                            ? "bg-[#1856FF]/12 text-[#1856FF] dark:text-[#7ab0ff]"
                            : "text-[#141414]/50 hover:bg-[#1856FF]/8 hover:text-[#1856FF] dark:text-white/50 dark:hover:text-[#7ab0ff]"
                    )}
                >
                    <Icon className="size-3.5" />
                </button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    );
}
