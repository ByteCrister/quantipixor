"use client";

import { useEffect, useRef, useState } from "react";
import {
    Download,
    ChevronDown,
    FileCode,
    Image as ImageIcon,
    Loader2,
    Check,
    FileText,
    FileJson,
    Printer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DropdownPortal } from "./DropdownPortal";
import type {
    DiagramExportOptions,
    DiagramRecord,
    ExportFormat,
    PdfPagePreset,
} from "@/types/diagram.types";
import { toast } from "@/store/toastStore";
import { downloadBlob, downloadText } from "@/utils/image/shared/imageDownload";
import {
    exportVisualDocumentToSvg,
    resolveExportBackground,
} from "@/lib/diagrams/export/svgExporter";
import { rasterizeSvgToBlob } from "@/lib/diagrams/export/rasterExporter";
import {
    exportSvgStringToPdf,
    exportVisualDocumentToPdf,
} from "@/lib/diagrams/export/pdfExporter";
import { serializeNativeDiagram } from "@/lib/diagrams/serialization";

interface ExportMenuProps {
    diagram: DiagramRecord;
    svgContent: string;
}

const IMAGE_FORMATS: {
    id: "svg" | "png" | "jpg" | "webp" | "pdf";
    label: string;
    desc: string;
    icon: typeof ImageIcon;
}[] = [
    { id: "png", label: "PNG", desc: "High-res raster", icon: ImageIcon },
    { id: "svg", label: "SVG", desc: "Scalable vector", icon: FileCode },
    { id: "pdf", label: "PDF", desc: "Vector document", icon: Printer },
    { id: "jpg", label: "JPG", desc: "Compact opaque", icon: ImageIcon },
    { id: "webp", label: "WebP", desc: "Modern web raster", icon: ImageIcon },
];

