"use client";

import React, { useRef } from "react";
import {
    MousePointer2,
    Hand,
    Spline,
    Type,
    ImagePlus,
    Undo2,
    Redo2,
    ZoomIn,
    ZoomOut,
    Maximize2,
    Grid3X3,
    Magnet,
    Group,
    Ungroup,
    AlignLeft,
    AlignCenterHorizontal,
    AlignRight,
    AlignStartVertical,
    AlignCenterVertical,
    AlignEndVertical,
    ArrowUpToLine,
    ArrowDownToLine,
    Lock,
    Unlock,
    Copy,
    Trash2,
    Map as MapIcon,
    SlidersHorizontal,
} from "lucide-react";
import type { VisualDiagramDocument } from "@/types/diagram.types";
import { useDiagramStore } from "@/store/diagramStore";
import { useVisualEditorStore, type CanvasToolMode } from "@/store/visualEditorStore";
import {
    alignNodesInDocument,
    deleteSelectionFromDocument,
    distributeNodesInDocument,
    duplicateNodesInDocument,
    groupNodesInDocument,
    hasMutableSelection,
    reorderNodesInDocument,
    toggleLockOnSelection,
    ungroupNodesInDocument,
} from "@/lib/diagrams/operations";
import { ingestImageFileAsAsset } from "@/lib/diagrams/imageAssets";
import { createImageNode } from "@/lib/diagrams/documentFactory";
import { clamp } from "@/lib/diagrams/geometry/math";
import { toast } from "@/store/toastStore";
import { cn } from "@/lib/utils";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";

interface VisualToolbarProps {
    diagramId: string;
    doc: VisualDiagramDocument;
    onCommitDocument: (nextDoc: VisualDiagramDocument, pushHistory?: boolean) => void;
    onViewportChange: (viewport: VisualDiagramDocument["viewport"]) => void;
    onFitToScreen: () => void;
}

