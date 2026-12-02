"use client";

import React, { useMemo, useRef, useState } from "react";
import Fuse from "fuse.js";
import {
    Search,
    ChevronDown,
    ChevronRight,
    Type,
    ImagePlus,
    X,
    Shapes,
} from "lucide-react";
import {
    SHAPE_CATEGORIES_ORDER,
    SHAPE_CATEGORY_META,
    SHAPE_LIST,
    type ShapeDefinition,
} from "@/lib/diagrams/shapes/registry";
import type { NodeStyle, ShapeCategory, ShapeId, VisualDiagramDocument } from "@/types/diagram.types";
import { useDiagramStore } from "@/store/diagramStore";
import { useVisualEditorStore } from "@/store/visualEditorStore";
import { createImageNode, createShapeNode, createTextNode } from "@/lib/diagrams/documentFactory";
import { ingestImageFileAsAsset } from "@/lib/diagrams/imageAssets";
import { snapToGridValue } from "@/lib/diagrams/geometry/math";
import { toast } from "@/store/toastStore";
import { cn } from "@/lib/utils";
import { PrimitiveRenderer } from "./PrimitiveRenderer";

interface ShapeLibrarySidebarProps {
    diagramId: string;
    doc: VisualDiagramDocument;
    onCommitDocument: (nextDoc: VisualDiagramDocument, pushHistory?: boolean) => void;
    collapsed: boolean;
    onCollapsedChange: (collapsed: boolean) => void;
}

const PREVIEW_STYLE_BASE: NodeStyle = {
    fill: "#ffffff",
    fillOpacity: 1,
    stroke: "#64748b",
    strokeWidth: 1.5,
    strokeStyle: "solid",
    accentColor: "#1856ff",
    cornerRadius: 8,
    shadow: false,
};

const ShapeThumb = React.memo(function ShapeThumb({ def }: { def: ShapeDefinition }) {
    const style = useMemo<NodeStyle>(
        () => ({
            ...PREVIEW_STYLE_BASE,
            ...(def.defaultFill ? { fill: def.defaultFill } : {}),
            ...(def.defaultStroke ? { stroke: def.defaultStroke } : {}),
            ...(def.defaultAccent ? { accentColor: def.defaultAccent } : {}),
        }),
        [def]
    );
    const { primitives, tx, ty } = useMemo(() => {
        const natW = Math.max(1, def.defaultSize.width);
        const natH = Math.max(1, def.defaultSize.height);
        const scale = Math.min(44 / natW, 32 / natH);
        const tw = Math.max(20, Math.round(natW * scale));
        const th = Math.max(18, Math.round(natH * scale));
        return {
            primitives: def.buildGeometry(tw, th),
            tx: (48 - tw) / 2,
            ty: (36 - th) / 2,
        };
    }, [def]);

    return (
        <svg viewBox="-2 -2 52 40" className="h-9 w-12 shrink-0 overflow-visible" aria-hidden>
            <g transform={`translate(${tx}, ${ty})`}>
                <PrimitiveRenderer primitives={primitives} style={style} />
            </g>
        </svg>
    );
});

function getVisibleCanvasCenterWorld(doc: VisualDiagramDocument) {
    const svgEl =
        typeof document !== "undefined"
            ? document.querySelector('[data-diagram-studio-root] svg[role="application"]')
            : null;
    const rect = svgEl?.getBoundingClientRect();
    const cx = rect ? rect.width / 2 : 240;
    const cy = rect ? rect.height / 2 : 180;
    return {
        x: (cx - doc.viewport.x) / doc.viewport.zoom,
        y: (cy - doc.viewport.y) / doc.viewport.zoom,
    };
}

