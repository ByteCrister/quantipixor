"use client";

import React, { useRef, useState } from "react";
import {
    Crop,
    RotateCcw,
    ArrowLeftRight,
    Lock,
    Unlock,
    Copy,
    Trash2,
    PanelRightClose,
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
    hasMutableSelection,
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
    const setInspectorOpen = useVisualEditorStore((s) => s.setInspectorOpen);

    const gestureSnapshotRef = useRef<{ doc: VisualDiagramDocument; pushed: boolean } | null>(null);

    if (!inspectorOpen) return null;

    const beginContinuousHistory = () => {
        gestureSnapshotRef.current = { doc, pushed: false };
    };

    const endContinuousHistory = () => {
        gestureSnapshotRef.current = null;
    };

    const selectedNodes = selectedNodeIds
        .map((id) => doc.nodes[id])
        .filter((n): n is DiagramNode => !!n);
    const selectedConns = selectedConnectorIds
        .map((id) => doc.connectors[id])
        .filter((c): c is DiagramConnector => !!c);

    const mutableNodes = selectedNodes.filter((n) => !n.locked);
    const mutableConns = selectedConns.filter((c) => !c.locked);
    const allNodesLocked = selectedNodes.length > 0 && mutableNodes.length === 0;
    const allConnsLocked = selectedConns.length > 0 && mutableConns.length === 0;

    const commitCanvasPatch = (patch: Partial<VisualDiagramDocument["canvas"]>) => {
        pushHistorySnapshot(diagramId, doc);
        onCommitDocument({ ...doc, canvas: { ...doc.canvas, ...patch } }, false);
    };

    const mutateNodes = (
        updater: (node: DiagramNode) => DiagramNode,
        pushMode: "always" | "continuous" | "never" = "always"
    ) => {
        if (mutableNodes.length === 0) return;
        if (pushMode === "always") {
            pushHistorySnapshot(diagramId, doc);
        } else if (pushMode === "continuous") {
            if (gestureSnapshotRef.current) {
                if (!gestureSnapshotRef.current.pushed) {
                    pushHistorySnapshot(diagramId, gestureSnapshotRef.current.doc);
                    gestureSnapshotRef.current.pushed = true;
                }
            } else {
                pushHistorySnapshot(diagramId, doc);
            }
        }
        const nextNodes = { ...doc.nodes };
        for (const n of mutableNodes) {
            nextNodes[n.id] = updater(n);
        }
        onCommitDocument({ ...doc, nodes: nextNodes }, false);
    };

    const patchNodeStyle = (patch: Partial<NodeStyle>) => {
        mutateNodes((n) => ({ ...n, style: { ...n.style, ...patch } }));
    };

    const patchNodeText = (
        patch: Partial<NodeTextConfig>,
        pushMode: "always" | "continuous" = "always"
    ) => {
        mutateNodes(
            (n) => (n.text ? { ...n, text: { ...n.text, ...patch } } : n),
            pushMode
        );
    };

    const mutateConnectors = (
        updater: (c: DiagramConnector) => DiagramConnector,
        pushMode: "always" | "continuous" | "never" = "always"
    ) => {
        if (mutableConns.length === 0) return;
        if (pushMode === "always") {
            pushHistorySnapshot(diagramId, doc);
        } else if (pushMode === "continuous") {
            if (gestureSnapshotRef.current) {
                if (!gestureSnapshotRef.current.pushed) {
                    pushHistorySnapshot(diagramId, gestureSnapshotRef.current.doc);
                    gestureSnapshotRef.current.pushed = true;
                }
            } else {
                pushHistorySnapshot(diagramId, doc);
            }
        }
        const nextConns = { ...doc.connectors };
        for (const c of mutableConns) {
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
                "bg-[var(--surface)]",
                "max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-40 max-lg:shadow-2xl",
                "dark:border-white/8"
            )}
        >
            {selectedNodes.length === 0 && selectedConns.length === 0 && (
                <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                        <div>
                            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#141414]/70 dark:text-white/75">
                                Canvas Settings
                            </h3>
                            <p className="mt-0.5 text-[11px] text-[#141414]/60 dark:text-white/60">
                                {doc.nodeOrder.length} objects · {doc.connectorOrder.length} connectors
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setInspectorOpen(false)}
                            aria-label="Hide properties panel"
                            title="Hide inspector"
                            className="rounded-md p-1 text-[#141414]/60 hover:bg-black/5 dark:text-white/60 dark:hover:bg-white/6"
                        >
                            <PanelRightClose className="size-3.5" />
                        </button>
                    </div>

                    <Section title="Background">
                        <ColorGrid
                            value={doc.canvas.backgroundColor}
                            onChange={(color) =>
                                commitCanvasPatch({
                                    backgroundColor: color,
                                    transparentBackground: false,
                                })
                            }
                        />
                        <label className="mt-2 flex items-center gap-2 text-xs text-[#141414]/80 dark:text-white/80">
                            <input
                                type="checkbox"
                                checked={!!doc.canvas.transparentBackground}
                                onChange={(e) =>
                                    commitCanvasPatch({
                                        transparentBackground: e.target.checked,
                                    })
                                }
                                className="accent-[#1856FF]"
                            />
                            Transparent canvas
                        </label>
                    </Section>

                    <Section title="Grid & Snapping">
                        <label className="flex items-center justify-between text-xs text-[#141414]/80 dark:text-white/80">
                            <span>Show grid</span>
                            <input
                                type="checkbox"
                                checked={doc.canvas.showGrid}
                                onChange={(e) =>
                                    commitCanvasPatch({ showGrid: e.target.checked })
                                }
                                className="accent-[#1856FF]"
                            />
                        </label>
                        <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="text-xs text-[#141414]/75 dark:text-white/75">
                                Style
                            </span>
                            <div
                                role="group"
                                aria-label="Grid style"
                                className="flex rounded-md border border-black/10 p-0.5 dark:border-white/10"
                            >
                                {(["dots", "lines"] as const).map((gs) => (
                                    <button
                                        key={gs}
                                        type="button"
                                        aria-pressed={doc.canvas.gridStyle === gs}
                                        onClick={() => commitCanvasPatch({ gridStyle: gs })}
                                        className={cn(
                                            "rounded px-2 py-0.5 text-[11px] capitalize",
                                            doc.canvas.gridStyle === gs
                                                ? "bg-[#1856FF] text-white"
                                                : "text-[#141414]/70 dark:text-white/70"
                                        )}
                                    >
                                        {gs}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="text-xs text-[#141414]/75 dark:text-white/75">
                                Grid size
                            </span>
                            <select
                                aria-label="Grid size"
                                value={doc.canvas.gridSize}
                                onChange={(e) =>
                                    commitCanvasPatch({ gridSize: Number(e.target.value) })
                                }
                                className="rounded-md border border-black/10 bg-[var(--surface)] px-2 py-1 text-xs text-[#141414] dark:border-white/15 dark:text-white"
                            >
                                {[10, 16, 20, 24, 32, 40].map((s) => (
                                    <option key={s} value={s} className="bg-[var(--surface)]">
                                        {s} px
                                    </option>
                                ))}
                            </select>
                        </div>
                        <label className="mt-2 flex items-center justify-between text-xs text-[#141414]/80 dark:text-white/80">
                            <span>Snap to grid</span>
                            <input
                                type="checkbox"
                                checked={doc.canvas.snapToGrid}
                                onChange={(e) =>
                                    commitCanvasPatch({ snapToGrid: e.target.checked })
                                }
                                className="accent-[#1856FF]"
                            />
                        </label>
                        <label className="mt-2 flex items-center justify-between text-xs text-[#141414]/80 dark:text-white/80">
                            <span>Smart guides</span>
                            <input
                                type="checkbox"
                                checked={doc.canvas.snapToGuides}
                                onChange={(e) =>
                                    commitCanvasPatch({ snapToGuides: e.target.checked })
                                }
                                className="accent-[#1856FF]"
                            />
                        </label>
                    </Section>
                </div>
            )}

            {primaryNode && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between gap-1">
                        <div>
                            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#141414]/75 dark:text-white/80">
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
                                title={allNodesLocked ? "Unlock" : "Lock"}
                                aria-label={allNodesLocked ? "Unlock selection" : "Lock selection"}
                                aria-pressed={allNodesLocked}
                                className="rounded-md p-1 text-[#141414]/65 hover:bg-black/5 dark:text-white/65 dark:hover:bg-white/6"
                            >
                                {allNodesLocked ? (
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
                                aria-label="Duplicate selected nodes"
                                className="rounded-md p-1 text-[#141414]/65 hover:bg-black/5 dark:text-white/65 dark:hover:bg-white/6"
                            >
                                <Copy className="size-3.5" />
                            </button>
                            <button
                                type="button"
                                disabled={allNodesLocked}
                                onClick={() => {
                                    if (!hasMutableSelection(doc, selectedNodeIds, [])) return;
                                    pushHistorySnapshot(diagramId, doc);
                                    onCommitDocument(
                                        deleteSelectionFromDocument(doc, selectedNodeIds, []),
                                        false
                                    );
                                    clearSelection();
                                }}
                                title="Delete"
                                aria-label="Delete selected nodes"
                                className="rounded-md p-1 text-[#EA2143] hover:bg-[#EA2143]/10 disabled:cursor-not-allowed disabled:opacity-35"
                            >
                                <Trash2 className="size-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setInspectorOpen(false)}
                                aria-label="Hide properties panel"
                                title="Hide inspector"
                                className="rounded-md p-1 text-[#141414]/60 hover:bg-black/5 dark:text-white/60 dark:hover:bg-white/6"
                            >
                                <PanelRightClose className="size-3.5" />
                            </button>
                        </div>
                    </div>

                    {allNodesLocked && (
                        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                            Locked — unlock above to edit properties.
                        </p>
                    )}

                    <fieldset disabled={allNodesLocked} className="space-y-4 disabled:opacity-55">
                    {selectedNodes.length === 1 && (
                        <Section title="Layout">
                            <div className="grid grid-cols-2 gap-2">
                                <NumberField
                                    label="X"
                                    value={primaryNode.x}
                                    disabled={allNodesLocked}
                                    onChange={(v) => mutateNodes((n) => ({ ...n, x: v }))}
                                />
                                <NumberField
                                    label="Y"
                                    value={primaryNode.y}
                                    disabled={allNodesLocked}
                                    onChange={(v) => mutateNodes((n) => ({ ...n, y: v }))}
                                />
                                <NumberField
                                    label="W"
                                    min={24}
                                    value={primaryNode.width}
                                    disabled={allNodesLocked}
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
                                    disabled={allNodesLocked}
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
                                    disabled={allNodesLocked}
                                    onChange={(v) =>
                                        mutateNodes((n) => ({
                                            ...n,
                                            rotation: ((v % 360) + 360) % 360,
                                        }))
                                    }
                                />
                                <div>
                                    <span className="mb-1 block text-[10px] text-[#141414]/65 dark:text-white/65">
                                        Opacity ({Math.round(primaryNode.opacity * 100)}%)
                                    </span>
                                    <input
                                        type="range"
                                        aria-label="Node opacity"
                                        min={0.1}
                                        max={1}
                                        step={0.05}
                                        value={primaryNode.opacity}
                                        onPointerDown={beginContinuousHistory}
                                        onPointerUp={endContinuousHistory}
                                        onFocus={beginContinuousHistory}
                                        onBlur={endContinuousHistory}
                                        onChange={(e) =>
                                            mutateNodes(
                                                (n) => ({
                                                    ...n,
                                                    opacity: Number(e.target.value),
                                                }),
                                                "continuous"
                                            )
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
                                        aria-label="Reset image crop"
                                        className="rounded-lg border border-black/10 p-1.5 text-[#141414]/65 hover:bg-black/5 dark:border-white/15 dark:text-white/65"
                                    >
                                        <RotateCcw className="size-3.5" />
                                    </button>
                                )}
                            </div>
                            <label className="mt-2 flex items-center justify-between text-xs text-[#141414]/80 dark:text-white/80">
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
                                <span className="text-xs text-[#141414]/75 dark:text-white/75">
                                    Fit mode
                                </span>
                                <select
                                    aria-label="Image fit mode"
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
                                    className="rounded-md border border-black/10 bg-[var(--surface)] px-2 py-1 text-xs text-[#141414] dark:border-white/15 dark:text-white"
                                >
                                    <option value="contain" className="bg-[var(--surface)]">Contain</option>
                                    <option value="cover" className="bg-[var(--surface)]">Cover</option>
                                    <option value="fill" className="bg-[var(--surface)]">Stretch</option>
                                </select>
                            </div>
                            <div className="mt-2">
                                <span className="mb-1 block text-[10px] text-[#141414]/65 dark:text-white/65">
                                    Corner radius ({primaryNode.borderRadius}px)
                                </span>
                                <input
                                    type="range"
                                    aria-label="Image corner radius"
                                    min={0}
                                    max={48}
                                    value={primaryNode.borderRadius}
                                    onPointerDown={beginContinuousHistory}
                                    onPointerUp={endContinuousHistory}
                                    onFocus={beginContinuousHistory}
                                    onBlur={endContinuousHistory}
                                    onChange={(e) =>
                                        mutateNodes(
                                            (n) =>
                                                n.kind === "image"
                                                    ? { ...n, borderRadius: Number(e.target.value) }
                                                    : n,
                                            "continuous"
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
                                    <span className="mb-1 block text-[10px] font-semibold text-[#141414]/65 dark:text-white/65">
                                        Fill Color
                                    </span>
                                    <ColorGrid
                                        value={primaryNode.style.fill}
                                        disabled={allNodesLocked}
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
                                    <span className="mb-1 block text-[10px] font-semibold text-[#141414]/65 dark:text-white/65">
                                        Accent Color
                                    </span>
                                    <ColorGrid
                                        value={primaryNode.style.accentColor ?? "#1856ff"}
                                        disabled={allNodesLocked}
                                        onChange={(accentColor) => patchNodeStyle({ accentColor })}
                                    />
                                </div>
                            </>
                        )}

                        <div className="mt-2.5">
                            <span className="mb-1 block text-[10px] font-semibold text-[#141414]/65 dark:text-white/65">
                                Border Color
                            </span>
                            <ColorGrid
                                value={primaryNode.style.stroke}
                                disabled={allNodesLocked}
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
                                <span className="mb-1 block text-[10px] text-[#141414]/65 dark:text-white/65">
                                    Border Style
                                </span>
                                <select
                                    aria-label="Border style"
                                    value={primaryNode.style.strokeStyle}
                                    onChange={(e) =>
                                        patchNodeStyle({
                                            strokeStyle: e.target.value as StrokeStyle,
                                        })
                                    }
                                    className="w-full rounded-md border border-black/10 bg-[var(--surface)] px-2 py-1 text-xs text-[#141414] dark:border-white/15 dark:text-white"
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
                                disabled={allNodesLocked}
                                onChange={(v) => patchNodeStyle({ strokeWidth: v })}
                            />
                        </div>

                        {primaryNode.kind === "shape" && (
                            <div className="mt-2 flex items-center justify-between gap-2">
                                <label className="flex items-center gap-1.5 text-xs text-[#141414]/80 dark:text-white/80">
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
                                    disabled={allNodesLocked}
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
                                onFocus={beginContinuousHistory}
                                onBlur={endContinuousHistory}
                                onChange={(e) =>
                                    patchNodeText({ content: e.target.value }, "continuous")
                                }
                                placeholder="Label text..."
                                aria-label="Node text content"
                                className="w-full resize-y rounded-lg border border-black/10 bg-black/[0.02] p-2 text-xs text-[#141414] outline-none focus:border-[#1856FF] dark:border-white/15 dark:bg-white/[0.04] dark:text-white"
                            />
                            <div className="mt-2 grid grid-cols-2 gap-2">
                                <select
                                    value={primaryNode.text.fontFamily}
                                    onChange={(e) => patchNodeText({ fontFamily: e.target.value })}
                                    aria-label="Font family"
                                    className="col-span-2 rounded-md border border-black/10 bg-[var(--surface)] px-2 py-1 text-xs text-[#141414] dark:border-white/15 dark:text-white"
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
                                    disabled={allNodesLocked}
                                    onChange={(v) => patchNodeText({ fontSize: v })}
                                />
                                <div>
                                    <span className="mb-1 block text-[10px] text-[#141414]/65 dark:text-white/65">
                                        Weight
                                    </span>
                                    <select
                                        aria-label="Font weight"
                                        value={primaryNode.text.fontWeight}
                                        onChange={(e) =>
                                            patchNodeText({
                                                fontWeight: Number(e.target.value) as FontWeightValue,
                                            })
                                        }
                                        className="w-full rounded-md border border-black/10 bg-[var(--surface)] px-2 py-1 text-xs text-[#141414] dark:border-white/15 dark:text-white"
                                    >
                                        <option value={400} className="bg-[var(--surface)]">Regular</option>
                                        <option value={500} className="bg-[var(--surface)]">Medium</option>
                                        <option value={600} className="bg-[var(--surface)]">Semibold</option>
                                        <option value={700} className="bg-[var(--surface)]">Bold</option>
                                    </select>
                                </div>
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-1">
                                <div
                                    role="group"
                                    aria-label="Horizontal text alignment"
                                    className="flex rounded-md border border-black/10 p-0.5 dark:border-white/10"
                                >
                                    {(["left", "center", "right"] as TextAlign[]).map((a) => (
                                        <button
                                            key={a}
                                            type="button"
                                            aria-label={`Align text ${a}`}
                                            aria-pressed={primaryNode.text?.align === a}
                                            title={`Align ${a}`}
                                            onClick={() => patchNodeText({ align: a })}
                                            className={cn(
                                                "rounded px-1.5 py-0.5 text-[10px] capitalize",
                                                primaryNode.text?.align === a
                                                    ? "bg-[#1856FF] text-white"
                                                    : "text-[#141414]/70 dark:text-white/70"
                                            )}
                                        >
                                            {a[0].toUpperCase()}
                                        </button>
                                    ))}
                                </div>
                                <div
                                    role="group"
                                    aria-label="Vertical text alignment"
                                    className="flex rounded-md border border-black/10 p-0.5 dark:border-white/10"
                                >
                                    {(["top", "middle", "bottom"] as VerticalAlign[]).map((va) => (
                                        <button
                                            key={va}
                                            type="button"
                                            aria-label={`Vertical align ${va}`}
                                            aria-pressed={primaryNode.text?.verticalAlign === va}
                                            title={`Vertical align ${va}`}
                                            onClick={() => patchNodeText({ verticalAlign: va })}
                                            className={cn(
                                                "rounded px-1.5 py-0.5 text-[10px] capitalize",
                                                primaryNode.text?.verticalAlign === va
                                                    ? "bg-[#1856FF] text-white"
                                                    : "text-[#141414]/70 dark:text-white/70"
                                            )}
                                        >
                                            {va[0].toUpperCase()}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="mt-2">
                                <span className="mb-1 block text-[10px] font-semibold text-[#141414]/65 dark:text-white/65">
                                    Text Color
                                </span>
                                <ColorGrid
                                    value={primaryNode.text.color}
                                    disabled={allNodesLocked}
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
                                        const next = reorderNodesInDocument(
                                            doc,
                                            selectedNodeIds,
                                            action
                                        );
                                        if (
                                            next.nodeOrder.some(
                                                (id, idx) => id !== doc.nodeOrder[idx]
                                            )
                                        ) {
                                            pushHistorySnapshot(diagramId, doc);
                                            onCommitDocument(next, false);
                                        }
                                    }}
                                    className="rounded-lg border border-black/8 bg-black/[0.02] px-2 py-1 text-[11px] font-medium text-[#141414]/75 hover:border-[#1856FF]/35 hover:text-[#1856FF] dark:border-white/10 dark:bg-white/[0.03] dark:text-white/75"
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </Section>
                    </fieldset>
                </div>
            )}

            {primaryConn && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between gap-1">
                        <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#141414]/75 dark:text-white/80">
                            Connector
                        </h3>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => {
                                    pushHistorySnapshot(diagramId, doc);
                                    onCommitDocument(
                                        toggleLockOnSelection(doc, [], selectedConnectorIds),
                                        false
                                    );
                                }}
                                title={allConnsLocked ? "Unlock connector" : "Lock connector"}
                                aria-label={allConnsLocked ? "Unlock connector" : "Lock connector"}
                                aria-pressed={allConnsLocked}
                                className="rounded-md p-1 text-[#141414]/65 hover:bg-black/5 dark:text-white/65 dark:hover:bg-white/6"
                            >
                                {allConnsLocked ? (
                                    <Lock className="size-3.5 text-amber-500" />
                                ) : (
                                    <Unlock className="size-3.5" />
                                )}
                            </button>
                            <button
                                type="button"
                                disabled={allConnsLocked}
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
                                aria-label="Reverse connector direction"
                                className="rounded-md p-1 text-[#141414]/65 hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-35 dark:text-white/65"
                            >
                                <ArrowLeftRight className="size-3.5" />
                            </button>
                            <button
                                type="button"
                                disabled={allConnsLocked}
                                onClick={() => {
                                    if (!hasMutableSelection(doc, [], selectedConnectorIds)) return;
                                    pushHistorySnapshot(diagramId, doc);
                                    onCommitDocument(
                                        deleteSelectionFromDocument(doc, [], selectedConnectorIds),
                                        false
                                    );
                                    clearSelection();
                                }}
                                title="Delete connector"
                                aria-label="Delete connector"
                                className="rounded-md p-1 text-[#EA2143] hover:bg-[#EA2143]/10 disabled:cursor-not-allowed disabled:opacity-35"
                            >
                                <Trash2 className="size-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setInspectorOpen(false)}
                                aria-label="Hide properties panel"
                                title="Hide inspector"
                                className="rounded-md p-1 text-[#141414]/60 hover:bg-black/5 dark:text-white/60 dark:hover:bg-white/6"
                            >
                                <PanelRightClose className="size-3.5" />
                            </button>
                        </div>
                    </div>

                    {allConnsLocked && (
                        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                            Locked — unlock above to edit connector.
                        </p>
                    )}

                    <fieldset disabled={allConnsLocked} className="space-y-4 disabled:opacity-55">
                    <Section title="Routing">
                        <div role="group" aria-label="Connector routing" className="grid grid-cols-2 gap-1.5">
                            {(["straight", "orthogonal", "curved", "polyline"] as ConnectorRouteType[]).map(
                                (rt) => (
                                    <button
                                        key={rt}
                                        type="button"
                                        aria-pressed={primaryConn.routeType === rt}
                                        onClick={() =>
                                            mutateConnectors((c) => ({ ...c, routeType: rt }))
                                        }
                                        className={cn(
                                            "rounded-lg border px-2 py-1 text-xs font-medium capitalize",
                                            primaryConn.routeType === rt
                                                ? "border-[#1856FF] bg-[#1856FF]/12 text-[#1856FF] dark:text-[#7ab0ff]"
                                                : "border-black/10 text-[#141414]/75 dark:border-white/10 dark:text-white/75"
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
                                <span className="mb-1 block text-[10px] text-[#141414]/65 dark:text-white/65">
                                    Start Marker
                                </span>
                                <select
                                    aria-label="Connector start marker"
                                    value={primaryConn.startMarker}
                                    onChange={(e) =>
                                        mutateConnectors((c) => ({
                                            ...c,
                                            startMarker: e.target.value as ArrowMarkerType,
                                        }))
                                    }
                                    className="w-full rounded-md border border-black/10 bg-[var(--surface)] px-2 py-1 text-xs text-[#141414] dark:border-white/15 dark:text-white"
                                >
                                    {ARROW_OPTIONS.map((o) => (
                                        <option key={o.value} value={o.value} className="bg-[var(--surface)]">
                                            {o.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <span className="mb-1 block text-[10px] text-[#141414]/65 dark:text-white/65">
                                    End Marker
                                </span>
                                <select
                                    aria-label="Connector end marker"
                                    value={primaryConn.endMarker}
                                    onChange={(e) =>
                                        mutateConnectors((c) => ({
                                            ...c,
                                            endMarker: e.target.value as ArrowMarkerType,
                                        }))
                                    }
                                    className="w-full rounded-md border border-black/10 bg-[var(--surface)] px-2 py-1 text-xs text-[#141414] dark:border-white/15 dark:text-white"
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
                            disabled={allConnsLocked}
                            onChange={(stroke) =>
                                mutateConnectors((c) => ({
                                    ...c,
                                    style: { ...c.style, stroke },
                                }))
                            }
                        />
                        <div className="mt-2 grid grid-cols-2 gap-2">
                            <div>
                                <span className="mb-1 block text-[10px] text-[#141414]/65 dark:text-white/65">
                                    Dash
                                </span>
                                <select
                                    aria-label="Connector stroke dash"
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
                                    className="w-full rounded-md border border-black/10 bg-[var(--surface)] px-2 py-1 text-xs text-[#141414] dark:border-white/15 dark:text-white"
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
                                disabled={allConnsLocked}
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
                            aria-label="Connector label text"
                            value={primaryConn.label?.content ?? ""}
                            onFocus={beginContinuousHistory}
                            onBlur={endContinuousHistory}
                            onChange={(e) => {
                                const text = e.target.value;
                                mutateConnectors(
                                    (c) => ({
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
                                    }),
                                    "continuous"
                                );
                            }}
                            placeholder="Optional connector label..."
                            className="w-full rounded-lg border border-black/10 bg-black/[0.02] px-2.5 py-1.5 text-xs text-[#141414] outline-none focus:border-[#1856FF] dark:border-white/15 dark:bg-white/[0.04] dark:text-white"
                        />
                        {primaryConn.label && (
                            <div className="mt-2">
                                <span className="mb-1 block text-[10px] text-[#141414]/65 dark:text-white/65">
                                    Position ({Math.round(primaryConn.label.position * 100)}%)
                                </span>
                                <input
                                    type="range"
                                    aria-label="Connector label position"
                                    min={0.1}
                                    max={0.9}
                                    step={0.05}
                                    value={primaryConn.label.position}
                                    onPointerDown={beginContinuousHistory}
                                    onPointerUp={endContinuousHistory}
                                    onFocus={beginContinuousHistory}
                                    onBlur={endContinuousHistory}
                                    onChange={(e) =>
                                        mutateConnectors(
                                            (c) =>
                                                c.label
                                                    ? {
                                                          ...c,
                                                          label: {
                                                              ...c.label,
                                                              position: Number(e.target.value),
                                                          },
                                                      }
                                                    : c,
                                            "continuous"
                                        )
                                    }
                                    className="w-full accent-[#1856FF]"
                                />
                            </div>
                        )}
                    </Section>
                    </fieldset>
                </div>
            )}
        </aside>
    );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div className="border-t border-black/6 pt-3 dark:border-white/8">
            <h4 className="mb-2 text-[10px] font-bold uppercase tracking-widest text-[#141414]/60 dark:text-white/60">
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
    disabled,
}: {
    label: string;
    value: number;
    onChange: (val: number) => void;
    min?: number;
    max?: number;
    disabled?: boolean;
}) {
    const roundedProp = Math.round(value * 100) / 100;
    const [draft, setDraft] = useState<{ base: number; text: string } | null>(null);
    const displayValue =
        draft !== null && draft.base === roundedProp ? draft.text : String(roundedProp);

    const commitText = (raw: string) => {
        const parsed = parseFloat(raw);
        if (Number.isFinite(parsed)) {
            let clamped = parsed;
            if (min !== undefined) clamped = Math.max(min, clamped);
            if (max !== undefined) clamped = Math.min(max, clamped);
            if (clamped !== roundedProp) {
                onChange(clamped);
            }
        }
        setDraft(null);
    };

    return (
        <label className="block">
            <span className="mb-1 block text-[10px] text-[#141414]/65 dark:text-white/65">
                {label}
            </span>
            <input
                type="number"
                disabled={disabled}
                value={displayValue}
                min={min}
                max={max}
                onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === "" || raw === "-" || raw.endsWith(".")) {
                        setDraft({ base: roundedProp, text: raw });
                        return;
                    }
                    const parsed = parseFloat(raw);
                    if (!Number.isFinite(parsed)) {
                        setDraft({ base: roundedProp, text: raw });
                        return;
                    }
                    const minOk = min === undefined || parsed >= min;
                    const maxOk = max === undefined || parsed <= max;
                    if (minOk && maxOk) {
                        const nextRounded = Math.round(parsed * 100) / 100;
                        setDraft({ base: nextRounded, text: raw });
                        if (parsed !== roundedProp) onChange(parsed);
                    } else {
                        setDraft({ base: roundedProp, text: raw });
                    }
                }}
                onBlur={(e) => commitText(e.currentTarget.value)}
                onKeyDown={(e) => {
                    if (e.key === "Enter") {
                        commitText(e.currentTarget.value);
                        e.currentTarget.blur();
                    } else if (e.key === "Escape") {
                        setDraft(null);
                        e.currentTarget.blur();
                    }
                }}
                className="w-full rounded-md border border-black/10 bg-black/[0.02] px-2 py-1 font-mono text-xs text-[#141414] outline-none focus:border-[#1856FF] disabled:cursor-not-allowed dark:border-white/15 dark:bg-white/[0.04] dark:text-white"
            />
        </label>
    );
}

function ColorGrid({
    value,
    onChange,
    disabled,
}: {
    value: string;
    onChange: (color: string) => void;
    disabled?: boolean;
}) {
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            {COLOR_SWATCHES.map((swatch) => {
                const active = value.toLowerCase() === swatch.toLowerCase();
                return (
                    <button
                        key={swatch}
                        type="button"
                        disabled={disabled}
                        onClick={() => onChange(swatch)}
                        aria-label={`Color ${swatch}`}
                        aria-pressed={active}
                        className={cn(
                            "size-5 rounded-md border transition-transform hover:scale-110 disabled:pointer-events-none",
                            active
                                ? "ring-2 ring-[#1856FF] ring-offset-1 ring-offset-white dark:ring-offset-[#15131f]"
                                : "border-black/15 dark:border-white/20"
                        )}
                        style={{ backgroundColor: swatch }}
                    />
                );
            })}
            <input
                type="color"
                disabled={disabled}
                value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#1856ff"}
                onChange={(e) => onChange(e.target.value)}
                aria-label="Custom color"
                className="h-5 w-6 cursor-pointer rounded border border-black/15 bg-transparent p-0 disabled:cursor-not-allowed"
            />
        </div>
    );
}
