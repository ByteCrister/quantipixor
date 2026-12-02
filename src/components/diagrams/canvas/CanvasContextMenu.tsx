"use client";

import React, { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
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
    createClipboardFromSelection,
    deleteSelectionFromDocument,
    duplicateNodesInDocument,
    groupNodesInDocument,
    hasMutableSelection,
    pasteClipboardIntoDocument,
    reorderNodesInDocument,
    toggleLockOnSelection,
    ungroupNodesInDocument,
} from "@/lib/diagrams/operations";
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
    const clearSelection = useVisualEditorStore((s) => s.clearSelection);
    const setClipboard = useVisualEditorStore((s) => s.setClipboard);
    const setEditingNodeId = useVisualEditorStore((s) => s.setEditingNodeId);
    const setEditingConnectorId = useVisualEditorStore((s) => s.setEditingConnectorId);
    const setCropNodeId = useVisualEditorStore((s) => s.setCropNodeId);
    const prevFocusRef = useRef<HTMLElement | null>(null);

    useEffect(() => {
        if (!position) return;
        prevFocusRef.current = document.activeElement as HTMLElement | null;
        const onPointer = (e: PointerEvent) => {
            const target = e.target as HTMLElement | null;
            if (menuRef.current?.contains(target)) return;
            if (target?.closest("[data-diagram-studio-root] svg")) {
                e.stopPropagation();
            }
            onClose();
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.stopPropagation();
                onClose();
                window.requestAnimationFrame(() => prevFocusRef.current?.focus?.());
            }
        };
        const raf = window.requestAnimationFrame(() => {
            const firstItem = menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
            firstItem?.focus();
        });
        window.addEventListener("pointerdown", onPointer, true);
        window.addEventListener("keydown", onKey);
        return () => {
            window.cancelAnimationFrame(raf);
            window.removeEventListener("pointerdown", onPointer, true);
            window.removeEventListener("keydown", onKey);
        };
    }, [onClose, position]);

    useLayoutEffect(() => {
        if (!position) return;
        const el = menuRef.current;
        if (!el) return;
        el.style.visibility = "hidden";
        const rect = el.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const margin = 8;
        const width = rect.width || 208;
        const height = rect.height || 120;
        const left =
            position.x + width + margin > vw
                ? Math.max(margin, position.x - width)
                : Math.max(margin, position.x);
        const top =
            position.y + height + margin > vh
                ? Math.max(margin, position.y - Math.min(height, position.y - margin))
                : Math.max(margin, position.y);
        el.style.left = `${left}px`;
        el.style.top = `${top}px`;
        el.style.maxHeight = `${Math.max(120, vh - margin * 2)}px`;
        el.style.visibility = "visible";
    }, [position, selectedNodeIds, selectedConnectorIds, clipboard]);

    if (!position || typeof document === "undefined") return null;

    const hasNodes = selectedNodeIds.length > 0;
    const hasConns = selectedConnectorIds.length > 0;
    const singleNode = selectedNodeIds.length === 1 ? doc.nodes[selectedNodeIds[0]] : null;
    const singleConn = selectedConnectorIds.length === 1 ? doc.connectors[selectedConnectorIds[0]] : null;
    const isGrouped = selectedNodeIds.some((id) => !!doc.nodes[id]?.groupId);
    const hasMutable = hasMutableSelection(doc, selectedNodeIds, selectedConnectorIds);
    const allLocked =
        (hasNodes || hasConns) &&
        selectedNodeIds.every((id) => doc.nodes[id]?.locked) &&
        selectedConnectorIds.every((id) => doc.connectors[id]?.locked);

    const runAction = (fn: () => void) => {
        fn();
        onClose();
    };

    return createPortal(
        <div
            ref={menuRef}
            data-canvas-context-menu
            data-lenis-prevent
            role="menu"
            aria-label="Canvas context menu"
            onKeyDown={(e) => {
                const items = Array.from(
                    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')
                );
                if (items.length === 0) return;
                const idx = items.indexOf(document.activeElement as HTMLButtonElement);
                if (e.key === "ArrowDown") {
                    e.preventDefault();
                    items[(idx + 1) % items.length].focus();
                } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    items[(idx - 1 + items.length) % items.length].focus();
                } else if (e.key === "Home") {
                    e.preventDefault();
                    items[0].focus();
                } else if (e.key === "End") {
                    e.preventDefault();
                    items[items.length - 1].focus();
                }
            }}
            className={cn(
                "fixed z-[9999] w-52 overflow-y-auto rounded-xl border p-1.5 shadow-2xl",
                "border-black/10 bg-[var(--surface)]",
                "dark:border-white/12"
            )}
            style={{ left: position.x, top: position.y, visibility: "hidden" }}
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
                                const payload = createClipboardFromSelection(doc, selectedNodeIds);
                                if (payload) setClipboard(payload);
                            })
                        }
                    />
                    <MenuItem
                        icon={Scissors}
                        label="Cut"
                        shortcut="Ctrl+X"
                        onClick={() =>
                            runAction(() => {
                                const payload = createClipboardFromSelection(doc, selectedNodeIds);
                                if (payload) {
                                    setClipboard(payload);
                                    if (
                                        hasMutableSelection(
                                            doc,
                                            selectedNodeIds,
                                            selectedConnectorIds
                                        )
                                    ) {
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
                                    }
                                }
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
                            const pasted = pasteClipboardIntoDocument(doc, clipboard, 28);
                            onCommitDocument(pasted.doc, false);
                            setSelection(pasted.newNodeIds, pasted.newConnectorIds);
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
                                const next = reorderNodesInDocument(doc, selectedNodeIds, "front");
                                if (next.nodeOrder.some((id, idx) => id !== doc.nodeOrder[idx])) {
                                    pushHistorySnapshot(diagramId, doc);
                                    onCommitDocument(next, false);
                                }
                            })
                        }
                    />
                    <MenuItem
                        icon={ArrowDownToLine}
                        label="Send to Back"
                        onClick={() =>
                            runAction(() => {
                                const next = reorderNodesInDocument(doc, selectedNodeIds, "back");
                                if (next.nodeOrder.some((id, idx) => id !== doc.nodeOrder[idx])) {
                                    pushHistorySnapshot(diagramId, doc);
                                    onCommitDocument(next, false);
                                }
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
                            const next = ungroupNodesInDocument(doc, selectedNodeIds);
                            if (next !== doc) {
                                pushHistorySnapshot(diagramId, doc);
                                onCommitDocument(next, false);
                            }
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
                    {hasMutable && (
                        <>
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
                </>
            )}

            {!hasNodes && !hasConns && !clipboard && (
                <p className="px-2.5 py-2 text-xs text-[#141414]/60 dark:text-white/60">
                    Select an object to see actions
                </p>
            )}
        </div>,
        document.body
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
