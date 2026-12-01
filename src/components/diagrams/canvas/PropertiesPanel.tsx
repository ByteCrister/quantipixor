"use client";

import React from "react";
import {
    Crop,
    RotateCcw,
    ArrowLeftRight,
    Lock,
    Unlock,
    Copy,
    Trash2,
} from "lucide-react";
import type {
    ArrowMarkerType,
    ConnectorRouteType,
    ConnectorStrokeStyle,
    DiagramConnector,
    DiagramNode,
    FontWeightValue,
    NodeStyle,
    NodeTextConfig,
    StrokeStyle,
    TextAlign,
    VerticalAlign,
    VisualDiagramDocument,
} from "@/types/diagram.types";
import { useVisualEditorStore } from "@/store/visualEditorStore";
import {
    deleteSelectionFromDocument,
    duplicateNodesInDocument,
    reorderNodesInDocument,
    toggleLockOnSelection,
} from "@/lib/diagrams/operations";
import { DEFAULT_FONT_FAMILY, MONO_FONT_FAMILY } from "@/lib/diagrams/documentFactory";
import { cn } from "@/lib/utils";

interface PropertiesPanelProps {
    diagramId: string;
    doc: VisualDiagramDocument;
    onCommitDocument: (nextDoc: VisualDiagramDocument, pushHistory?: boolean) => void;
}

const COLOR_SWATCHES = [
    "#ffffff",
    "#f8fafc",
    "#eef2ff",
    "#ecfdf5",
    "#fef3c7",
    "#fee2e2",
    "#1856ff",
    "#7c3aed",
    "#07ca6b",
    "#f59e0b",
    "#ea2143",
    "#0f172a",
    "#475569",
    "#cbd5e1",
];

const FONT_FAMILIES = [
    { label: "Plus Jakarta Sans", value: DEFAULT_FONT_FAMILY },
    { label: "Inter / System Sans", value: "Inter, system-ui, sans-serif" },
    { label: "JetBrains Mono", value: MONO_FONT_FAMILY },
    { label: "Georgia Serif", value: "Georgia, serif" },
];

const ARROW_OPTIONS: { value: ArrowMarkerType; label: string }[] = [
    { value: "none", label: "None" },
    { value: "arrow", label: "Solid Arrow" },
    { value: "arrow-open", label: "Open Arrow" },
    { value: "diamond-filled", label: "Solid Diamond" },
    { value: "diamond", label: "Hollow Diamond" },
    { value: "circle", label: "Dot / Circle" },
    { value: "bar", label: "Perpendicular Bar" },
];

