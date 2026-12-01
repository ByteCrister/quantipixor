"use client";

import React, { useEffect, useRef } from "react";
import {
    Copy,
    Scissors,
    ClipboardPaste,
    Trash2,
    Group,
    Ungroup,
    Lock,
    Unlock,
    ArrowUpToLine,
    ArrowDownToLine,
    Crop,
    Pencil,
} from "lucide-react";
import type { VisualDiagramDocument } from "@/types/diagram.types";
import { useVisualEditorStore } from "@/store/visualEditorStore";
import {
    deleteSelectionFromDocument,
    duplicateNodesInDocument,
    groupNodesInDocument,
    reorderNodesInDocument,
    toggleLockOnSelection,
    ungroupNodesInDocument,
} from "@/lib/diagrams/operations";
import { createDiagramId } from "@/lib/diagrams/id";
import { cn } from "@/lib/utils";

interface CanvasContextMenuProps {
    diagramId: string;
    doc: VisualDiagramDocument;
    position: { x: number; y: number } | null;
    onClose: () => void;
    onCommitDocument: (nextDoc: VisualDiagramDocument, pushHistory?: boolean) => void;
}

export function CanvasContextMenu({
    diagramId,
    doc,
    position,
    onClose,
    onCommitDocument,
}: CanvasContextMenuProps) {
    const menuRef = useRef<HTMLDivElement>(null);

    const selectedNodeIds = useVisualEditorStore((s) => s.selectedNodeIds);
    const selectedConnectorIds = useVisualEditorStore((s) => s.selectedConnectorIds);
    const clipboard = useVisualEditorStore((s) => s.clipboard);

    const pushHistorySnapshot = useVisualEditorStore((s) => s.pushHistorySnapshot);
    const setSelection = useVisualEditorStore((s) => s.setSelection);
    const setSelectedNodes = useVisualEditorStore((s) => s.setSelectedNodes);
    const clearSelection = useVisualEditorStore((s) => s.clearSelection);
    const setClipboard = useVisualEditorStore((s) => s.setClipboard);
    const setEditingNodeId = useVisualEditorStore((s) => s.setEditingNodeId);
    const setEditingConnectorId = useVisualEditorStore((s) => s.setEditingConnectorId);
    const setCropNodeId = useVisualEditorStore((s) => s.setCropNodeId);

    useEffect(() => {
        if (!position) return;
        const onPointer = (e: MouseEvent) => {
            if (!menuRef.current?.contains(e.target as Node)) onClose();
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("mousedown", onPointer);
        window.addEventListener("keydown", onKey);
        return () => {
            window.removeEventListener("mousedown", onPointer);
            window.removeEventListener("keydown", onKey);
        };
    }, [onClose, position]);

    if (!position) return null;

    const clampedX = Math.min(position.x, (typeof window !== "undefined" ? window.innerWidth : 1200) - 210);
    const clampedY = Math.min(position.y, (typeof window !== "undefined" ? window.innerHeight : 800) - 340);

    const hasNodes = selectedNodeIds.length > 0;
    const hasConns = selectedConnectorIds.length > 0;
    const singleNode = selectedNodeIds.length === 1 ? doc.nodes[selectedNodeIds[0]] : null;
    const singleConn = selectedConnectorIds.length === 1 ? doc.connectors[selectedConnectorIds[0]] : null;
    const isGrouped = selectedNodeIds.some((id) => !!doc.nodes[id]?.groupId);
    const allLocked =
        (hasNodes || hasConns) &&
        selectedNodeIds.every((id) => doc.nodes[id]?.locked) &&
        selectedConnectorIds.every((id) => doc.connectors[id]?.locked);

    const runAction = (fn: () => void) => {
        fn();
        onClose();
    };

    return (
        <div
            ref={menuRef}
            role="menu"
            aria-label="Canvas context menu"
            className={cn(
                "fixed z-50 w-52 overflow-hidden rounded-xl border p-1.5 shadow-2xl",
                "border-black/10 bg-[color-mix(in_srgb,var(--surface)_96%,transparent)] backdrop-blur-xl",
                "dark:border-white/12"
            )}
            style={{ left: Math.max(8, clampedX), top: Math.max(8, clampedY) }}
        >
            {singleNode && singleNode.text && !singleNode.locked && (
                <MenuItem
                    icon={Pencil}
                    label="Edit Text"
                    shortcut="Enter"
                    onClick={() => runAction(() => setEditingNodeId(singleNode.id))}
                />
            )}
            {singleConn && !singleConn.locked && (
                <MenuItem
                    icon={Pencil}
                    label="Edit Connector Label"
                    onClick={() => runAction(() => setEditingConnectorId(singleConn.id))}
                />
            )}
            {singleNode?.kind === "image" && !singleNode.locked && (
                <MenuItem
                    icon={Crop}
                    label="Crop Image"
                    onClick={() => runAction(() => setCropNodeId(singleNode.id))}
                />
            )}

            {hasNodes && (
                <>
                    <MenuItem
                        icon={Copy}
                        label="Duplicate"
                        shortcut="Ctrl+D"
                        onClick={() =>
                            runAction(() => {
                                pushHistorySnapshot(diagramId, doc);
                                const res = duplicateNodesInDocument(doc, selectedNodeIds);
                                onCommitDocument(res.doc, false);
                                setSelection(res.newNodeIds, res.newConnectorIds);
                            })
                        }
                    />
                    <MenuItem
                        icon={Copy}
                        label="Copy"
                        shortcut="Ctrl+C"
                        onClick={() =>
                            runAction(() => {
                                const nodesToCopy = selectedNodeIds
                                    .map((id) => doc.nodes[id])
                                    .filter(Boolean);
                                setClipboard({
                                    nodes: nodesToCopy,
                                    connectors: [],
                                    assets: doc.assets,
                                });
                            })
                        }
                    />
                    <MenuItem
                        icon={Scissors}
                        label="Cut"
                        shortcut="Ctrl+X"
                        onClick={() =>
                            runAction(() => {
                                const nodesToCopy = selectedNodeIds
                                    .map((id) => doc.nodes[id])
                                    .filter(Boolean);
                                setClipboard({
                                    nodes: nodesToCopy,
                                    connectors: [],
                                    assets: doc.assets,
                                });
                                pushHistorySnapshot(diagramId, doc);
                                onCommitDocument(
                                    deleteSelectionFromDocument(doc, selectedNodeIds, []),
                                    false
                                );
                                clearSelection();
                            })
                        }
                    />
                </>
            )}

            {clipboard && clipboard.nodes.length > 0 && (
                <MenuItem
                    icon={ClipboardPaste}
                    label="Paste"
                    shortcut="Ctrl+V"
                    onClick={() =>
                        runAction(() => {
                            pushHistorySnapshot(diagramId, doc);
                            const nextNodes = { ...doc.nodes };
                            const nextOrder = [...doc.nodeOrder];
                            const newIds: string[] = [];
                            for (const n of clipboard.nodes) {
                                const nid = createDiagramId("node");
                                nextNodes[nid] = {
                                    ...n,
                                    id: nid,
                                    x: n.x + 28,
                                    y: n.y + 28,
                                    groupId: undefined,
                                    locked: false,
                                };
                                nextOrder.push(nid);
                                newIds.push(nid);
                            }
                            onCommitDocument(
                                { ...doc, nodes: nextNodes, nodeOrder: nextOrder },
                                false
                            );
                            setSelectedNodes(newIds);
                        })
                    }
                />
            )}

            {hasNodes && (
                <>
                    <div className="my-1 h-px bg-black/6 dark:bg-white/8" />
                    <MenuItem
                        icon={ArrowUpToLine}
                        label="Bring to Front"
                        onClick={() =>
                            runAction(() => {
                                pushHistorySnapshot(diagramId, doc);
                                onCommitDocument(
                                    reorderNodesInDocument(doc, selectedNodeIds, "front"),
                                    false
                                );
                            })
                        }
                    />
                    <MenuItem
                        icon={ArrowDownToLine}
                        label="Send to Back"
                        onClick={() =>
                            runAction(() => {
                                pushHistorySnapshot(diagramId, doc);
                                onCommitDocument(
                                    reorderNodesInDocument(doc, selectedNodeIds, "back"),
                                    false
                                );
                            })
                        }
                    />
                </>
            )}

            {selectedNodeIds.length >= 2 && (
                <MenuItem
                    icon={Group}
                    label="Group"
                    shortcut="Ctrl+G"
                    onClick={() =>
                        runAction(() => {
                            pushHistorySnapshot(diagramId, doc);
                            onCommitDocument(groupNodesInDocument(doc, selectedNodeIds), false);
                        })
                    }
                />
            )}

            {isGrouped && (
                <MenuItem
                    icon={Ungroup}
                    label="Ungroup"
                    shortcut="Ctrl+Shift+G"
                    onClick={() =>
                        runAction(() => {
                            pushHistorySnapshot(diagramId, doc);
                            onCommitDocument(ungroupNodesInDocument(doc, selectedNodeIds), false);
                        })
                    }
                />
            )}

            {(hasNodes || hasConns) && (
                <>
                    <MenuItem
                        icon={allLocked ? Unlock : Lock}
                        label={allLocked ? "Unlock" : "Lock"}
                        shortcut="Ctrl+L"
                        onClick={() =>
                            runAction(() => {
                                pushHistorySnapshot(diagramId, doc);
                                onCommitDocument(
                                    toggleLockOnSelection(doc, selectedNodeIds, selectedConnectorIds),
                                    false
                                );
                            })
                        }
                    />
                    <div className="my-1 h-px bg-black/6 dark:bg-white/8" />
                    <MenuItem
                        icon={Trash2}
                        label="Delete"
                        shortcut="Del"
                        danger
                        onClick={() =>
                            runAction(() => {
                                pushHistorySnapshot(diagramId, doc);
                                onCommitDocument(
                                    deleteSelectionFromDocument(
                                        doc,
                                        selectedNodeIds,
                                        selectedConnectorIds
                                    ),
                                    false
                                );
                                clearSelection();
                            })
                        }
                    />
                </>
            )}

            {!hasNodes && !hasConns && !clipboard && (
                <p className="px-2.5 py-2 text-xs text-[#141414]/45 dark:text-white/45">
                    Select an object to see actions
                </p>
            )}
        </div>
    );
}

function MenuItem({
    icon: Icon,
    label,
    shortcut,
    danger,
    onClick,
}: {
    icon: React.ElementType;
    label: string;
    shortcut?: string;
    danger?: boolean;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            role="menuitem"
            onClick={onClick}
            className={cn(
                "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors",
                danger
                    ? "text-[#EA2143] hover:bg-[#EA2143]/10"
                    : "text-[#141414]/80 hover:bg-[#1856FF]/8 hover:text-[#1856FF] dark:text-white/80 dark:hover:text-[#7ab0ff]"
            )}
        >
            <Icon className="size-3.5 shrink-0" aria-hidden />
            <span className="flex-1">{label}</span>
            {shortcut && (
                <span className="font-mono text-[10px] opacity-45">{shortcut}</span>
            )}
        </button>
    );
}