export function ExportMenu({ diagram, svgContent }: ExportMenuProps) {
    const [open, setOpen] = useState(false);
    const [exporting, setExporting] = useState<ExportFormat | "source" | null>(null);
    const [lastExported, setLastExported] = useState<string | null>(null);
    const [options, setOptions] = useState<DiagramExportOptions>({
        background: "document",
        scale: 2,
        padding: 32,
        jpegQuality: 0.92,
        pdfPageSize: "fit",
    });

    const rootRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const resetTimerRef = useRef<number | null>(null);

    const slug =
        diagram.title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") || "diagram";
    const sourceExt = diagram.engine === "mermaid" ? "mmd" : "puml";

    const isVisual = diagram.engine === "visual" && !!diagram.visual;
    const hasVisualObjects =
        isVisual &&
        !!diagram.visual &&
        (diagram.visual.nodeOrder.length > 0 || diagram.visual.connectorOrder.length > 0);
    const canExportGraphics = isVisual ? hasVisualObjects : !!svgContent;

    useEffect(() => {
        return () => {
            if (resetTimerRef.current !== null) {
                window.clearTimeout(resetTimerRef.current);
            }
        };
    }, []);

    useEffect(() => {
        if (!open) return;
        const onDoc = (e: MouseEvent) => {
            const target = e.target as Node;
            if (rootRef.current?.contains(target)) return;
            for (const portal of document.querySelectorAll("[data-diagram-dropdown-portal]")) {
                if (portal.contains(target)) return;
            }
            setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setOpen(false);
                window.requestAnimationFrame(() => triggerRef.current?.focus());
            }
        };
        document.addEventListener("mousedown", onDoc);
        window.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDoc);
            window.removeEventListener("keydown", onKey);
        };
    }, [open]);

    const markExported = (key: string) => {
        setLastExported(key);
        if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
        resetTimerRef.current = window.setTimeout(() => setLastExported(null), 2000);
    };

    const exportNativeJson = () => {
        setExporting("json");
        try {
            const payload = serializeNativeDiagram(diagram);
            downloadText(payload, `${slug}.qpx.json`, "application/json;charset=utf-8");
            markExported("json");
            toast({
                variant: "success",
                title: "Saved diagram file!",
                message: `${slug}.qpx.json downloaded.`,
            });
        } catch (e) {
            toast({
                variant: "error",
                title: "Export failed",
                message: e instanceof Error ? e.message : "Unknown error",
            });
        } finally {
            setExporting(null);
        }
    };

    const exportSource = () => {
        if (!diagram.code.trim()) {
            toast({ variant: "warning", message: "No source code to export." });
            return;
        }
        setExporting("source");
        try {
            downloadText(diagram.code, `${slug}.${sourceExt}`, "text/plain;charset=utf-8");
            markExported("source");
            toast({
                variant: "success",
                title: "Exported!",
                message: `${slug}.${sourceExt} downloaded.`,
            });
        } catch (e) {
            toast({
                variant: "error",
                title: "Export failed",
                message: e instanceof Error ? e.message : "Unknown error",
            });
        } finally {
            setExporting(null);
        }
    };

    const exportAs = async (format: "svg" | "png" | "jpg" | "webp" | "pdf") => {
        if (!canExportGraphics) {
            toast({
                variant: "warning",
                message: isVisual
                    ? "Add at least one object to export."
                    : "Render a diagram first.",
            });
            return;
        }

        setExporting(format);
        try {
            if (format === "pdf") {
                const pdfBlob =
                    isVisual && diagram.visual
                        ? await exportVisualDocumentToPdf(diagram.visual, {
                              background: options.background,
                              padding: options.padding,
                              pdfPageSize: options.pdfPageSize,
                          })
                        : await exportSvgStringToPdf({
                              svgString: svgContent,
                              pdfPageSize: options.pdfPageSize,
                              backgroundColor:
                                  options.background === "dark" ? "#0f172a" : "#ffffff",
                          });
                downloadBlob(pdfBlob, `${slug}.pdf`);
                markExported("pdf");
                toast({
                    variant: "success",
                    title: "PDF exported!",
                    message: `${slug}.pdf downloaded.`,
                });
                return;
            }

            const targetSvg =
                isVisual && diagram.visual
                    ? exportVisualDocumentToSvg(diagram.visual, {
                          background: options.background,
                          padding: options.padding,
                      })
                    : svgContent;

            if (format === "svg") {
                const blob = new Blob([targetSvg], { type: "image/svg+xml;charset=utf-8" });
                downloadBlob(blob, `${slug}.svg`);
                markExported("svg");
                toast({
                    variant: "success",
                    title: "SVG exported!",
                    message: `${slug}.svg downloaded.`,
                });
                return;
            }

            const bgColor =
                isVisual && diagram.visual
                    ? resolveExportBackground(diagram.visual, options.background)
                    : options.background === "transparent"
                      ? null
                      : options.background === "dark"
                        ? "#0f172a"
                        : "#ffffff";

            const { blob } = await rasterizeSvgToBlob({
                svgString: targetSvg,
                format,
                scale: options.scale,
                backgroundColor: format === "jpg" ? bgColor ?? "#ffffff" : bgColor,
                jpegQuality: options.jpegQuality,
            });
            downloadBlob(blob, `${slug}.${format}`);
            markExported(format);
            toast({
                variant: "success",
                title: "Exported!",
                message: `${slug}.${format} (${options.scale}x) downloaded.`,
            });
        } catch (e) {
            toast({
                variant: "error",
                title: "Export failed",
                message: e instanceof Error ? e.message : "Could not export diagram.",
            });
        } finally {
            setExporting(null);
        }
    };

    const disabled = !!exporting;

    return (
        <div ref={rootRef} className="relative shrink-0">
            <Button
                ref={triggerRef}
                type="button"
                variant="outline"
                size="sm"
                className="h-8 shrink-0 gap-1.5 rounded-lg px-3 text-xs"
                aria-expanded={open}
                aria-haspopup="dialog"
                aria-label="Export"
                title="Export"
                onClick={() => setOpen((v) => !v)}
            >
                <Download className="size-3.5" aria-hidden />
                <span className="hidden sm:inline">Export</span>
                <ChevronDown
                    className={cn("size-3 transition-transform", open && "rotate-180")}
                    aria-hidden
                />
            </Button>

            <DropdownPortal open={open} anchorRef={triggerRef} width={280} align="end">
                <div
                    role="dialog"
                    aria-label="Export options"
                    className={cn(
                        "max-h-[min(80vh,30rem)] overflow-y-auto rounded-xl border p-2.5",
                        "border-black/10 bg-[var(--surface)] shadow-xl",
                        "dark:border-white/12"
                    )}
                >
                    <p className="px-1 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#141414]/45 dark:text-white/40">
                        Export options
                    </p>

                    <div className="mb-2.5 space-y-2 rounded-lg border border-black/6 bg-black/[0.02] p-2 dark:border-white/8 dark:bg-white/[0.03]">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[#141414]/70 dark:text-white/70">
                                Background
                            </span>
                            <select
                                value={options.background}
                                onChange={(e) =>
                                    setOptions((o) => ({ ...o, background: e.target.value }))
                                }
                                aria-label="Export background"
                                className="rounded border border-black/10 bg-transparent px-1.5 py-0.5 text-[11px] dark:border-white/15"
                            >
                                <option value="document" className="bg-[var(--surface)]">Canvas</option>
                                <option value="transparent" className="bg-[var(--surface)]">Transparent</option>
                                <option value="white" className="bg-[var(--surface)]">White</option>
                                <option value="dark" className="bg-[var(--surface)]">Dark Slate</option>
                            </select>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[#141414]/70 dark:text-white/70">
                                Raster scale
                            </span>
                            <div className="flex gap-1">
                                {([1, 2, 3, 4] as const).map((s) => (
                                    <button
                                        key={s}
                                        type="button"
                                        aria-pressed={options.scale === s}
                                        aria-label={`Raster export scale ${s}x`}
                                        onClick={() => setOptions((o) => ({ ...o, scale: s }))}
                                        className={cn(
                                            "rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                                            options.scale === s
                                                ? "bg-[#1856FF] text-white"
                                                : "bg-black/5 text-[#141414]/65 dark:bg-white/8 dark:text-white/65"
                                        )}
                                    >
                                        {s}x
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[#141414]/70 dark:text-white/70">
                                PDF page
                            </span>
                            <select
                                value={options.pdfPageSize}
                                onChange={(e) =>
                                    setOptions((o) => ({
                                        ...o,
                                        pdfPageSize: e.target.value as PdfPagePreset,
                                    }))
                                }
                                aria-label="PDF page preset"
                                className="rounded border border-black/10 bg-transparent px-1.5 py-0.5 text-[11px] dark:border-white/15"
                            >
                                <option value="fit" className="bg-[var(--surface)]">Fit Diagram</option>
                                <option value="a4-landscape" className="bg-[var(--surface)]">A4 Landscape</option>
                                <option value="a4-portrait" className="bg-[var(--surface)]">A4 Portrait</option>
                                <option value="letter-landscape" className="bg-[var(--surface)]">Letter Landscape</option>
                                <option value="letter-portrait" className="bg-[var(--surface)]">Letter Portrait</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                        {IMAGE_FORMATS.map(({ id, label, desc, icon: Icon }) => {
                            const isExporting = exporting === id;
                            const isDone = lastExported === id;
                            return (
                                <button
                                    key={id}
                                    type="button"
                                    disabled={disabled || !canExportGraphics}
                                    onClick={() => exportAs(id)}
                                    className={cn(
                                        "flex flex-col items-start gap-0.5 rounded-lg border p-2 text-left transition-colors",
                                        "disabled:cursor-not-allowed disabled:opacity-45",
                                        isDone
                                            ? "border-[#07CA6B]/35 bg-[#07CA6B]/8"
                                            : "border-black/6 bg-black/[0.02] hover:border-[#1856FF]/25 hover:bg-[#1856FF]/6 dark:border-white/8 dark:bg-white/[0.03] dark:hover:bg-[#1856FF]/10"
                                    )}
                                >
                                    <div className="flex items-center gap-1.5">
                                        {isExporting ? (
                                            <Loader2 className="size-3.5 animate-spin text-[#1856FF]" />
                                        ) : isDone ? (
                                            <Check className="size-3.5 text-[#07CA6B]" />
                                        ) : (
                                            <Icon className="size-3.5 text-[#141414]/45 dark:text-white/45" />
                                        )}
                                        <span className="text-xs font-bold text-[#141414] dark:text-white">
                                            .{label}
                                        </span>
                                    </div>
                                    <span className="text-[10px] text-[#141414]/45 dark:text-white/40">
                                        {desc}
                                    </span>
                                </button>
                            );
                        })}

                        <button
                            type="button"
                            disabled={disabled}
                            onClick={exportNativeJson}
                            className={cn(
                                "flex flex-col items-start gap-0.5 rounded-lg border p-2 text-left transition-colors",
                                lastExported === "json"
                                    ? "border-[#07CA6B]/35 bg-[#07CA6B]/8"
                                    : "border-black/6 bg-black/[0.02] hover:border-[#1856FF]/25 hover:bg-[#1856FF]/6 dark:border-white/8 dark:bg-white/[0.03] dark:hover:bg-[#1856FF]/10"
                            )}
                        >
                            <div className="flex items-center gap-1.5">
                                {lastExported === "json" ? (
                                    <Check className="size-3.5 text-[#07CA6B]" />
                                ) : (
                                    <FileJson className="size-3.5 text-[#1856FF]" />
                                )}
                                <span className="text-xs font-bold text-[#141414] dark:text-white">
                                    .QPX.JSON
                                </span>
                            </div>
                            <span className="text-[10px] text-[#141414]/45 dark:text-white/40">
                                Editable native file
                            </span>
                        </button>
                    </div>

                    {!isVisual && (
                        <>
                            <div className="my-2 h-px bg-black/6 dark:bg-white/8" />
                            <button
                                type="button"
                                disabled={disabled || !diagram.code.trim()}
                                onClick={exportSource}
                                className={cn(
                                    "flex w-full items-center gap-2 rounded-lg border border-black/6 p-2 text-left transition-colors",
                                    "hover:border-[#1856FF]/25 hover:bg-[#1856FF]/6 disabled:opacity-45",
                                    "dark:border-white/8 dark:hover:bg-[#1856FF]/10"
                                )}
                            >
                                {lastExported === "source" ? (
                                    <Check className="size-3.5 text-[#07CA6B]" />
                                ) : (
                                    <FileText className="size-3.5 text-[#141414]/45 dark:text-white/45" />
                                )}
                                <div>
                                    <p className="text-xs font-bold text-[#141414] dark:text-white">
                                        Source (.{sourceExt})
                                    </p>
                                    <p className="text-[10px] text-[#141414]/45 dark:text-white/40">
                                        Download diagram code
                                    </p>
                                </div>
                            </button>
                        </>
                    )}

                    {!canExportGraphics && (
                        <p className="mt-2 px-1 text-center text-[10px] text-[#141414]/45 dark:text-white/40">
                            {isVisual
                                ? "Add shapes, text, or images to enable graphic export"
                                : "Render a diagram to enable image export"}
                        </p>
                    )}
                </div>
            </DropdownPortal>
        </div>
    );
}