export function ShapeLibrarySidebar({
    diagramId,
    doc,
    onCommitDocument,
    collapsed,
    onCollapsedChange,
}: ShapeLibrarySidebarProps) {
    const fileRef = useRef<HTMLInputElement>(null);
    const searchQuery = useVisualEditorStore((s) => s.shapeSearchQuery);
    const activeCategory = useVisualEditorStore((s) => s.activeShapeCategory);
    const setSearchQuery = useVisualEditorStore((s) => s.setShapeSearchQuery);
    const setActiveCategory = useVisualEditorStore((s) => s.setActiveShapeCategory);
    const setInspectorOpen = useVisualEditorStore((s) => s.setInspectorOpen);
    const pushHistorySnapshot = useVisualEditorStore((s) => s.pushHistorySnapshot);
    const setSelectedNodes = useVisualEditorStore((s) => s.setSelectedNodes);
    const setEditingNodeId = useVisualEditorStore((s) => s.setEditingNodeId);

    const [openCategories, setOpenCategories] = useState<Record<ShapeCategory, boolean>>({
        general: true,
        flowchart: true,
        frontend: true,
        backend: true,
        database: true,
        infrastructure: true,
        devops: true,
    });

    const fuse = useMemo(
        () =>
            new Fuse(SHAPE_LIST, {
                keys: [
                    { name: "name", weight: 2 },
                    { name: "keywords", weight: 1.5 },
                    { name: "description", weight: 1 },
                ],
                threshold: 0.35,
            }),
        []
    );

    const filteredShapes = useMemo(() => {
        const q = searchQuery.trim();
        let list = q ? fuse.search(q).map((r) => r.item) : SHAPE_LIST;
        if (activeCategory !== "all") {
            list = list.filter((s) => s.category === activeCategory);
        }
        return list;
    }, [activeCategory, fuse, searchQuery]);

    const grouped = useMemo(() => {
        const map = new Map<ShapeCategory, ShapeDefinition[]>();
        for (const cat of SHAPE_CATEGORIES_ORDER) {
            map.set(cat, []);
        }
        for (const item of filteredShapes) {
            map.get(item.category)?.push(item);
        }
        return map;
    }, [filteredShapes]);

    const insertShapeAtCenter = (shapeId: ShapeId) => {
        const def = SHAPE_LIST.find((s) => s.id === shapeId);
        if (!def) return;
        const center = getVisibleCanvasCenterWorld(doc);
        const countOffset = (doc.nodeOrder.length % 5) * 18;
        const rawX = center.x - def.defaultSize.width / 2 + countOffset;
        const rawY = center.y - def.defaultSize.height / 2 + countOffset;
        const x = doc.canvas.snapToGrid ? snapToGridValue(rawX, doc.canvas.gridSize) : rawX;
        const y = doc.canvas.snapToGrid ? snapToGridValue(rawY, doc.canvas.gridSize) : rawY;
        const node = createShapeNode({
            shapeType: def.id,
            x,
            y,
            width: def.defaultSize.width,
            height: def.defaultSize.height,
            label: def.defaultLabel,
            style: {
                ...(def.defaultFill ? { fill: def.defaultFill } : {}),
                ...(def.defaultStroke ? { stroke: def.defaultStroke } : {}),
                ...(def.defaultAccent ? { accentColor: def.defaultAccent } : {}),
            },
        });
        pushHistorySnapshot(diagramId, doc);
        onCommitDocument(
            {
                ...doc,
                nodes: { ...doc.nodes, [node.id]: node },
                nodeOrder: [...doc.nodeOrder, node.id],
            },
            false
        );
        setSelectedNodes([node.id]);
        if (typeof window !== "undefined" && window.innerWidth < 1024) {
            onCollapsedChange(true);
        }
    };

    const insertTextObject = () => {
        const center = getVisibleCanvasCenterWorld(doc);
        const rawX = center.x - 80;
        const rawY = center.y - 20;
        const node = createTextNode({
            x: doc.canvas.snapToGrid ? snapToGridValue(rawX, doc.canvas.gridSize) : rawX,
            y: doc.canvas.snapToGrid ? snapToGridValue(rawY, doc.canvas.gridSize) : rawY,
        });
        pushHistorySnapshot(diagramId, doc);
        onCommitDocument(
            {
                ...doc,
                nodes: { ...doc.nodes, [node.id]: node },
                nodeOrder: [...doc.nodeOrder, node.id],
            },
            false
        );
        setSelectedNodes([node.id]);
        setEditingNodeId(node.id);
        if (typeof window !== "undefined" && window.innerWidth < 1024) {
            onCollapsedChange(true);
        }
    };

    const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        try {
            const snapshot =
                useDiagramStore.getState().diagrams.find((d) => d.id === diagramId)?.visual ?? doc;
            const asset = await ingestImageFileAsAsset(file, snapshot.assets);
            const latest =
                useDiagramStore.getState().diagrams.find((d) => d.id === diagramId)?.visual ?? doc;
            const scale = Math.min(1, 320 / asset.naturalWidth);
            const w = Math.max(60, Math.round(asset.naturalWidth * scale));
            const h = Math.max(40, Math.round(asset.naturalHeight * scale));
            const center = getVisibleCanvasCenterWorld(latest);
            const node = createImageNode({
                assetId: asset.id,
                name: asset.name,
                x: Math.round(center.x - w / 2),
                y: Math.round(center.y - h / 2),
                width: w,
                height: h,
            });
            pushHistorySnapshot(diagramId, latest);
            onCommitDocument(
                {
                    ...latest,
                    assets: { ...latest.assets, [asset.id]: asset },
                    nodes: { ...latest.nodes, [node.id]: node },
                    nodeOrder: [...latest.nodeOrder, node.id],
                },
                false
            );
            setSelectedNodes([node.id]);
            if (typeof window !== "undefined" && window.innerWidth < 1024) {
                onCollapsedChange(true);
            }
        } catch (err) {
            toast({
                variant: "error",
                message: err instanceof Error ? err.message : "Could not load image.",
            });
        }
    };

    if (collapsed) {
        return (
            <div className="flex h-full w-9 shrink-0 flex-col items-center border-r border-black/6 bg-[var(--surface)] py-3 dark:border-white/8">
                <button
                    type="button"
                    onClick={() => {
                        if (typeof window !== "undefined" && window.innerWidth < 1024) {
                            setInspectorOpen(false);
                        }
                        onCollapsedChange(false);
                    }}
                    title="Show shape library"
                    aria-label="Show shape library"
                    className="flex flex-col items-center gap-1.5 text-[#141414]/60 hover:text-[#1856FF] dark:text-white/60 dark:hover:text-[#7ab0ff]"
                >
                    <Shapes className="size-4" />
                    <ChevronRight className="size-3" />
                </button>
            </div>
        );
    }

    return (
        <aside
            data-lenis-prevent
            aria-label="Shape library"
            className={cn(
                "flex h-full w-64 shrink-0 flex-col overflow-hidden border-r border-black/6",
                "bg-[var(--surface)]",
                "max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-40 max-lg:shadow-2xl",
                "dark:border-white/8"
            )}
        >
            <div className="flex shrink-0 items-center justify-between border-b border-black/6 px-3 py-2.5 dark:border-white/8">
                <div className="flex items-center gap-1.5">
                    <Shapes className="size-3.5 text-[#1856FF] dark:text-[#7ab0ff]" />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#141414]/70 dark:text-white/75">
                        Shapes ({SHAPE_LIST.length})
                    </span>
                </div>
                <button
                    type="button"
                    onClick={() => onCollapsedChange(true)}
                    aria-label="Collapse shape library"
                    className="rounded-md p-1 text-[#141414]/45 hover:bg-black/5 dark:text-white/45 dark:hover:bg-white/6"
                >
                    <ChevronDown className="size-3.5 rotate-90" />
                </button>
            </div>

            {/* Quick text & image objects */}
            <div className="grid shrink-0 grid-cols-2 gap-1.5 border-b border-black/6 p-2.5 dark:border-white/8">
                <button
                    type="button"
                    onClick={insertTextObject}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-black/8 bg-black/[0.02] px-2.5 py-1.5 text-xs font-medium text-[#141414]/80 transition-colors hover:border-[#1856FF]/35 hover:bg-[#1856FF]/8 hover:text-[#1856FF] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/80"
                >
                    <Type className="size-3.5" />
                    Text
                </button>
                <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-black/8 bg-black/[0.02] px-2.5 py-1.5 text-xs font-medium text-[#141414]/80 transition-colors hover:border-[#1856FF]/35 hover:bg-[#1856FF]/8 hover:text-[#1856FF] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/80"
                >
                    <ImagePlus className="size-3.5" />
                    Image
                </button>
                <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadImage}
                    tabIndex={-1}
                    aria-label="Upload image to canvas"
                    className="sr-only"
                />
            </div>

            {/* Search & Category Pills */}
            <div className="shrink-0 space-y-2 border-b border-black/6 p-2.5 dark:border-white/8">
                <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#141414]/45 dark:text-white/45" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search shapes (k8s, db, api...)"
                        aria-label="Search shapes"
                        className="w-full rounded-lg border border-black/10 bg-black/[0.02] py-1.5 pl-8 pr-7 text-xs text-[#141414] outline-none focus:border-[#1856FF] dark:border-white/10 dark:bg-white/[0.04] dark:text-white"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery("")}
                            aria-label="Clear search"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-[#141414]/55 hover:text-[#141414] dark:text-white/55 dark:hover:text-white"
                        >
                            <X className="size-3" />
                        </button>
                    )}
                </div>

                <div className="flex flex-wrap gap-1">
                    <button
                        type="button"
                        aria-pressed={activeCategory === "all"}
                        onClick={() => setActiveCategory("all")}
                        className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors",
                            activeCategory === "all"
                                ? "bg-[#1856FF] text-white"
                                : "bg-black/[0.04] text-[#141414]/70 hover:bg-black/[0.08] dark:bg-white/[0.06] dark:text-white/70"
                        )}
                    >
                        All
                    </button>
                    {SHAPE_CATEGORIES_ORDER.map((cat) => {
                        const meta = SHAPE_CATEGORY_META[cat];
                        const active = activeCategory === cat;
                        return (
                            <button
                                key={cat}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setActiveCategory(cat)}
                                className={cn(
                                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors",
                                    active
                                        ? "bg-[#141414] text-white dark:bg-white dark:text-[#141414]"
                                        : "bg-black/[0.04] text-[#141414]/70 hover:bg-black/[0.08] dark:bg-white/[0.06] dark:text-white/70"
                                )}
                            >
                                <span
                                    className="size-1.5 rounded-full"
                                    style={{ backgroundColor: meta.color }}
                                    aria-hidden
                                />
                                {meta.shortLabel}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Scrollable shape categories */}
            <div className="flex-1 overflow-y-auto p-2 space-y-2">
                {filteredShapes.length === 0 ? (
                    <p className="px-3 py-8 text-center text-xs text-[#141414]/45 dark:text-white/40">
                        No shapes match &ldquo;{searchQuery}&rdquo;.
                    </p>
                ) : (
                    SHAPE_CATEGORIES_ORDER.map((cat) => {
                        const items = grouped.get(cat) ?? [];
                        if (items.length === 0) return null;
                        const meta = SHAPE_CATEGORY_META[cat];
                        const isOpen = searchQuery.trim().length > 0 || openCategories[cat];

                        return (
                            <div key={cat} className="rounded-xl border border-black/6 dark:border-white/8">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setOpenCategories((prev) => ({
                                            ...prev,
                                            [cat]: !prev[cat],
                                        }))
                                    }
                                    aria-expanded={isOpen}
                                    className="flex w-full items-center justify-between px-2.5 py-2 text-left"
                                >
                                    <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#141414]/80 dark:text-white/80">
                                        <span
                                            className="size-1.5 rounded-full"
                                            style={{ backgroundColor: meta.color }}
                                        />
                                        {meta.label}
                                    </span>
                                    <span className="flex items-center gap-1 text-[10px] text-[#141414]/40 dark:text-white/40">
                                        {items.length}
                                        {isOpen ? (
                                            <ChevronDown className="size-3" />
                                        ) : (
                                            <ChevronRight className="size-3" />
                                        )}
                                    </span>
                                </button>
                                {isOpen && (
                                    <div className="grid grid-cols-2 gap-1.5 px-2 pb-2">
                                        {items.map((def) => (
                                            <button
                                                key={def.id}
                                                type="button"
                                                draggable
                                                onDragStart={(e) => {
                                                    e.dataTransfer.setData(
                                                        "application/x-qpx-shape",
                                                        def.id
                                                    );
                                                    e.dataTransfer.effectAllowed = "copy";
                                                }}
                                                onClick={() => insertShapeAtCenter(def.id)}
                                                title={`${def.name} — ${def.description}`}
                                                className={cn(
                                                    "flex flex-col items-center gap-1 rounded-lg border border-black/6 bg-black/[0.015] p-2 text-center transition-colors",
                                                    "hover:border-[#1856FF]/35 hover:bg-[#1856FF]/6 active:scale-[0.98]",
                                                    "dark:border-white/8 dark:bg-white/[0.025] dark:hover:bg-[#1856FF]/12"
                                                )}
                                            >
                                                <ShapeThumb def={def} />
                                                <span className="line-clamp-1 w-full text-[10px] font-medium text-[#141414]/75 dark:text-white/75">
                                                    {def.name}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>
        </aside>
    );
}