export function PropertiesPanel({
    diagramId,
    doc,
    onCommitDocument,
}: PropertiesPanelProps) {
    const inspectorOpen = useVisualEditorStore((s) => s.inspectorOpen);
    const selectedNodeIds = useVisualEditorStore((s) => s.selectedNodeIds);
    const selectedConnectorIds = useVisualEditorStore((s) => s.selectedConnectorIds);
    const pushHistorySnapshot = useVisualEditorStore((s) => s.pushHistorySnapshot);
    const setSelection = useVisualEditorStore((s) => s.setSelection);
    const clearSelection = useVisualEditorStore((s) => s.clearSelection);
    const setCropNodeId = useVisualEditorStore((s) => s.setCropNodeId);

    if (!inspectorOpen) return null;

    const selectedNodes = selectedNodeIds
        .map((id) => doc.nodes[id])
        .filter((n): n is DiagramNode => !!n);
    const selectedConns = selectedConnectorIds
        .map((id) => doc.connectors[id])
        .filter((c): c is DiagramConnector => !!c);

    const mutateNodes = (
        updater: (node: DiagramNode) => DiagramNode,
        pushHistory = true
    ) => {
        if (pushHistory) pushHistorySnapshot(diagramId, doc);
        const nextNodes = { ...doc.nodes };
        for (const n of selectedNodes) {
            nextNodes[n.id] = updater(n);
        }
        onCommitDocument({ ...doc, nodes: nextNodes }, false);
    };

    const patchNodeStyle = (patch: Partial<NodeStyle>) => {
        mutateNodes((n) => ({ ...n, style: { ...n.style, ...patch } }));
    };

    const patchNodeText = (patch: Partial<NodeTextConfig>) => {
        mutateNodes((n) =>
            n.text ? { ...n, text: { ...n.text, ...patch } } : n
        );
    };

    const mutateConnectors = (updater: (c: DiagramConnector) => DiagramConnector) => {
        pushHistorySnapshot(diagramId, doc);
        const nextConns = { ...doc.connectors };
        for (const c of selectedConns) {
            nextConns[c.id] = updater(c);
        }
        onCommitDocument({ ...doc, connectors: nextConns }, false);
    };

    const primaryNode = selectedNodes[0];
    const primaryConn = selectedConns[0];

    return (
        <aside
            data-lenis-prevent
            aria-label="Object properties"
            className={cn(
                "flex h-full w-68 shrink-0 flex-col overflow-y-auto border-l border-black/6 p-3",
                "bg-[color-mix(in_srgb,var(--surface)_95%,transparent)] backdrop-blur-xl",
                "max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-30 max-lg:shadow-2xl",
                "dark:border-white/8"
            )}
        >
            {selectedNodes.length === 0 && selectedConns.length === 0 && (
                <div className="space-y-4">
                    <div>
                        <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#141414]/60 dark:text-white/60">
                            Canvas Settings
                        </h3>
                        <p className="mt-0.5 text-[11px] text-[#141414]/45 dark:text-white/40">
                            {doc.nodeOrder.length} objects · {doc.connectorOrder.length} connectors
                        </p>
                    </div>

                    <Section title="Background">
                        <ColorGrid
                            value={doc.canvas.backgroundColor}
                            onChange={(color) => {
                                pushHistorySnapshot(diagramId, doc);
                                onCommitDocument(
                                    {
                                        ...doc,
                                        canvas: {
                                            ...doc.canvas,
                                            backgroundColor: color,
                                            transparentBackground: false,
                                        },
                                    },
                                    false
                                );
                            }}
                        />
                        <label className="mt-2 flex items-center gap-2 text-xs text-[#141414]/75 dark:text-white/75">
                            <input
                                type="checkbox"
                                checked={!!doc.canvas.transparentBackground}
                                onChange={(e) =>
                                    onCommitDocument(
                                        {
                                            ...doc,
                                            canvas: {
                                                ...doc.canvas,
                                                transparentBackground: e.target.checked,
                                            },
                                        },
                                        false
                                    )
                                }
                                className="accent-[#1856FF]"
                            />
                            Transparent canvas
                        </label>
                    </Section>

                    <Section title="Grid & Snapping">
                        <label className="flex items-center justify-between text-xs text-[#141414]/75 dark:text-white/75">
                            <span>Show grid</span>
                            <input
                                type="checkbox"
                                checked={doc.canvas.showGrid}
                                onChange={(e) =>
                                    onCommitDocument(
                                        {
                                            ...doc,
                                            canvas: { ...doc.canvas, showGrid: e.target.checked },
                                        },
                                        false
                                    )
                                }
                                className="accent-[#1856FF]"
                            />
                        </label>
                        <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="text-xs text-[#141414]/70 dark:text-white/70">
                                Style
                            </span>
                            <div className="flex rounded-md border border-black/10 p-0.5 dark:border-white/10">
                                {(["dots", "lines"] as const).map((gs) => (
                                    <button
                                        key={gs}
                                        type="button"
                                        onClick={() =>
                                            onCommitDocument(
                                                {
                                                    ...doc,
                                                    canvas: { ...doc.canvas, gridStyle: gs },
                                                },
                                                false
                                            )
                                        }
                                        className={cn(
                                            "rounded px-2 py-0.5 text-[11px] capitalize",
                                            doc.canvas.gridStyle === gs
                                                ? "bg-[#1856FF] text-white"
                                                : "text-[#141414]/60 dark:text-white/60"
                                        )}
                                    >
                                        {gs}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="text-xs text-[#141414]/70 dark:text-white/70">
                                Grid size
                            </span>
                            <select
                                value={doc.canvas.gridSize}
                                onChange={(e) =>
                                    onCommitDocument(
                                        {
                                            ...doc,
                                            canvas: {
                                                ...doc.canvas,
                                                gridSize: Number(e.target.value),
                                            },
                                        },
                                        false
                                    )
                                }
                                className="rounded-md border border-black/10 bg-transparent px-2 py-1 text-xs dark:border-white/15"
                            >
                                {[10, 16, 20, 24, 32, 40].map((s) => (
                                    <option key={s} value={s} className="bg-[var(--surface)]">
                                        {s} px
                                    </option>
                                ))}
                            </select>
                        </div>
                        <label className="mt-2 flex items-center justify-between text-xs text-[#141414]/75 dark:text-white/75">
                            <span>Snap to grid</span>
                            <input
                                type="checkbox"
                                checked={doc.canvas.snapToGrid}
                                onChange={(e) =>
                                    onCommitDocument(
                                        {
                                            ...doc,
                                            canvas: { ...doc.canvas, snapToGrid: e.target.checked },
                                        },
                                        false
                                    )
                                }
                                className="accent-[#1856FF]"
                            />
                        </label>
                        <label className="mt-2 flex items-center justify-between text-xs text-[#141414]/75 dark:text-white/75">
                            <span>Smart guides</span>
                            <input
                                type="checkbox"
                                checked={doc.canvas.snapToGuides}
                                onChange={(e) =>
                                    onCommitDocument(
                                        {
                                            ...doc,
                                            canvas: {
                                                ...doc.canvas,
                                                snapToGuides: e.target.checked,
                                            },
                                        },
                                        false
                                    )
                                }
                                className="accent-[#1856FF]"
                            />
                        </label>
                    </Section>
                </div>
            )}

            {primaryNode && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#141414]/65 dark:text-white/65">
                                {selectedNodes.length > 1
                                    ? `${selectedNodes.length} Selected`
                                    : primaryNode.kind === "image"
                                      ? "Image"
                                      : primaryNode.kind === "text"
                                        ? "Text Box"
                                        : "Shape"}
                            </h3>
                        </div>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => {
                                    pushHistorySnapshot(diagramId, doc);
                                    onCommitDocument(
                                        toggleLockOnSelection(doc, selectedNodeIds, []),
                                        false
                                    );
                                }}
                                title={primaryNode.locked ? "Unlock" : "Lock"}
                                className="rounded-md p-1 text-[#141414]/55 hover:bg-black/5 dark:text-white/55"
                            >
                                {primaryNode.locked ? (
                                    <Lock className="size-3.5 text-amber-500" />
                                ) : (
                                    <Unlock className="size-3.5" />
                                )}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    pushHistorySnapshot(diagramId, doc);
                                    const res = duplicateNodesInDocument(doc, selectedNodeIds);
                                    onCommitDocument(res.doc, false);
                                    setSelection(res.newNodeIds, res.newConnectorIds);
                                }}
                                title="Duplicate"
                                className="rounded-md p-1 text-[#141414]/55 hover:bg-black/5 dark:text-white/55"
                            >
                                <Copy className="size-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    pushHistorySnapshot(diagramId, doc);
                                    onCommitDocument(
                                        deleteSelectionFromDocument(doc, selectedNodeIds, []),
                                        false
                                    );
                                    clearSelection();
                                }}
                                title="Delete"
                                className="rounded-md p-1 text-[#EA2143]/80 hover:bg-[#EA2143]/10"
                            >
                                <Trash2 className="size-3.5" />
                            </button>
                        </div>
                    </div>

                    {selectedNodes.length === 1 && (
                        <Section title="Layout">
                            <div className="grid grid-cols-2 gap-2">
                                <NumberField
                                    label="X"
                                    value={primaryNode.x}
                                    onChange={(v) => mutateNodes((n) => ({ ...n, x: v }))}
                                />
                                <NumberField
                                    label="Y"
                                    value={primaryNode.y}
                                    onChange={(v) => mutateNodes((n) => ({ ...n, y: v }))}
                                />
                                <NumberField
                                    label="W"
                                    min={24}
                                    value={primaryNode.width}
                                    onChange={(v) =>
                                        mutateNodes((n) => {
                                            const ratio = n.width / Math.max(1, n.height);
                                            const locked =
                                                n.kind === "image" && n.lockAspectRatio;
                                            return {
                                                ...n,
                                                width: Math.max(24, v),
                                                height: locked
                                                    ? Math.max(24, Math.round(v / ratio))
                                                    : n.height,
                                            };
                                        })
                                    }
                                />
                                <NumberField
                                    label="H"
                                    min={24}
                                    value={primaryNode.height}
                                    onChange={(v) =>
                                        mutateNodes((n) => {
                                            const ratio = n.width / Math.max(1, n.height);
                                            const locked =
                                                n.kind === "image" && n.lockAspectRatio;
                                            return {
                                                ...n,
                                                height: Math.max(24, v),
                                                width: locked
                                                    ? Math.max(24, Math.round(v * ratio))
                                                    : n.width,
                                            };
                                        })
                                    }
                                />
                            </div>
                            <div className="mt-2 grid grid-cols-2 gap-2">
                                <NumberField
                                    label="Rot °"
                                    value={primaryNode.rotation}
                                    onChange={(v) =>
                                        mutateNodes((n) => ({
                                            ...n,
                                            rotation: ((v % 360) + 360) % 360,
                                        }))
                                    }
                                />
                                <div>
                                    <span className="mb-1 block text-[10px] text-[#141414]/50 dark:text-white/45">
                                        Opacity ({Math.round(primaryNode.opacity * 100)}%)
                                    </span>
                                    <input
                                        type="range"
                                        min={0.1}
                                        max={1}
                                        step={0.05}
                                        value={primaryNode.opacity}
                                        onChange={(e) =>
                                            mutateNodes((n) => ({
                                                ...n,
                                                opacity: Number(e.target.value),
                                            }))
                                        }
                                        className="w-full accent-[#1856FF]"
                                    />
                                </div>
                            </div>
                        </Section>
                    )}

                    {primaryNode.kind === "image" && selectedNodes.length === 1 && (
                        <Section title="Image">
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setCropNodeId(primaryNode.id)}
                                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#1856FF]/30 bg-[#1856FF]/8 px-2.5 py-1.5 text-xs font-semibold text-[#1856FF] hover:bg-[#1856FF]/15 dark:text-[#7ab0ff]"
                                >
                                    <Crop className="size-3.5" />
                                    Crop Image
                                </button>
                                {primaryNode.crop && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            mutateNodes((n) =>
                                                n.kind === "image"
                                                    ? { ...n, crop: undefined }
                                                    : n
                                            )
                                        }
                                        title="Reset crop"
                                        className="rounded-lg border border-black/10 p-1.5 text-[#141414]/60 hover:bg-black/5 dark:border-white/15 dark:text-white/60"
                                    >
                                        <RotateCcw className="size-3.5" />
                                    </button>
                                )}
                            </div>
                            <label className="mt-2 flex items-center justify-between text-xs text-[#141414]/75 dark:text-white/75">
                                <span>Lock aspect ratio</span>
                                <input
                                    type="checkbox"
                                    checked={primaryNode.lockAspectRatio}
                                    onChange={(e) =>
                                        mutateNodes((n) =>
                                            n.kind === "image"
                                                ? { ...n, lockAspectRatio: e.target.checked }
                                                : n
                                        )
                                    }
                                    className="accent-[#1856FF]"
                                />
                            </label>
                            <div className="mt-2 flex items-center justify-between gap-2">
                                <span className="text-xs text-[#141414]/70 dark:text-white/70">
                                    Fit mode
                                </span>
                                <select
                                    value={primaryNode.fit}
                                    onChange={(e) =>
                                        mutateNodes((n) =>
                                            n.kind === "image"
                                                ? {
                                                      ...n,
                                                      fit: e.target.value as "contain" | "cover" | "fill",
                                                  }
                                                : n
                                        )
                                    }
                                    className="rounded-md border border-black/10 bg-transparent px-2 py-1 text-xs dark:border-white/15"
                                >
                                    <option value="contain" className="bg-[var(--surface)]">Contain</option>
                                    <option value="cover" className="bg-[var(--surface)]">Cover</option>
                                    <option value="fill" className="bg-[var(--surface)]">Stretch</option>
                                </select>
                            </div>
                            <div className="mt-2">
                                <span className="mb-1 block text-[10px] text-[#141414]/50 dark:text-white/45">
                                    Corner radius ({primaryNode.borderRadius}px)
                                </span>
                                <input
                                    type="range"
                                    min={0}
                                    max={48}
                                    value={primaryNode.borderRadius}
                                    onChange={(e) =>
                                        mutateNodes((n) =>
                                            n.kind === "image"
                                                ? { ...n, borderRadius: Number(e.target.value) }
                                                : n
                                        )
                                    }
                                    className="w-full accent-[#1856FF]"
                                />
                            </div>
                        </Section>
                    )}

                    <Section title="Style">
                        {primaryNode.kind !== "image" && (
                            <>
                                <div>
                                    <span className="mb-1 block text-[10px] font-semibold text-[#141414]/55 dark:text-white/55">
                                        Fill Color
                                    </span>
                                    <ColorGrid
                                        value={primaryNode.style.fill}
                                        onChange={(fill) =>
                                            patchNodeStyle({ fill, fillOpacity: 1 })
                                        }
                                    />
                                    {primaryNode.kind === "text" && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                patchNodeStyle({
                                                    fill: "transparent",
                                                    fillOpacity: 0,
                                                })
                                            }
                                            className="mt-1.5 text-[10px] font-medium text-[#1856FF] hover:underline dark:text-[#7ab0ff]"
                                        >
                                            Transparent fill
                                        </button>
                                    )}
                                </div>

                                <div className="mt-2.5">
                                    <span className="mb-1 block text-[10px] font-semibold text-[#141414]/55 dark:text-white/55">
                                        Accent Color
                                    </span>
                                    <ColorGrid
                                        value={primaryNode.style.accentColor ?? "#1856ff"}
                                        onChange={(accentColor) => patchNodeStyle({ accentColor })}
                                    />
                                </div>
                            </>
                        )}

                        <div className="mt-2.5">
                            <span className="mb-1 block text-[10px] font-semibold text-[#141414]/55 dark:text-white/55">
                                Border Color
                            </span>
                            <ColorGrid
                                value={primaryNode.style.stroke}
                                onChange={(stroke) =>
                                    patchNodeStyle({
                                        stroke,
                                        strokeStyle:
                                            primaryNode.style.strokeStyle === "none"
                                                ? "solid"
                                                : primaryNode.style.strokeStyle,
                                        strokeWidth:
                                            primaryNode.style.strokeWidth || 1.75,
                                    })
                                }
                            />
                        </div>

                        <div className="mt-2.5 grid grid-cols-2 gap-2">
                            <div>
                                <span className="mb-1 block text-[10px] text-[#141414]/50 dark:text-white/45">
                                    Border Style
                                </span>
                                <select
                                    value={primaryNode.style.strokeStyle}
                                    onChange={(e) =>
                                        patchNodeStyle({
                                            strokeStyle: e.target.value as StrokeStyle,
                                        })
                                    }
                                    className="w-full rounded-md border border-black/10 bg-transparent px-2 py-1 text-xs dark:border-white/15"
                                >
                                    <option value="solid" className="bg-[var(--surface)]">Solid</option>
                                    <option value="dashed" className="bg-[var(--surface)]">Dashed</option>
                                    <option value="dotted" className="bg-[var(--surface)]">Dotted</option>
                                    <option value="none" className="bg-[var(--surface)]">None</option>
                                </select>
                            </div>
                            <NumberField
                                label="Border px"
                                min={0}
                                max={16}
                                value={primaryNode.style.strokeWidth}
                                onChange={(v) => patchNodeStyle({ strokeWidth: v })}
                            />
                        </div>

                        {primaryNode.kind === "shape" && (
                            <div className="mt-2 flex items-center justify-between gap-2">
                                <label className="flex items-center gap-1.5 text-xs text-[#141414]/75 dark:text-white/75">
                                    <input
                                        type="checkbox"
                                        checked={!!primaryNode.style.shadow}
                                        onChange={(e) =>
                                            patchNodeStyle({ shadow: e.target.checked })
                                        }
                                        className="accent-[#1856FF]"
                                    />
                                    Drop shadow
                                </label>
                                <NumberField
                                    label="Radius"
                                    min={0}
                                    max={60}
                                    value={primaryNode.style.cornerRadius ?? 10}
                                    onChange={(v) => patchNodeStyle({ cornerRadius: v })}
                                />
                            </div>
                        )}
                    </Section>

                    {primaryNode.text && (
                        <Section title="Text & Typography">
                            <textarea
                                rows={2}
                                value={primaryNode.text.content}
                                onChange={(e) => patchNodeText({ content: e.target.value })}
                                placeholder="Label text..."
                                aria-label="Node text content"
                                className="w-full resize-y rounded-lg border border-black/10 bg-black/[0.02] p-2 text-xs text-[#141414] outline-none focus:border-[#1856FF] dark:border-white/15 dark:bg-white/[0.04] dark:text-white"
                            />
                            <div className="mt-2 grid grid-cols-2 gap-2">
                                <select
                                    value={primaryNode.text.fontFamily}
                                    onChange={(e) => patchNodeText({ fontFamily: e.target.value })}
                                    aria-label="Font family"
                                    className="col-span-2 rounded-md border border-black/10 bg-transparent px-2 py-1 text-xs dark:border-white/15"
                                >
                                    {FONT_FAMILIES.map((f) => (
                                        <option key={f.value} value={f.value} className="bg-[var(--surface)]">
                                            {f.label}
                                        </option>
                                    ))}
                                </select>
                                <NumberField
                                    label="Size"
                                    min={8}
                                    max={96}
                                    value={primaryNode.text.fontSize}
                                    onChange={(v) => patchNodeText({ fontSize: v })}
                                />
                                <div>
                                    <span className="mb-1 block text-[10px] text-[#141414]/50 dark:text-white/45">
                                        Weight
                                    </span>
                                    <select
                                        value={primaryNode.text.fontWeight}
                                        onChange={(e) =>
                                            patchNodeText({
                                                fontWeight: Number(e.target.value) as FontWeightValue,
                                            })
                                        }
                                        className="w-full rounded-md border border-black/10 bg-transparent px-2 py-1 text-xs dark:border-white/15"
                                    >
                                        <option value={400} className="bg-[var(--surface)]">Regular</option>
                                        <option value={500} className="bg-[var(--surface)]">Medium</option>
                                        <option value={600} className="bg-[var(--surface)]">Semibold</option>
                                        <option value={700} className="bg-[var(--surface)]">Bold</option>
                                    </select>
                                </div>
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-1">
                                <div className="flex rounded-md border border-black/10 p-0.5 dark:border-white/10">
                                    {(["left", "center", "right"] as TextAlign[]).map((a) => (
                                        <button
                                            key={a}
                                            type="button"
                                            onClick={() => patchNodeText({ align: a })}
                                            className={cn(
                                                "rounded px-1.5 py-0.5 text-[10px] capitalize",
                                                primaryNode.text?.align === a
                                                    ? "bg-[#1856FF] text-white"
                                                    : "text-[#141414]/60 dark:text-white/60"
                                            )}
                                        >
                                            {a[0].toUpperCase()}
                                        </button>
                                    ))}
                                </div>
                                <div className="flex rounded-md border border-black/10 p-0.5 dark:border-white/10">
                                    {(["top", "middle", "bottom"] as VerticalAlign[]).map((va) => (
                                        <button
                                            key={va}
                                            type="button"
                                            onClick={() => patchNodeText({ verticalAlign: va })}
                                            className={cn(
                                                "rounded px-1.5 py-0.5 text-[10px] capitalize",
                                                primaryNode.text?.verticalAlign === va
                                                    ? "bg-[#1856FF] text-white"
                                                    : "text-[#141414]/60 dark:text-white/60"
                                            )}
                                        >
                                            {va[0].toUpperCase()}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="mt-2">
                                <span className="mb-1 block text-[10px] font-semibold text-[#141414]/55 dark:text-white/55">
                                    Text Color
                                </span>
                                <ColorGrid
                                    value={primaryNode.text.color}
                                    onChange={(color) => patchNodeText({ color })}
                                />
                            </div>
                        </Section>
                    )}

                    <Section title="Layer Order">
                        <div className="grid grid-cols-2 gap-1.5">
                            {(
                                [
                                    ["front", "Bring Front"],
                                    ["forward", "Forward"],
                                    ["backward", "Backward"],
                                    ["back", "Send Back"],
                                ] as const
                            ).map(([action, label]) => (
                                <button
                                    key={action}
                                    type="button"
                                    onClick={() => {
                                        pushHistorySnapshot(diagramId, doc);
                                        onCommitDocument(
                                            reorderNodesInDocument(doc, selectedNodeIds, action),
                                            false
                                        );
                                    }}
                                    className="rounded-lg border border-black/8 bg-black/[0.02] px-2 py-1 text-[11px] font-medium text-[#141414]/75 hover:border-[#1856FF]/35 hover:text-[#1856FF] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/75"
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </Section>
                </div>
            )}

            {primaryConn && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#141414]/65 dark:text-white/65">
                            Connector
                        </h3>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() =>
                                    mutateConnectors((c) => ({
                                        ...c,
                                        source: c.target,
                                        target: c.source,
                                        startMarker: c.endMarker,
                                        endMarker: c.startMarker,
                                    }))
                                }
                                title="Reverse connector direction"
                                className="rounded-md p-1 text-[#141414]/55 hover:bg-black/5 dark:text-white/55"
                            >
                                <ArrowLeftRight className="size-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    pushHistorySnapshot(diagramId, doc);
                                    onCommitDocument(
                                        deleteSelectionFromDocument(doc, [], selectedConnectorIds),
                                        false
                                    );
                                    clearSelection();
                                }}
                                title="Delete connector"
                                className="rounded-md p-1 text-[#EA2143]/80 hover:bg-[#EA2143]/10"
                            >
                                <Trash2 className="size-3.5" />
                            </button>
                        </div>
                    </div>

                    <Section title="Routing">
                        <div className="grid grid-cols-2 gap-1.5">
                            {(["straight", "orthogonal", "curved", "polyline"] as ConnectorRouteType[]).map(
                                (rt) => (
                                    <button
                                        key={rt}
                                        type="button"
                                        onClick={() =>
                                            mutateConnectors((c) => ({ ...c, routeType: rt }))
                                        }
                                        className={cn(
                                            "rounded-lg border px-2 py-1 text-xs font-medium capitalize",
                                            primaryConn.routeType === rt
                                                ? "border-[#1856FF] bg-[#1856FF]/12 text-[#1856FF] dark:text-[#7ab0ff]"
                                                : "border-black/10 text-[#141414]/70 dark:border-white/10 dark:text-white/70"
                                        )}
                                    >
                                        {rt}
                                    </button>
                                )
                            )}
                        </div>
                    </Section>

                    <Section title="Arrowheads">
                        <div className="space-y-2">
                            <div>
                                <span className="mb-1 block text-[10px] text-[#141414]/50 dark:text-white/45">
                                    Start Marker
                                </span>
                                <select
                                    value={primaryConn.startMarker}
                                    onChange={(e) =>
                                        mutateConnectors((c) => ({
                                            ...c,
                                            startMarker: e.target.value as ArrowMarkerType,
                                        }))
                                    }
                                    className="w-full rounded-md border border-black/10 bg-transparent px-2 py-1 text-xs dark:border-white/15"
                                >
                                    {ARROW_OPTIONS.map((o) => (
                                        <option key={o.value} value={o.value} className="bg-[var(--surface)]">
                                            {o.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <span className="mb-1 block text-[10px] text-[#141414]/50 dark:text-white/45">
                                    End Marker
                                </span>
                                <select
                                    value={primaryConn.endMarker}
                                    onChange={(e) =>
                                        mutateConnectors((c) => ({
                                            ...c,
                                            endMarker: e.target.value as ArrowMarkerType,
                                        }))
                                    }
                                    className="w-full rounded-md border border-black/10 bg-transparent px-2 py-1 text-xs dark:border-white/15"
                                >
                                    {ARROW_OPTIONS.map((o) => (
                                        <option key={o.value} value={o.value} className="bg-[var(--surface)]">
                                            {o.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </Section>

                    <Section title="Line Style">
                        <ColorGrid
                            value={primaryConn.style.stroke}
                            onChange={(stroke) =>
                                mutateConnectors((c) => ({
                                    ...c,
                                    style: { ...c.style, stroke },
                                }))
                            }
                        />
                        <div className="mt-2 grid grid-cols-2 gap-2">
                            <div>
                                <span className="mb-1 block text-[10px] text-[#141414]/50 dark:text-white/45">
                                    Dash
                                </span>
                                <select
                                    value={primaryConn.style.strokeStyle}
                                    onChange={(e) =>
                                        mutateConnectors((c) => ({
                                            ...c,
                                            style: {
                                                ...c.style,
                                                strokeStyle: e.target.value as ConnectorStrokeStyle,
                                            },
                                        }))
                                    }
                                    className="w-full rounded-md border border-black/10 bg-transparent px-2 py-1 text-xs dark:border-white/15"
                                >
                                    <option value="solid" className="bg-[var(--surface)]">Solid</option>
                                    <option value="dashed" className="bg-[var(--surface)]">Dashed</option>
                                    <option value="dotted" className="bg-[var(--surface)]">Dotted</option>
                                </select>
                            </div>
                            <NumberField
                                label="Thickness"
                                min={1}
                                max={12}
                                value={primaryConn.style.strokeWidth}
                                onChange={(v) =>
                                    mutateConnectors((c) => ({
                                        ...c,
                                        style: { ...c.style, strokeWidth: v },
                                    }))
                                }
                            />
                        </div>
                    </Section>

                    <Section title="Label">
                        <input
                            type="text"
                            value={primaryConn.label?.content ?? ""}
                            onChange={(e) => {
                                const text = e.target.value;
                                mutateConnectors((c) => ({
                                    ...c,
                                    label: text
                                        ? {
                                              content: text,
                                              position: c.label?.position ?? 0.5,
                                              fontSize: c.label?.fontSize ?? 11,
                                              fontFamily: c.label?.fontFamily ?? DEFAULT_FONT_FAMILY,
                                              fontWeight: c.label?.fontWeight ?? 600,
                                              color: c.label?.color ?? "#334155",
                                              backgroundColor: c.label?.backgroundColor ?? "#ffffff",
                                          }
                                        : undefined,
                                }));
                            }}
                            placeholder="Optional connector label..."
                            className="w-full rounded-lg border border-black/10 bg-black/[0.02] px-2.5 py-1.5 text-xs outline-none focus:border-[#1856FF] dark:border-white/15 dark:bg-white/[0.04]"
                        />
                        {primaryConn.label && (
                            <div className="mt-2">
                                <span className="mb-1 block text-[10px] text-[#141414]/50 dark:text-white/45">
                                    Position ({Math.round(primaryConn.label.position * 100)}%)
                                </span>
                                <input
                                    type="range"
                                    min={0.1}
                                    max={0.9}
                                    step={0.05}
                                    value={primaryConn.label.position}
                                    onChange={(e) =>
                                        mutateConnectors((c) =>
                                            c.label
                                                ? {
                                                      ...c,
                                                      label: {
                                                          ...c.label,
                                                          position: Number(e.target.value),
                                                      },
                                                  }
                                                : c
                                        )
                                    }
                                    className="w-full accent-[#1856FF]"
                                />
                            </div>
                        )}
                    </Section>
                </div>
            )}
        </aside>
    );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div className="border-t border-black/6 pt-3 dark:border-white/8">
            <h4 className="mb-2 text-[10px] font-bold uppercase tracking-widest text-[#141414]/45 dark:text-white/45">
                {title}
            </h4>
            {children}
        </div>
    );
}

function NumberField({
    label,
    value,
    onChange,
    min,
    max,
}: {
    label: string;
    value: number;
    onChange: (val: number) => void;
    min?: number;
    max?: number;
}) {
    return (
        <label className="block">
            <span className="mb-1 block text-[10px] text-[#141414]/50 dark:text-white/45">
                {label}
            </span>
            <input
                type="number"
                value={Math.round(value * 100) / 100}
                min={min}
                max={max}
                onChange={(e) => {
                    const n = parseFloat(e.target.value);
                    if (!Number.isFinite(n)) return;
                    let clamped = n;
                    if (min !== undefined) clamped = Math.max(min, clamped);
                    if (max !== undefined) clamped = Math.min(max, clamped);
                    onChange(clamped);
                }}
                className="w-full rounded-md border border-black/10 bg-black/[0.02] px-2 py-1 font-mono text-xs text-[#141414] outline-none focus:border-[#1856FF] dark:border-white/15 dark:bg-white/[0.04] dark:text-white"
            />
        </label>
    );
}

function ColorGrid({
    value,
    onChange,
}: {
    value: string;
    onChange: (color: string) => void;
}) {
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            {COLOR_SWATCHES.map((swatch) => {
                const active = value.toLowerCase() === swatch.toLowerCase();
                return (
                    <button
                        key={swatch}
                        type="button"
                        onClick={() => onChange(swatch)}
                        aria-label={`Color ${swatch}`}
                        className={cn(
                            "size-5 rounded-md border transition-transform hover:scale-110",
                            active
                                ? "ring-2 ring-[#1856FF] ring-offset-1"
                                : "border-black/15 dark:border-white/20"
                        )}
                        style={{ backgroundColor: swatch }}
                    />
                );
            })}
            <input
                type="color"
                value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#1856ff"}
                onChange={(e) => onChange(e.target.value)}
                aria-label="Custom color"
                className="h-5 w-6 cursor-pointer rounded border border-black/15 bg-transparent p-0"
            />
        </div>
    );
}