export function VisualToolbar({
    diagramId,
    doc,
    onCommitDocument,
    onViewportChange,
    onFitToScreen,
}: VisualToolbarProps) {
    const fileInputRef = useRef<HTMLInputElement>(null);

    const activeTool = useVisualEditorStore((s) => s.activeTool);
    const selectedNodeIds = useVisualEditorStore((s) => s.selectedNodeIds);
    const selectedConnectorIds = useVisualEditorStore((s) => s.selectedConnectorIds);
    const historyBucket = useVisualEditorStore((s) => s.historyByDiagram[diagramId]);
    const showMinimap = useVisualEditorStore((s) => s.showMinimap);
    const inspectorOpen = useVisualEditorStore((s) => s.inspectorOpen);

    const setActiveTool = useVisualEditorStore((s) => s.setActiveTool);
    const setSelection = useVisualEditorStore((s) => s.setSelection);
    const setSelectedNodes = useVisualEditorStore((s) => s.setSelectedNodes);
    const clearSelection = useVisualEditorStore((s) => s.clearSelection);
    const setShowMinimap = useVisualEditorStore((s) => s.setShowMinimap);
    const setInspectorOpen = useVisualEditorStore((s) => s.setInspectorOpen);
    const setShapeLibraryOpen = useVisualEditorStore((s) => s.setShapeLibraryOpen);
    const pushHistorySnapshot = useVisualEditorStore((s) => s.pushHistorySnapshot);
    const undoDocument = useVisualEditorStore((s) => s.undoDocument);
    const redoDocument = useVisualEditorStore((s) => s.redoDocument);

    const canUndo = (historyBucket?.past.length ?? 0) > 0;
    const canRedo = (historyBucket?.future.length ?? 0) > 0;
    const hasNodes = selectedNodeIds.length > 0;
    const hasAnySel = hasNodes || selectedConnectorIds.length > 0;
    const hasMutable = hasMutableSelection(doc, selectedNodeIds, selectedConnectorIds);
    const isGrouped = selectedNodeIds.some((id) => !!doc.nodes[id]?.groupId);
    const allLocked =
        hasAnySel &&
        selectedNodeIds.every((id) => doc.nodes[id]?.locked) &&
        selectedConnectorIds.every((id) => doc.connectors[id]?.locked);

    const tools: { id: CanvasToolMode; label: string; shortcut: string; icon: React.ElementType }[] = [
        { id: "select", label: "Select", shortcut: "V", icon: MousePointer2 },
        { id: "pan", label: "Pan canvas", shortcut: "H", icon: Hand },
        { id: "connector", label: "Draw connector", shortcut: "C", icon: Spline },
        { id: "text", label: "Insert text", shortcut: "T", icon: Type },
    ];

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        try {
            const snapshot =
                useDiagramStore.getState().diagrams.find((d) => d.id === diagramId)?.visual ?? doc;
            const asset = await ingestImageFileAsAsset(file, snapshot.assets);
            const latest =
                useDiagramStore.getState().diagrams.find((d) => d.id === diagramId)?.visual ?? doc;
            const svgEl = document.querySelector('[data-diagram-studio-root] svg[role="application"]');
            const rect = svgEl?.getBoundingClientRect();
            const centerX = rect ? rect.width / 2 : 240;
            const centerY = rect ? rect.height / 2 : 180;
            const scale = Math.min(1, 320 / asset.naturalWidth);
            const w = Math.max(60, Math.round(asset.naturalWidth * scale));
            const h = Math.max(40, Math.round(asset.naturalHeight * scale));
            const x = Math.round((centerX - latest.viewport.x) / latest.viewport.zoom - w / 2);
            const y = Math.round((centerY - latest.viewport.y) / latest.viewport.zoom - h / 2);
            const imgNode = createImageNode({
                assetId: asset.id,
                name: asset.name,
                x,
                y,
                width: w,
                height: h,
            });
            pushHistorySnapshot(diagramId, latest);
            onCommitDocument(
                {
                    ...latest,
                    assets: { ...latest.assets, [asset.id]: asset },
                    nodes: { ...latest.nodes, [imgNode.id]: imgNode },
                    nodeOrder: [...latest.nodeOrder, imgNode.id],
                },
                false
            );
            setSelectedNodes([imgNode.id]);
            toast({ variant: "success", message: `Added "${file.name}".` });
        } catch (err) {
            toast({
                variant: "error",
                message: err instanceof Error ? err.message : "Could not load image.",
            });
        }
    };

    const runMutation = (nextDoc: VisualDiagramDocument) => {
        if (nextDoc === doc) return;
        pushHistorySnapshot(diagramId, doc);
        onCommitDocument(nextDoc, false);
    };

    const handleToolbarKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
        const buttons = Array.from(
            e.currentTarget.querySelectorAll<HTMLButtonElement>("button")
        );
        if (buttons.length === 0) return;
        const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
        if (idx < 0) return;
        e.preventDefault();
        const nextIdx =
            e.key === "Home"
                ? 0
                : e.key === "End"
                  ? buttons.length - 1
                  : (idx + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) %
                    buttons.length;
        buttons[nextIdx].focus();
    };

    return (
        <TooltipProvider delayDuration={250}>
            <div
                role="toolbar"
                aria-label="Diagram canvas tools"
                onKeyDown={handleToolbarKeyDown}
                className={cn(
                    "z-20 flex shrink-0 items-center justify-between gap-2 overflow-x-auto border-b px-3 py-1.5 [scrollbar-width:none]",
                    "border-black/6 bg-[var(--surface)]",
                    "dark:border-white/8"
                )}
            >
                <div className="flex shrink-0 items-center gap-1">
                    <div role="group" aria-label="Pointer tools" className="flex items-center gap-0.5 rounded-lg border border-black/8 bg-black/[0.02] p-0.5 dark:border-white/10 dark:bg-white/[0.03]">
                        {tools.map((t) => {
                            const Icon = t.icon;
                            const active = activeTool === t.id;
                            return (
                                <ToolbarIconBtn
                                    key={t.id}
                                    icon={Icon}
                                    label={`${t.label} (${t.shortcut})`}
                                    pressed={active}
                                    onClick={() => setActiveTool(t.id)}
                                />
                            );
                        })}
                    </div>

                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        tabIndex={-1}
                        className="sr-only"
                        aria-label="Upload image file"
                    />
                    <ToolbarIconBtn
                        icon={ImagePlus}
                        label="Insert image"
                        onClick={() => fileInputRef.current?.click()}
                    />

                    <span role="separator" aria-orientation="vertical" className="mx-1 h-4 w-px bg-black/10 dark:bg-white/10" />

                    <ToolbarIconBtn
                        icon={Undo2}
                        label="Undo (Ctrl+Z)"
                        disabled={!canUndo}
                        onClick={() => {
                            const prev = undoDocument(diagramId, doc);
                            if (prev) onCommitDocument(prev, false);
                        }}
                    />
                    <ToolbarIconBtn
                        icon={Redo2}
                        label="Redo (Ctrl+Y)"
                        disabled={!canRedo}
                        onClick={() => {
                            const next = redoDocument(diagramId, doc);
                            if (next) onCommitDocument(next, false);
                        }}
                    />

                    {hasAnySel && (
                        <>
                            <span role="separator" aria-orientation="vertical" className="mx-1 h-4 w-px bg-black/10 dark:bg-white/10" />
                            {hasNodes && (
                                <>
                                    <ToolbarIconBtn
                                        icon={Copy}
                                        label="Duplicate (Ctrl+D)"
                                        onClick={() => {
                                            pushHistorySnapshot(diagramId, doc);
                                            const res = duplicateNodesInDocument(doc, selectedNodeIds);
                                            onCommitDocument(res.doc, false);
                                            setSelection(res.newNodeIds, res.newConnectorIds);
                                        }}
                                    />
                                    <ToolbarIconBtn
                                        icon={ArrowUpToLine}
                                        label="Bring to front"
                                        onClick={() => {
                                            const next = reorderNodesInDocument(
                                                doc,
                                                selectedNodeIds,
                                                "front"
                                            );
                                            if (
                                                next.nodeOrder.some(
                                                    (id, i) => id !== doc.nodeOrder[i]
                                                )
                                            ) {
                                                runMutation(next);
                                            }
                                        }}
                                    />
                                    <ToolbarIconBtn
                                        icon={ArrowDownToLine}
                                        label="Send to back"
                                        onClick={() => {
                                            const next = reorderNodesInDocument(
                                                doc,
                                                selectedNodeIds,
                                                "back"
                                            );
                                            if (
                                                next.nodeOrder.some(
                                                    (id, i) => id !== doc.nodeOrder[i]
                                                )
                                            ) {
                                                runMutation(next);
                                            }
                                        }}
                                    />
                                </>
                            )}
                            {selectedNodeIds.length >= 2 && (
                                <ToolbarIconBtn
                                    icon={Group}
                                    label="Group (Ctrl+G)"
                                    onClick={() => runMutation(groupNodesInDocument(doc, selectedNodeIds))}
                                />
                            )}
                            {isGrouped && (
                                <ToolbarIconBtn
                                    icon={Ungroup}
                                    label="Ungroup (Ctrl+Shift+G)"
                                    onClick={() => runMutation(ungroupNodesInDocument(doc, selectedNodeIds))}
                                />
                            )}
                            <ToolbarIconBtn
                                icon={allLocked ? Unlock : Lock}
                                label={allLocked ? "Unlock" : "Lock (Ctrl+L)"}
                                pressed={allLocked}
                                onClick={() =>
                                    runMutation(
                                        toggleLockOnSelection(doc, selectedNodeIds, selectedConnectorIds)
                                    )
                                }
                            />
                            <ToolbarIconBtn
                                icon={Trash2}
                                label="Delete (Del)"
                                disabled={!hasMutable}
                                onClick={() => {
                                    if (!hasMutable) return;
                                    runMutation(
                                        deleteSelectionFromDocument(
                                            doc,
                                            selectedNodeIds,
                                            selectedConnectorIds
                                        )
                                    );
                                    clearSelection();
                                }}
                            />
                        </>
                    )}

                    {selectedNodeIds.length >= 2 && (
                        <>
                            <span role="separator" aria-orientation="vertical" className="mx-1 h-4 w-px bg-black/10 dark:bg-white/10" />
                            <div role="group" aria-label="Alignment" className="flex items-center gap-0.5">
                                <ToolbarIconBtn
                                    icon={AlignLeft}
                                    label="Align left"
                                    onClick={() => runMutation(alignNodesInDocument(doc, selectedNodeIds, "left"))}
                                />
                                <ToolbarIconBtn
                                    icon={AlignCenterHorizontal}
                                    label="Align center"
                                    onClick={() => runMutation(alignNodesInDocument(doc, selectedNodeIds, "center"))}
                                />
                                <ToolbarIconBtn
                                    icon={AlignRight}
                                    label="Align right"
                                    onClick={() => runMutation(alignNodesInDocument(doc, selectedNodeIds, "right"))}
                                />
                                <ToolbarIconBtn
                                    icon={AlignStartVertical}
                                    label="Align top"
                                    onClick={() => runMutation(alignNodesInDocument(doc, selectedNodeIds, "top"))}
                                />
                                <ToolbarIconBtn
                                    icon={AlignCenterVertical}
                                    label="Align middle"
                                    onClick={() => runMutation(alignNodesInDocument(doc, selectedNodeIds, "middle"))}
                                />
                                <ToolbarIconBtn
                                    icon={AlignEndVertical}
                                    label="Align bottom"
                                    onClick={() => runMutation(alignNodesInDocument(doc, selectedNodeIds, "bottom"))}
                                />
                            </div>
                            {selectedNodeIds.length >= 3 && (
                                <div className="flex items-center gap-0.5">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            runMutation(
                                                distributeNodesInDocument(doc, selectedNodeIds, "horizontal")
                                            )
                                        }
                                        aria-label="Distribute horizontally"
                                        className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-[#141414]/65 hover:bg-[#1856FF]/8 hover:text-[#1856FF] dark:text-white/65 dark:hover:text-[#7ab0ff]"
                                        title="Distribute horizontally"
                                    >
                                        Dist H
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            runMutation(
                                                distributeNodesInDocument(doc, selectedNodeIds, "vertical")
                                            )
                                        }
                                        aria-label="Distribute vertically"
                                        className="rounded-md px-1.5 py-1 text-[10px] font-semibold text-[#141414]/65 hover:bg-[#1856FF]/8 hover:text-[#1856FF] dark:text-white/65 dark:hover:text-[#7ab0ff]"
                                        title="Distribute vertically"
                                    >
                                        Dist V
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>

                <div className="ml-auto flex shrink-0 items-center gap-1">
                    <ToolbarIconBtn
                        icon={Grid3X3}
                        label="Toggle grid"
                        pressed={doc.canvas.showGrid}
                        onClick={() =>
                            onCommitDocument(
                                {
                                    ...doc,
                                    canvas: { ...doc.canvas, showGrid: !doc.canvas.showGrid },
                                },
                                true
                            )
                        }
                    />
                    <ToolbarIconBtn
                        icon={Magnet}
                        label="Snap to grid"
                        pressed={doc.canvas.snapToGrid}
                        onClick={() =>
                            onCommitDocument(
                                {
                                    ...doc,
                                    canvas: { ...doc.canvas, snapToGrid: !doc.canvas.snapToGrid },
                                },
                                true
                            )
                        }
                    />
                    <span role="separator" aria-orientation="vertical" className="mx-0.5 h-4 w-px bg-black/10 dark:bg-white/10" />
                    <ToolbarIconBtn
                        icon={ZoomOut}
                        label="Zoom out (Ctrl+−)"
                        onClick={() =>
                            onViewportChange({
                                ...doc.viewport,
                                zoom: clamp(+(doc.viewport.zoom - 0.15).toFixed(2), 0.1, 4),
                            })
                        }
                    />
                    <button
                        type="button"
                        onClick={() => onViewportChange({ ...doc.viewport, zoom: 1 })}
                        aria-label="Reset zoom to 100%"
                        title="Reset zoom to 100% (Ctrl+1)"
                        className="min-w-12 rounded-lg border border-black/8 bg-black/[0.02] px-1.5 py-1 text-center font-mono text-[11px] text-[#141414]/75 hover:border-[#1856FF]/30 hover:text-[#1856FF] dark:border-white/10 dark:text-white/75"
                    >
                        {Math.round(doc.viewport.zoom * 100)}%
                    </button>
                    <ToolbarIconBtn
                        icon={ZoomIn}
                        label="Zoom in (Ctrl++)"
                        onClick={() =>
                            onViewportChange({
                                ...doc.viewport,
                                zoom: clamp(+(doc.viewport.zoom + 0.15).toFixed(2), 0.1, 4),
                            })
                        }
                    />
                    <ToolbarIconBtn
                        icon={Maximize2}
                        label="Fit diagram to screen (Ctrl+0)"
                        onClick={onFitToScreen}
                    />
                    <ToolbarIconBtn
                        icon={MapIcon}
                        label="Toggle minimap"
                        pressed={showMinimap}
                        onClick={() => setShowMinimap(!showMinimap)}
                    />
                    <ToolbarIconBtn
                        icon={SlidersHorizontal}
                        label="Toggle inspector"
                        pressed={inspectorOpen}
                        onClick={() => {
                            const nextOpen = !inspectorOpen;
                            if (
                                nextOpen &&
                                typeof window !== "undefined" &&
                                window.innerWidth < 1024
                            ) {
                                setShapeLibraryOpen(false);
                            }
                            setInspectorOpen(nextOpen);
                        }}
                    />
                </div>
            </div>
        </TooltipProvider>
    );
}

function ToolbarIconBtn({
    icon: Icon,
    label,
    onClick,
    pressed,
    disabled,
}: {
    icon: React.ElementType;
    label: string;
    onClick: () => void;
    pressed?: boolean;
    disabled?: boolean;
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <button
                    type="button"
                    aria-label={label}
                    aria-pressed={pressed}
                    aria-disabled={disabled}
                    onClick={() => {
                        if (!disabled) onClick();
                    }}
                    className={cn(
                        "rounded-lg p-1.5 transition-colors",
                        disabled && "cursor-not-allowed opacity-35",
                        pressed
                            ? "bg-[#1856FF]/12 text-[#1856FF] dark:text-[#7ab0ff]"
                            : !disabled &&
                                  "text-[#141414]/60 hover:bg-[#1856FF]/8 hover:text-[#1856FF] dark:text-white/55 dark:hover:text-[#7ab0ff]"
                    )}
                >
                    <Icon className="size-3.5" aria-hidden />
                </button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    );
}
