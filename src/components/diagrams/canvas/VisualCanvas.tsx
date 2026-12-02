"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
    DiagramNode,
    Point,
    Rect,
    ShapeId,
    VisualDiagramDocument,
} from "@/types/diagram.types";
import { useVisualEditorStore } from "@/store/visualEditorStore";
import {
    createConnector,
    createImageNode,
    createShapeNode,
    createTextNode,
} from "@/lib/diagrams/documentFactory";
import { getShapeDefinition, getShapeTextBounds } from "@/lib/diagrams/shapes/registry";
import {
    clamp,
    computeAlignmentGuides,
    findNearestPortOnNodes,
    getNodeAABB,
    getNodeCenter,
    getNodePortsWorld,
    getSelectionAABB,
    rectsIntersect,
    rotatePoint,
    snapToGridValue,
    unrotatePoint,
    type AlignmentGuide,
    type WorldPort,
} from "@/lib/diagrams/geometry/math";
import { routeConnector, isConnectorHidden } from "@/lib/diagrams/geometry/connectors";
import {
    createClipboardFromSelection,
    deleteSelectionFromDocument,
    duplicateNodesInDocument,
    expandSelectionWithGroups,
    groupNodesInDocument,
    hasMutableSelection,
    pasteClipboardIntoDocument,
    toggleLockOnSelection,
    ungroupNodesInDocument,
} from "@/lib/diagrams/operations";
import { ingestImageFileAsAsset } from "@/lib/diagrams/imageAssets";
import { toast } from "@/store/toastStore";
import { cn } from "@/lib/utils";
import { CanvasNodeItem } from "./CanvasNodeItem";
import { CanvasConnectorItem } from "./CanvasConnectorItem";
import { CanvasMinimap } from "./CanvasMinimap";

type ResizeHandleId = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

type GestureState =
    | { kind: "idle" }
    | { kind: "pan"; startClient: Point; startPan: Point }
    | { kind: "marquee"; startWorld: Point; currentWorld: Point; additive: boolean }
    | {
          kind: "drag-nodes";
          startWorld: Point;
          snapshot: VisualDiagramDocument;
          nodeIds: string[];
          initialPositions: Record<string, Point>;
          moved: boolean;
      }
    | {
          kind: "resize-node";
          handle: ResizeHandleId;
          snapshot: VisualDiagramDocument;
          node: DiagramNode;
          startWorld: Point;
          lockAspect: boolean;
          moved: boolean;
      }
    | {
          kind: "rotate-node";
          snapshot: VisualDiagramDocument;
          node: DiagramNode;
          center: Point;
          startAngle: number;
          initialRotation: number;
          moved: boolean;
      }
    | {
          kind: "draw-connector";
          source: { nodeId?: string; portId?: string; x: number; y: number };
          currentWorld: Point;
          snapTarget: { nodeId: string; port: WorldPort } | null;
      }
    | {
          kind: "drag-connector-end";
          connectorId: string;
          end: "source" | "target";
          snapshot: VisualDiagramDocument;
          currentWorld: Point;
          snapTarget: { nodeId: string; port: WorldPort } | null;
          moved: boolean;
      }
    | {
          kind: "drag-waypoint";
          connectorId: string;
          waypointIndex: number;
          snapshot: VisualDiagramDocument;
          moved: boolean;
      };

interface VisualCanvasProps {
    diagramId: string;
    doc: VisualDiagramDocument;
    onCommitDocument: (nextDoc: VisualDiagramDocument, pushHistory?: boolean) => void;
    onViewportChange: (viewport: VisualDiagramDocument["viewport"]) => void;
    onOpenContextMenu: (coords: { x: number; y: number }) => void;
    onFitToScreenRef?: React.MutableRefObject<(() => void) | null>;
}

const RESIZE_HANDLES: { id: ResizeHandleId; nx: number; ny: number; angleDeg: number }[] = [
    { id: "nw", nx: 0, ny: 0, angleDeg: 135 },
    { id: "n", nx: 0.5, ny: 0, angleDeg: 90 },
    { id: "ne", nx: 1, ny: 0, angleDeg: 45 },
    { id: "e", nx: 1, ny: 0.5, angleDeg: 0 },
    { id: "se", nx: 1, ny: 1, angleDeg: 135 },
    { id: "s", nx: 0.5, ny: 1, angleDeg: 90 },
    { id: "sw", nx: 0, ny: 1, angleDeg: 45 },
    { id: "w", nx: 0, ny: 0.5, angleDeg: 0 },
];

function getRotatedResizeCursor(baseAngleDeg: number, rotationDeg: number): string {
    const norm = (((baseAngleDeg + rotationDeg) % 180) + 180) % 180;
    if (norm < 22.5 || norm >= 157.5) return "ew-resize";
    if (norm < 67.5) return "nesw-resize";
    if (norm < 112.5) return "ns-resize";
    return "nwse-resize";
}

function getCardinalStemOffset(dir: "top" | "right" | "bottom" | "left", dist: number): Point {
    switch (dir) {
        case "top":
            return { x: 0, y: -dist };
        case "right":
            return { x: dist, y: 0 };
        case "bottom":
            return { x: 0, y: dist };
        case "left":
            return { x: -dist, y: 0 };
    }
}

function InlineNodeTextOverlay({
    initialContent,
    commitOnPlainEnter,
    style,
    onCommit,
    onCancel,
}: {
    initialContent: string;
    commitOnPlainEnter: boolean;
    style: React.CSSProperties;
    onCommit: (nextContent: string) => void;
    onCancel: () => void;
}) {
    const [draft, setDraft] = useState(initialContent);
    const cancelledRef = useRef(false);

    return (
        <textarea
            autoFocus
            data-inline-editor
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
                if (!cancelledRef.current) onCommit(draft);
            }}
            onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.key === "Escape") {
                    e.stopPropagation();
                    cancelledRef.current = true;
                    onCancel();
                } else if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    (commitOnPlainEnter || e.ctrlKey || e.metaKey)
                ) {
                    e.preventDefault();
                    e.stopPropagation();
                    cancelledRef.current = true;
                    onCommit(draft);
                }
            }}
            aria-label="Edit node text"
            className="absolute z-40 resize-none overflow-y-auto rounded-md border-2 border-[#1856FF] bg-white/95 px-2 py-1 text-slate-900 shadow-md outline-none"
            style={style}
        />
    );
}

function InlineConnectorLabelOverlay({
    initialContent,
    style,
    onCommit,
    onCancel,
}: {
    initialContent: string;
    style: React.CSSProperties;
    onCommit: (nextContent: string) => void;
    onCancel: () => void;
}) {
    const [draft, setDraft] = useState(initialContent);
    const cancelledRef = useRef(false);

    return (
        <input
            autoFocus
            data-inline-editor
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
                if (!cancelledRef.current) onCommit(draft);
            }}
            onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.key === "Enter") {
                    e.preventDefault();
                    e.stopPropagation();
                    cancelledRef.current = true;
                    onCommit(draft);
                } else if (e.key === "Escape") {
                    e.stopPropagation();
                    cancelledRef.current = true;
                    onCancel();
                }
            }}
            placeholder="Connector label..."
            aria-label="Edit connector label"
            className="absolute z-40 w-36 -translate-x-1/2 -translate-y-1/2 rounded-md border-2 border-[#1856FF] bg-white px-2 py-1 text-center text-xs font-semibold text-slate-900 shadow-lg outline-none"
            style={style}
        />
    );
}

export function VisualCanvas({
    diagramId,
    doc,
    onCommitDocument,
    onViewportChange,
    onOpenContextMenu,
    onFitToScreenRef,
}: VisualCanvasProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const svgRef = useRef<SVGSVGElement>(null);
    const gestureRef = useRef<GestureState>({ kind: "idle" });
    const touchPointsRef = useRef<Map<number, Point>>(new Map());
    const pinchLastRef = useRef<{ dist: number; mid: Point } | null>(null);
    const rafRef = useRef<number | null>(null);
    const pendingFrameFn = useRef<(() => void) | null>(null);
    const vpFlushTimerRef = useRef<number | null>(null);

    const [draftDoc, setDraftDoc] = useState<VisualDiagramDocument | null>(null);
    const draftDocRef = useRef<VisualDiagramDocument | null>(null);
    const updateDraft = useCallback((next: VisualDiagramDocument | null) => {
        draftDocRef.current = next;
        setDraftDoc(next);
    }, []);

    const [vpOverride, setVpOverride] = useState<{
        diagramId: string;
        fromDocVp: VisualDiagramDocument["viewport"];
        vp: VisualDiagramDocument["viewport"];
    } | null>(null);

    const [viewportSize, setViewportSize] = useState({ width: 960, height: 640 });
    const [marqueeRect, setMarqueeRect] = useState<Rect | null>(null);
    const [guides, setGuides] = useState<AlignmentGuide[]>([]);
    const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
    const [hoveredPort, setHoveredPort] = useState<{ nodeId: string; portId: string } | null>(null);
    const [spacePressed, setSpacePressed] = useState(false);
    const [isPanning, setIsPanning] = useState(false);
    const [connectorPreview, setConnectorPreview] = useState<{
        start: Point;
        end: Point;
        snapPort: WorldPort | null;
    } | null>(null);

    const selectedNodeIds = useVisualEditorStore((s) => s.selectedNodeIds);
    const selectedConnectorIds = useVisualEditorStore((s) => s.selectedConnectorIds);
    const activeTool = useVisualEditorStore((s) => s.activeTool);
    const connectorDefaults = useVisualEditorStore((s) => s.connectorDefaults);
    const editingNodeId = useVisualEditorStore((s) => s.editingNodeId);
    const editingConnectorId = useVisualEditorStore((s) => s.editingConnectorId);
    const showMinimap = useVisualEditorStore((s) => s.showMinimap);

    const setSelection = useVisualEditorStore((s) => s.setSelection);
    const setSelectedNodes = useVisualEditorStore((s) => s.setSelectedNodes);
    const toggleNodeSelection = useVisualEditorStore((s) => s.toggleNodeSelection);
    const setSelectedConnectors = useVisualEditorStore((s) => s.setSelectedConnectors);
    const clearSelection = useVisualEditorStore((s) => s.clearSelection);
    const setActiveTool = useVisualEditorStore((s) => s.setActiveTool);
    const setEditingNodeId = useVisualEditorStore((s) => s.setEditingNodeId);
    const setEditingConnectorId = useVisualEditorStore((s) => s.setEditingConnectorId);
    const pushHistorySnapshot = useVisualEditorStore((s) => s.pushHistorySnapshot);
    const undoDocument = useVisualEditorStore((s) => s.undoDocument);
    const redoDocument = useVisualEditorStore((s) => s.redoDocument);
    const setClipboard = useVisualEditorStore((s) => s.setClipboard);

    const activeDocBase = draftDoc ?? doc;
    const isVpOverrideActive =
        vpOverride !== null &&
        vpOverride.diagramId === diagramId &&
        vpOverride.fromDocVp === doc.viewport;
    const effectiveViewport = isVpOverrideActive ? vpOverride.vp : activeDocBase.viewport;
    const activeDoc = useMemo(
        () =>
            effectiveViewport === activeDocBase.viewport
                ? activeDocBase
                : { ...activeDocBase, viewport: effectiveViewport },
        [activeDocBase, effectiveViewport]
    );

    const docRef = useRef(activeDoc);
    const persistedVpRef = useRef(doc.viewport);
    const liveVpRef = useRef(effectiveViewport);

    useEffect(() => {
        docRef.current = activeDoc;
        persistedVpRef.current = doc.viewport;
        liveVpRef.current = effectiveViewport;
    }, [activeDoc, doc.viewport, effectiveViewport]);

    const applyLiveViewport = useCallback(
        (nextVp: VisualDiagramDocument["viewport"], immediate = false) => {
            liveVpRef.current = nextVp;
            docRef.current = { ...docRef.current, viewport: nextVp };
            setVpOverride({
                diagramId,
                fromDocVp: persistedVpRef.current,
                vp: nextVp,
            });
            if (vpFlushTimerRef.current !== null) {
                window.clearTimeout(vpFlushTimerRef.current);
                vpFlushTimerRef.current = null;
            }
            if (immediate) {
                onViewportChange(nextVp);
            } else {
                vpFlushTimerRef.current = window.setTimeout(() => {
                    vpFlushTimerRef.current = null;
                    onViewportChange(liveVpRef.current);
                }, 220);
            }
        },
        [diagramId, onViewportChange]
    );

    const commitWithViewport = useCallback(
        (nextDoc: VisualDiagramDocument, pushHistory = false) => {
            if (vpFlushTimerRef.current !== null) {
                window.clearTimeout(vpFlushTimerRef.current);
                vpFlushTimerRef.current = null;
            }
            const vp = liveVpRef.current;
            const merged = nextDoc.viewport === vp ? nextDoc : { ...nextDoc, viewport: vp };
            onCommitDocument(merged, pushHistory);
        },
        [onCommitDocument]
    );

    const scheduleRaf = useCallback((fn: () => void) => {
        pendingFrameFn.current = fn;
        if (rafRef.current !== null) return;
        rafRef.current = requestAnimationFrame(() => {
            rafRef.current = null;
            const run = pendingFrameFn.current;
            pendingFrameFn.current = null;
            run?.();
        });
    }, []);

    useEffect(() => {
        return () => {
            if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
            if (vpFlushTimerRef.current !== null) {
                window.clearTimeout(vpFlushTimerRef.current);
            }
        };
    }, []);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const ro = new ResizeObserver((entries) => {
            const rect = entries[0].contentRect;
            setViewportSize((prev) =>
                Math.abs(prev.width - rect.width) > 2 || Math.abs(prev.height - rect.height) > 2
                    ? { width: rect.width, height: rect.height }
                    : prev
            );
        });
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    const screenToWorld = useCallback((clientX: number, clientY: number): Point => {
        const el = containerRef.current;
        const vp = liveVpRef.current;
        if (!el) return { x: clientX, y: clientY };
        const rect = el.getBoundingClientRect();
        return {
            x: (clientX - rect.left - vp.x) / vp.zoom,
            y: (clientY - rect.top - vp.y) / vp.zoom,
        };
    }, []);

    const fitToScreen = useCallback(() => {
        const current = docRef.current;
        const nodes = current.nodeOrder.map((id) => current.nodes[id]).filter(Boolean);
        if (nodes.length === 0) {
            applyLiveViewport({ x: 80, y: 60, zoom: 1 }, true);
            return;
        }
        const aabb = getSelectionAABB(nodes);
        if (!aabb) return;
        const pad = 64;
        const availW = Math.max(200, viewportSize.width - pad * 2);
        const availH = Math.max(200, viewportSize.height - pad * 2);
        const nextZoom = clamp(Math.min(availW / aabb.width, availH / aabb.height, 1.5), 0.15, 3);
        const nextX = (viewportSize.width - aabb.width * nextZoom) / 2 - aabb.x * nextZoom;
        const nextY = (viewportSize.height - aabb.height * nextZoom) / 2 - aabb.y * nextZoom;
        applyLiveViewport({ x: nextX, y: nextY, zoom: nextZoom }, true);
    }, [applyLiveViewport, viewportSize.height, viewportSize.width]);

    useEffect(() => {
        if (onFitToScreenRef) {
            onFitToScreenRef.current = fitToScreen;
        }
    }, [fitToScreen, onFitToScreenRef]);

    // Wheel zoom (Ctrl/Cmd) & 2D scroll pan
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const onWheel = (e: WheelEvent) => {
            if (
                !e.ctrlKey &&
                !e.metaKey &&
                e.target instanceof HTMLElement &&
                e.target.closest("[data-inline-editor]")
            ) {
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            const currentVp = liveVpRef.current;
            const rect = el.getBoundingClientRect();

            if (e.ctrlKey || e.metaKey) {
                const mouseX = e.clientX - rect.left;
                const mouseY = e.clientY - rect.top;
                const factor = e.deltaY > 0 ? 0.9 : 1.1;
                const nextZoom = clamp(+(currentVp.zoom * factor).toFixed(3), 0.1, 4);
                if (nextZoom === currentVp.zoom) return;
                const worldX = (mouseX - currentVp.x) / currentVp.zoom;
                const worldY = (mouseY - currentVp.y) / currentVp.zoom;
                applyLiveViewport({
                    zoom: nextZoom,
                    x: mouseX - worldX * nextZoom,
                    y: mouseY - worldY * nextZoom,
                });
            } else {
                const dx = e.shiftKey && e.deltaX === 0 ? -e.deltaY : -e.deltaX;
                const dy = e.shiftKey && e.deltaX === 0 ? 0 : -e.deltaY;
                applyLiveViewport({
                    ...currentVp,
                    x: currentVp.x + dx,
                    y: currentVp.y + dy,
                });
            }
        };
        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    }, [applyLiveViewport]);

    // Global keyboard shortcuts for visual canvas
    useEffect(() => {
        const isInteractiveTarget = (el: EventTarget | null): boolean => {
            if (!(el instanceof HTMLElement)) return false;
            const tag = el.tagName;
            if (
                tag === "INPUT" ||
                tag === "TEXTAREA" ||
                tag === "SELECT" ||
                tag === "BUTTON" ||
                tag === "A" ||
                tag === "SUMMARY" ||
                el.isContentEditable
            ) {
                return true;
            }
            const role = el.getAttribute("role");
            return (
                role === "button" ||
                role === "menuitem" ||
                role === "menuitemradio" ||
                role === "radio" ||
                role === "tab" ||
                role === "slider" ||
                role === "checkbox" ||
                role === "separator"
            );
        };

        const hasOpenOverlay = (): boolean =>
            !!document.querySelector(
                '[role="dialog"], [role="alertdialog"], [data-diagram-dropdown-portal], [data-canvas-context-menu]'
            );

        const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target;
            if (isInteractiveTarget(target) || hasOpenOverlay()) return;
            if (
                target instanceof HTMLElement &&
                target !== document.body &&
                !target.closest("[data-diagram-studio-root]")
            ) {
                return;
            }

            if (e.code === "Space") {
                e.preventDefault();
                setSpacePressed(true);
                return;
            }

            const state = useVisualEditorStore.getState();
            const current = docRef.current;
            const mod = e.ctrlKey || e.metaKey;

            if (mod && e.key.toLowerCase() === "z") {
                e.preventDefault();
                if (e.shiftKey) {
                    const redone = redoDocument(diagramId, current);
                    if (redone) commitWithViewport(redone, false);
                } else {
                    const undone = undoDocument(diagramId, current);
                    if (undone) commitWithViewport(undone, false);
                }
                return;
            }
            if (mod && e.key.toLowerCase() === "y") {
                e.preventDefault();
                const redone = redoDocument(diagramId, current);
                if (redone) commitWithViewport(redone, false);
                return;
            }
            if (mod && e.key.toLowerCase() === "a") {
                e.preventDefault();
                setSelection([...current.nodeOrder], [...current.connectorOrder]);
                return;
            }
            if (mod && e.key.toLowerCase() === "d") {
                e.preventDefault();
                if (state.selectedNodeIds.length > 0) {
                    pushHistorySnapshot(diagramId, current);
                    const res = duplicateNodesInDocument(current, state.selectedNodeIds);
                    commitWithViewport(res.doc, false);
                    setSelection(res.newNodeIds, res.newConnectorIds);
                }
                return;
            }
            if (mod && e.key.toLowerCase() === "c") {
                const payload = createClipboardFromSelection(current, state.selectedNodeIds);
                if (payload) {
                    setClipboard(payload);
                    toast({ variant: "info", message: `Copied ${payload.nodes.length} item(s).` });
                }
                return;
            }
            if (mod && e.key.toLowerCase() === "x") {
                const payload = createClipboardFromSelection(current, state.selectedNodeIds);
                if (payload) {
                    setClipboard(payload);
                    if (hasMutableSelection(current, state.selectedNodeIds, state.selectedConnectorIds)) {
                        pushHistorySnapshot(diagramId, current);
                        commitWithViewport(
                            deleteSelectionFromDocument(current, state.selectedNodeIds, state.selectedConnectorIds),
                            false
                        );
                        clearSelection();
                    }
                }
                return;
            }
            if (mod && e.key.toLowerCase() === "v" && state.clipboard) {
                e.preventDefault();
                if (state.clipboard.nodes.length === 0) return;
                pushHistorySnapshot(diagramId, current);
                const pasted = pasteClipboardIntoDocument(current, state.clipboard, 32);
                commitWithViewport(pasted.doc, false);
                setSelection(pasted.newNodeIds, pasted.newConnectorIds);
                return;
            }
            if (mod && e.key.toLowerCase() === "g") {
                e.preventDefault();
                if (e.shiftKey) {
                    const nextDoc = ungroupNodesInDocument(current, state.selectedNodeIds);
                    if (nextDoc !== current) {
                        pushHistorySnapshot(diagramId, current);
                        commitWithViewport(nextDoc, false);
                    }
                } else if (state.selectedNodeIds.length >= 2) {
                    pushHistorySnapshot(diagramId, current);
                    commitWithViewport(groupNodesInDocument(current, state.selectedNodeIds), false);
                }
                return;
            }
            if (mod && e.key.toLowerCase() === "l") {
                e.preventDefault();
                if (state.selectedNodeIds.length > 0 || state.selectedConnectorIds.length > 0) {
                    pushHistorySnapshot(diagramId, current);
                    commitWithViewport(
                        toggleLockOnSelection(current, state.selectedNodeIds, state.selectedConnectorIds),
                        false
                    );
                }
                return;
            }
            if (mod && e.key === "0") {
                e.preventDefault();
                fitToScreen();
                return;
            }
            if (mod && e.key === "1") {
                e.preventDefault();
                applyLiveViewport({ ...liveVpRef.current, zoom: 1 }, true);
                return;
            }
            if (mod && (e.key === "=" || e.key === "+")) {
                e.preventDefault();
                applyLiveViewport(
                    {
                        ...liveVpRef.current,
                        zoom: clamp(+(liveVpRef.current.zoom + 0.15).toFixed(2), 0.1, 4),
                    },
                    true
                );
                return;
            }
            if (mod && (e.key === "-" || e.key === "_")) {
                e.preventDefault();
                applyLiveViewport(
                    {
                        ...liveVpRef.current,
                        zoom: clamp(+(liveVpRef.current.zoom - 0.15).toFixed(2), 0.1, 4),
                    },
                    true
                );
                return;
            }

            if (e.key === "Delete" || e.key === "Backspace") {
                if (hasMutableSelection(current, state.selectedNodeIds, state.selectedConnectorIds)) {
                    e.preventDefault();
                    pushHistorySnapshot(diagramId, current);
                    commitWithViewport(
                        deleteSelectionFromDocument(current, state.selectedNodeIds, state.selectedConnectorIds),
                        false
                    );
                    clearSelection();
                }
                return;
            }

            if (
                e.key === "ArrowUp" ||
                e.key === "ArrowDown" ||
                e.key === "ArrowLeft" ||
                e.key === "ArrowRight"
            ) {
                if (state.selectedNodeIds.length > 0) {
                    e.preventDefault();
                    const step = e.shiftKey ? 10 : 1;
                    const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
                    const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
                    const nextNodes = { ...current.nodes };
                    let changed = false;
                    for (const id of state.selectedNodeIds) {
                        const n = nextNodes[id];
                        if (n && !n.locked) {
                            nextNodes[id] = { ...n, x: n.x + dx, y: n.y + dy };
                            changed = true;
                        }
                    }
                    if (changed) {
                        pushHistorySnapshot(diagramId, current);
                        commitWithViewport({ ...current, nodes: nextNodes }, false);
                    }
                }
                return;
            }

            if (e.key === "Escape") {
                if (gestureRef.current.kind !== "idle") {
                    gestureRef.current = { kind: "idle" };
                    updateDraft(null);
                    setIsPanning(false);
                    setMarqueeRect(null);
                    setGuides([]);
                    setConnectorPreview(null);
                    return;
                }
                setEditingNodeId(null);
                setEditingConnectorId(null);
                clearSelection();
                setActiveTool("select");
                return;
            }

            if (!mod) {
                const lower = e.key.toLowerCase();
                if (lower === "v") setActiveTool("select");
                else if (lower === "h") setActiveTool("pan");
                else if (lower === "c") setActiveTool("connector");
                else if (lower === "t") setActiveTool("text");
                else if (e.key === "Enter" && state.selectedNodeIds.length === 1) {
                    const node = current.nodes[state.selectedNodeIds[0]];
                    if (node && node.text && !node.locked) {
                        e.preventDefault();
                        setEditingNodeId(node.id);
                    }
                }
            }
        };

        const onKeyUp = (e: KeyboardEvent) => {
            if (e.code === "Space") {
                setSpacePressed(false);
            }
        };

        const onWindowBlur = () => {
            setSpacePressed(false);
            touchPointsRef.current.clear();
            pinchLastRef.current = null;
            if (gestureRef.current.kind !== "idle") {
                gestureRef.current = { kind: "idle" };
                updateDraft(null);
                setIsPanning(false);
                setMarqueeRect(null);
                setGuides([]);
                setConnectorPreview(null);
            }
        };

        window.addEventListener("keydown", onKeyDown);
        window.addEventListener("keyup", onKeyUp);
        window.addEventListener("blur", onWindowBlur);
        return () => {
            window.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("blur", onWindowBlur);
        };
    }, [
        applyLiveViewport,
        clearSelection,
        commitWithViewport,
        diagramId,
        fitToScreen,
        pushHistorySnapshot,
        redoDocument,
        setActiveTool,
        setClipboard,
        setEditingConnectorId,
        setEditingNodeId,
        setSelection,
        undoDocument,
        updateDraft,
    ]);

    // Paste system clipboard images onto canvas
    useEffect(() => {
        const onPaste = async (e: ClipboardEvent) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            const imageItem = Array.from(items).find((it) => it.type.startsWith("image/"));
            if (!imageItem) return;
            const file = imageItem.getAsFile();
            if (!file) return;
            e.preventDefault();
            try {
                const snapshot = docRef.current;
                const asset = await ingestImageFileAsAsset(file, snapshot.assets);
                const latest = docRef.current;
                const vp = liveVpRef.current;
                const maxW = 320;
                const scale = Math.min(1, maxW / asset.naturalWidth);
                const w = Math.max(60, Math.round(asset.naturalWidth * scale));
                const h = Math.max(40, Math.round(asset.naturalHeight * scale));
                const centerWorld = {
                    x: (viewportSize.width / 2 - vp.x) / vp.zoom - w / 2,
                    y: (viewportSize.height / 2 - vp.y) / vp.zoom - h / 2,
                };
                const imgNode = createImageNode({
                    assetId: asset.id,
                    name: asset.name,
                    x: centerWorld.x,
                    y: centerWorld.y,
                    width: w,
                    height: h,
                });
                pushHistorySnapshot(diagramId, latest);
                commitWithViewport(
                    {
                        ...latest,
                        assets: { ...latest.assets, [asset.id]: asset },
                        nodes: { ...latest.nodes, [imgNode.id]: imgNode },
                        nodeOrder: [...latest.nodeOrder, imgNode.id],
                    },
                    false
                );
                setSelectedNodes([imgNode.id]);
                toast({ variant: "success", message: "Image pasted onto canvas." });
            } catch (err) {
                toast({
                    variant: "error",
                    message: err instanceof Error ? err.message : "Could not paste image.",
                });
            }
        };
        window.addEventListener("paste", onPaste);
        return () => window.removeEventListener("paste", onPaste);
    }, [commitWithViewport, diagramId, pushHistorySnapshot, setSelectedNodes, viewportSize.height, viewportSize.width]);

    const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
        if (editingNodeId || editingConnectorId) return;

        if (e.pointerType === "touch") {
            touchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (touchPointsRef.current.size === 2) {
                e.preventDefault();
                const pts = Array.from(touchPointsRef.current.values());
                pinchLastRef.current = {
                    dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1,
                    mid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
                };
                gestureRef.current = { kind: "idle" };
                updateDraft(null);
                setMarqueeRect(null);
                setGuides([]);
                setConnectorPreview(null);
                setIsPanning(true);
                return;
            }
        }

        // Middle mouse, space+drag, or Pan tool
        if (e.button === 1 || spacePressed || activeTool === "pan") {
            e.preventDefault();
            svgRef.current?.focus({ preventScroll: true });
            e.currentTarget.setPointerCapture(e.pointerId);
            setIsPanning(true);
            gestureRef.current = {
                kind: "pan",
                startClient: { x: e.clientX, y: e.clientY },
                startPan: { x: liveVpRef.current.x, y: liveVpRef.current.y },
            };
            return;
        }

        if (e.button !== 0) return;
        const worldPt = screenToWorld(e.clientX, e.clientY);

        if (activeTool === "text") {
            e.preventDefault();
            const current = docRef.current;
            const textNode = createTextNode({
                x: current.canvas.snapToGrid
                    ? snapToGridValue(worldPt.x - 80, current.canvas.gridSize)
                    : worldPt.x - 80,
                y: current.canvas.snapToGrid
                    ? snapToGridValue(worldPt.y - 20, current.canvas.gridSize)
                    : worldPt.y - 20,
            });
            pushHistorySnapshot(diagramId, current);
            commitWithViewport(
                {
                    ...current,
                    nodes: { ...current.nodes, [textNode.id]: textNode },
                    nodeOrder: [...current.nodeOrder, textNode.id],
                },
                false
            );
            setSelectedNodes([textNode.id]);
            setEditingNodeId(textNode.id);
            setActiveTool("select");
            return;
        }

        svgRef.current?.focus({ preventScroll: true });

        if (activeTool === "connector") {
            const current = docRef.current;
            const visibleNodes = current.nodeOrder
                .map((id) => current.nodes[id])
                .filter((n): n is DiagramNode => !!n && !n.hidden);
            const portHit = findNearestPortOnNodes(visibleNodes, worldPt, 20 / liveVpRef.current.zoom);
            e.currentTarget.setPointerCapture(e.pointerId);
            gestureRef.current = {
                kind: "draw-connector",
                source: portHit
                    ? {
                          nodeId: portHit.nodeId,
                          portId: portHit.port.id,
                          x: portHit.port.x,
                          y: portHit.port.y,
                      }
                    : { x: worldPt.x, y: worldPt.y },
                currentWorld: worldPt,
                snapTarget: null,
            };
            return;
        }

        // Start marquee selection on empty canvas
        if (!e.shiftKey) {
            clearSelection();
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        gestureRef.current = {
            kind: "marquee",
            startWorld: worldPt,
            currentWorld: worldPt,
            additive: e.shiftKey,
        };
    };

    const handleNodePointerDown = useCallback(
        (e: React.PointerEvent, nodeId: string) => {
            if (e.button === 1 || spacePressed || activeTool === "pan") return;
            e.stopPropagation();

            const current = docRef.current;
            const node = current.nodes[nodeId];
            if (!node) return;

            if (activeTool === "text") {
                e.preventDefault();
                if (node.kind === "text" && !node.locked) {
                    setSelectedNodes([node.id]);
                    setEditingNodeId(node.id);
                    setActiveTool("select");
                    return;
                }
                const worldPt = screenToWorld(e.clientX, e.clientY);
                const textNode = createTextNode({
                    x: current.canvas.snapToGrid
                        ? snapToGridValue(worldPt.x - 80, current.canvas.gridSize)
                        : worldPt.x - 80,
                    y: current.canvas.snapToGrid
                        ? snapToGridValue(worldPt.y - 20, current.canvas.gridSize)
                        : worldPt.y - 20,
                });
                pushHistorySnapshot(diagramId, current);
                commitWithViewport(
                    {
                        ...current,
                        nodes: { ...current.nodes, [textNode.id]: textNode },
                        nodeOrder: [...current.nodeOrder, textNode.id],
                    },
                    false
                );
                setSelectedNodes([textNode.id]);
                setEditingNodeId(textNode.id);
                setActiveTool("select");
                return;
            }

            svgRef.current?.focus({ preventScroll: true });

            if (activeTool === "connector") {
                const worldPt = screenToWorld(e.clientX, e.clientY);
                const nearest = findNearestPortOnNodes([node], worldPt, 120);
                svgRef.current?.setPointerCapture(e.pointerId);
                gestureRef.current = {
                    kind: "draw-connector",
                    source: nearest
                        ? {
                              nodeId: nearest.nodeId,
                              portId: nearest.port.id,
                              x: nearest.port.x,
                              y: nearest.port.y,
                          }
                        : { x: worldPt.x, y: worldPt.y },
                    currentWorld: worldPt,
                    snapTarget: null,
                };
                return;
            }

            const additive = e.shiftKey;
            const currentlySelected = useVisualEditorStore.getState().selectedNodeIds;
            let nextSel: string[];

            if (additive) {
                toggleNodeSelection(nodeId, true);
                nextSel = useVisualEditorStore.getState().selectedNodeIds;
            } else if (currentlySelected.includes(nodeId)) {
                nextSel = currentlySelected;
            } else {
                nextSel = e.altKey ? [nodeId] : expandSelectionWithGroups(current, [nodeId]);
                setSelectedNodes(nextSel);
            }

            if (e.button !== 0) return;

            const movableIds = nextSel.filter((id) => current.nodes[id] && !current.nodes[id].locked);
            if (movableIds.length === 0) return;

            const initialPositions: Record<string, Point> = {};
            for (const id of movableIds) {
                initialPositions[id] = { x: current.nodes[id].x, y: current.nodes[id].y };
            }

            const worldPt = screenToWorld(e.clientX, e.clientY);
            svgRef.current?.setPointerCapture(e.pointerId);
            gestureRef.current = {
                kind: "drag-nodes",
                startWorld: worldPt,
                snapshot: current,
                nodeIds: movableIds,
                initialPositions,
                moved: false,
            };
        },
        [
            activeTool,
            commitWithViewport,
            diagramId,
            pushHistorySnapshot,
            screenToWorld,
            setActiveTool,
            setEditingNodeId,
            setSelectedNodes,
            spacePressed,
            toggleNodeSelection,
        ]
    );

    const handlePortPointerDown = useCallback(
        (e: React.PointerEvent, nodeId: string, portId: string) => {
            if (e.button !== 0 || spacePressed || activeTool === "pan") return;
            e.stopPropagation();
            const current = docRef.current;
            const node = current.nodes[nodeId];
            if (!node) return;
            const ports = getNodePortsWorld(node);
            const port = ports.find((p) => p.id === portId);
            if (!port) return;
            svgRef.current?.focus({ preventScroll: true });
            svgRef.current?.setPointerCapture(e.pointerId);
            gestureRef.current = {
                kind: "draw-connector",
                source: { nodeId, portId, x: port.x, y: port.y },
                currentWorld: { x: port.x, y: port.y },
                snapTarget: null,
            };
        },
        [activeTool, spacePressed]
    );

    const handleConnectorPointerDown = useCallback(
        (e: React.PointerEvent, connectorId: string) => {
            if (e.button === 1 || spacePressed || activeTool === "pan") return;
            e.stopPropagation();
            svgRef.current?.focus({ preventScroll: true });
            setSelectedConnectors([connectorId]);
        },
        [activeTool, setSelectedConnectors, spacePressed]
    );

    const handleNodeDoubleClick = useCallback(
        (e: React.MouseEvent, nodeId: string) => {
            e.stopPropagation();
            const node = docRef.current.nodes[nodeId];
            if (!node || node.locked) return;
            if (node.kind === "shape" || node.kind === "text") {
                setEditingNodeId(nodeId);
            }
        },
        [setEditingNodeId]
    );

    const handleConnectorDoubleClick = useCallback(
        (e: React.MouseEvent, connectorId: string) => {
            e.stopPropagation();
            const conn = docRef.current.connectors[connectorId];
            if (!conn || conn.locked) return;
            setEditingConnectorId(connectorId);
        },
        [setEditingConnectorId]
    );

    const handleNodeContextMenu = useCallback(
        (e: React.MouseEvent, nid: string) => {
            e.preventDefault();
            e.stopPropagation();
            const state = useVisualEditorStore.getState();
            if (!state.selectedNodeIds.includes(nid)) {
                setSelectedNodes(expandSelectionWithGroups(docRef.current, [nid]));
            }
            onOpenContextMenu({ x: e.clientX, y: e.clientY });
        },
        [onOpenContextMenu, setSelectedNodes]
    );

    const handleConnectorContextMenu = useCallback(
        (e: React.MouseEvent, id: string) => {
            e.preventDefault();
            e.stopPropagation();
            setSelectedConnectors([id]);
            onOpenContextMenu({ x: e.clientX, y: e.clientY });
        },
        [onOpenContextMenu, setSelectedConnectors]
    );

    const handleResizeHandlePointerDown = (e: React.PointerEvent, handle: ResizeHandleId) => {
        if (e.button !== 0 || spacePressed || activeTool === "pan" || selectedNodeIds.length !== 1) return;
        e.stopPropagation();
        const current = docRef.current;
        const node = current.nodes[selectedNodeIds[0]];
        if (!node || node.locked) return;

        const isShapeLocked =
            node.kind === "shape" && !!getShapeDefinition(node.shapeType).aspectRatioLocked;
        const isImageLocked = node.kind === "image" && node.lockAspectRatio;

        svgRef.current?.setPointerCapture(e.pointerId);
        gestureRef.current = {
            kind: "resize-node",
            handle,
            snapshot: current,
            node,
            startWorld: screenToWorld(e.clientX, e.clientY),
            lockAspect: isShapeLocked || isImageLocked || e.shiftKey,
            moved: false,
        };
    };

    const handleRotateHandlePointerDown = (e: React.PointerEvent) => {
        if (e.button !== 0 || spacePressed || activeTool === "pan" || selectedNodeIds.length !== 1) return;
        e.stopPropagation();
        const current = docRef.current;
        const node = current.nodes[selectedNodeIds[0]];
        if (!node || node.locked) return;
        const center = getNodeCenter(node);
        const worldPt = screenToWorld(e.clientX, e.clientY);
        const startAngle = (Math.atan2(worldPt.y - center.y, worldPt.x - center.x) * 180) / Math.PI;
        svgRef.current?.setPointerCapture(e.pointerId);
        gestureRef.current = {
            kind: "rotate-node",
            snapshot: current,
            node,
            center,
            startAngle,
            initialRotation: node.rotation ?? 0,
            moved: false,
        };
    };

    const handleConnectorEndPointerDown = (
        e: React.PointerEvent,
        connectorId: string,
        end: "source" | "target"
    ) => {
        if (e.button !== 0 || spacePressed || activeTool === "pan") return;
        e.stopPropagation();
        const current = docRef.current;
        const conn = current.connectors[connectorId];
        if (!conn || conn.locked) return;
        const worldPt = screenToWorld(e.clientX, e.clientY);
        svgRef.current?.setPointerCapture(e.pointerId);
        gestureRef.current = {
            kind: "drag-connector-end",
            connectorId,
            end,
            snapshot: current,
            currentWorld: worldPt,
            snapTarget: null,
            moved: false,
        };
    };

    const handleWaypointPointerDown = (
        e: React.PointerEvent,
        connectorId: string,
        waypointIndex: number
    ) => {
        if (e.button !== 0 || spacePressed || activeTool === "pan") return;
        e.stopPropagation();
        const current = docRef.current;
        const conn = current.connectors[connectorId];
        if (!conn || conn.locked) return;
        svgRef.current?.setPointerCapture(e.pointerId);
        gestureRef.current = {
            kind: "drag-waypoint",
            connectorId,
            waypointIndex,
            snapshot: current,
            moved: false,
        };
    };

    const handleInsertWaypoint = (
        e: React.PointerEvent,
        connectorId: string,
        insertIndex: number,
        pt: Point
    ) => {
        if (e.button !== 0 || spacePressed || activeTool === "pan") return;
        e.stopPropagation();
        const current = docRef.current;
        const conn = current.connectors[connectorId];
        if (!conn || conn.locked) return;
        const nextWaypoints = [...conn.waypoints];
        nextWaypoints.splice(insertIndex, 0, {
            x: Math.round(pt.x),
            y: Math.round(pt.y),
        });
        const nextDoc: VisualDiagramDocument = {
            ...current,
            connectors: {
                ...current.connectors,
                [connectorId]: {
                    ...conn,
                    routeType: conn.routeType === "straight" ? "polyline" : conn.routeType,
                    waypoints: nextWaypoints,
                },
            },
        };
        updateDraft(nextDoc);
        svgRef.current?.setPointerCapture(e.pointerId);
        gestureRef.current = {
            kind: "drag-waypoint",
            connectorId,
            waypointIndex: insertIndex,
            snapshot: current,
            moved: true,
        };
    };

    const handleRemoveWaypoint = (
        e: React.MouseEvent,
        connectorId: string,
        waypointIndex: number
    ) => {
        e.stopPropagation();
        const current = docRef.current;
        const conn = current.connectors[connectorId];
        if (!conn || conn.locked) return;
        pushHistorySnapshot(diagramId, current);
        commitWithViewport(
            {
                ...current,
                connectors: {
                    ...current.connectors,
                    [connectorId]: {
                        ...conn,
                        waypoints: conn.waypoints.filter((_, idx) => idx !== waypointIndex),
                    },
                },
            },
            false
        );
    };

    const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
        if (e.pointerType === "touch" && touchPointsRef.current.has(e.pointerId)) {
            touchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (touchPointsRef.current.size === 2 && pinchLastRef.current) {
                const pts = Array.from(touchPointsRef.current.values());
                const newDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
                const newMid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
                const prevPinch = pinchLastRef.current;
                pinchLastRef.current = { dist: newDist, mid: newMid };
                const rect = containerRef.current?.getBoundingClientRect();
                if (rect) {
                    const vp = liveVpRef.current;
                    const scaleFactor = newDist / prevPinch.dist;
                    const nextZoom = clamp(+(vp.zoom * scaleFactor).toFixed(3), 0.1, 4);
                    const mx = newMid.x - rect.left;
                    const my = newMid.y - rect.top;
                    const oldMx = prevPinch.mid.x - rect.left;
                    const oldMy = prevPinch.mid.y - rect.top;
                    const worldX = (oldMx - vp.x) / vp.zoom;
                    const worldY = (oldMy - vp.y) / vp.zoom;
                    applyLiveViewport({
                        zoom: nextZoom,
                        x: mx - worldX * nextZoom,
                        y: my - worldY * nextZoom,
                    });
                }
                return;
            }
        }

        const g = gestureRef.current;
        if (g.kind === "idle") {
            const worldPt = screenToWorld(e.clientX, e.clientY);
            const current = docRef.current;
            const hoverMargin = 12 / liveVpRef.current.zoom;
            let hit: string | null = null;
            for (let i = current.nodeOrder.length - 1; i >= 0; i--) {
                const n = current.nodes[current.nodeOrder[i]];
                if (!n || n.hidden) continue;
                const b = getNodeAABB(n);
                if (
                    worldPt.x >= b.x - hoverMargin &&
                    worldPt.x <= b.x + b.width + hoverMargin &&
                    worldPt.y >= b.y - hoverMargin &&
                    worldPt.y <= b.y + b.height + hoverMargin
                ) {
                    hit = n.id;
                    break;
                }
            }
            if (hit !== hoveredNodeId) setHoveredNodeId(hit);
            return;
        }

        if (g.kind === "pan") {
            const dx = e.clientX - g.startClient.x;
            const dy = e.clientY - g.startClient.y;
            scheduleRaf(() => {
                applyLiveViewport({
                    ...liveVpRef.current,
                    x: g.startPan.x + dx,
                    y: g.startPan.y + dy,
                });
            });
            return;
        }

        const worldPt = screenToWorld(e.clientX, e.clientY);

        if (g.kind === "marquee") {
            g.currentWorld = worldPt;
            const x = Math.min(g.startWorld.x, worldPt.x);
            const y = Math.min(g.startWorld.y, worldPt.y);
            const width = Math.abs(worldPt.x - g.startWorld.x);
            const height = Math.abs(worldPt.y - g.startWorld.y);
            scheduleRaf(() => {
                setMarqueeRect({ x, y, width, height });
            });
            return;
        }

        if (g.kind === "drag-nodes") {
            const rawDx = worldPt.x - g.startWorld.x;
            const rawDy = worldPt.y - g.startWorld.y;
            if (Math.hypot(rawDx, rawDy) > 1.5 / liveVpRef.current.zoom) g.moved = true;

            const snap = g.snapshot;
            const useGridSnap = snap.canvas.snapToGrid && !e.altKey;
            const useGuides = snap.canvas.snapToGuides && !e.altKey;

            let dx = rawDx;
            let dy = rawDy;

            const primaryId = g.nodeIds[0];
            const primaryInit = g.initialPositions[primaryId];
            if (useGridSnap && primaryInit) {
                const snappedX = snapToGridValue(primaryInit.x + rawDx, snap.canvas.gridSize);
                const snappedY = snapToGridValue(primaryInit.y + rawDy, snap.canvas.gridSize);
                dx = snappedX - primaryInit.x;
                dy = snappedY - primaryInit.y;
            }

            let activeGuides: AlignmentGuide[] = [];
            if (useGuides) {
                const movingSet = new Set(g.nodeIds);
                const movingNodes = g.nodeIds.map((id) => ({
                    ...snap.nodes[id],
                    x: g.initialPositions[id].x + dx,
                    y: g.initialPositions[id].y + dy,
                }));
                const movingBox = getSelectionAABB(movingNodes);
                if (movingBox) {
                    const staticNodes = snap.nodeOrder
                        .filter((id) => !movingSet.has(id) && !snap.nodes[id]?.hidden)
                        .map((id) => snap.nodes[id])
                        .filter(Boolean);
                    const res = computeAlignmentGuides(
                        movingBox,
                        staticNodes,
                        6 / liveVpRef.current.zoom
                    );
                    dx += res.dx;
                    dy += res.dy;
                    activeGuides = res.guides;
                }
            }

            scheduleRaf(() => {
                const nextNodes = { ...snap.nodes };
                for (const id of g.nodeIds) {
                    const init = g.initialPositions[id];
                    nextNodes[id] = {
                        ...snap.nodes[id],
                        x: Math.round(init.x + dx),
                        y: Math.round(init.y + dy),
                    };
                }
                setGuides(activeGuides);
                updateDraft({ ...snap, nodes: nextNodes });
            });
            return;
        }

        if (g.kind === "resize-node") {
            g.moved = true;
            const snap = g.snapshot;
            const orig = g.node;
            const origCenter = getNodeCenter(orig);
            const localCurr = unrotatePoint(worldPt, origCenter, orig.rotation);
            const localStart = unrotatePoint(g.startWorld, origCenter, orig.rotation);
            const ldx = localCurr.x - localStart.x;
            const ldy = localCurr.y - localStart.y;

            let left = orig.x;
            let top = orig.y;
            let right = orig.x + orig.width;
            let bottom = orig.y + orig.height;

            const h = g.handle;
            if (h.includes("w")) left = Math.min(right - 24, orig.x + ldx);
            if (h.includes("e")) right = Math.max(left + 24, orig.x + orig.width + ldx);
            if (h.includes("n")) top = Math.min(bottom - 24, orig.y + ldy);
            if (h.includes("s")) bottom = Math.max(top + 24, orig.y + orig.height + ldy);

            if (snap.canvas.snapToGrid && !e.altKey && !orig.rotation) {
                const gs = snap.canvas.gridSize;
                if (h.includes("w")) left = Math.min(right - 24, snapToGridValue(left, gs));
                if (h.includes("e")) right = Math.max(left + 24, snapToGridValue(right, gs));
                if (h.includes("n")) top = Math.min(bottom - 24, snapToGridValue(top, gs));
                if (h.includes("s")) bottom = Math.max(top + 24, snapToGridValue(bottom, gs));
            }

            let newW = Math.max(24, right - left);
            let newH = Math.max(24, bottom - top);

            const lockAspect = g.lockAspect || e.shiftKey;
            if (lockAspect) {
                const ratio = orig.width / Math.max(1, orig.height);
                const minW = ratio >= 1 ? 24 * ratio : 24;
                const minH = ratio >= 1 ? 24 : 24 / ratio;

                if (h === "n" || h === "s") {
                    newH = Math.max(minH, newH);
                    newW = newH * ratio;
                    const midX = orig.x + orig.width / 2;
                    left = midX - newW / 2;
                    right = midX + newW / 2;
                    if (h === "n") top = bottom - newH;
                    else bottom = top + newH;
                } else if (h === "e" || h === "w") {
                    newW = Math.max(minW, newW);
                    newH = newW / ratio;
                    const midY = orig.y + orig.height / 2;
                    top = midY - newH / 2;
                    bottom = midY + newH / 2;
                    if (h === "w") left = right - newW;
                    else right = left + newW;
                } else {
                    const scaleFromW = newW / Math.max(1, orig.width);
                    const scaleFromH = newH / Math.max(1, orig.height);
                    if (Math.abs(scaleFromH - 1) > Math.abs(scaleFromW - 1)) {
                        newH = Math.max(minH, newH);
                        newW = newH * ratio;
                    } else {
                        newW = Math.max(minW, newW);
                        newH = newW / ratio;
                    }
                    if (h.includes("w")) left = right - newW;
                    else right = left + newW;
                    if (h.includes("n")) top = bottom - newH;
                    else bottom = top + newH;
                }
            }

            // Preserve opposite anchor in world space when rotated
            let finalX = left;
            let finalY = top;
            if (orig.rotation) {
                const anchorNormX = h.includes("w") ? 1 : h.includes("e") ? 0 : 0.5;
                const anchorNormY = h.includes("n") ? 1 : h.includes("s") ? 0 : 0.5;
                const oldAnchorWorld = rotatePoint(
                    {
                        x: orig.x + orig.width * anchorNormX,
                        y: orig.y + orig.height * anchorNormY,
                    },
                    origCenter,
                    orig.rotation
                );
                const provisionalCenter = { x: left + newW / 2, y: top + newH / 2 };
                const newAnchorWorld = rotatePoint(
                    { x: left + newW * anchorNormX, y: top + newH * anchorNormY },
                    provisionalCenter,
                    orig.rotation
                );
                finalX = left + (oldAnchorWorld.x - newAnchorWorld.x);
                finalY = top + (oldAnchorWorld.y - newAnchorWorld.y);
            }

            scheduleRaf(() => {
                updateDraft({
                    ...snap,
                    nodes: {
                        ...snap.nodes,
                        [orig.id]: {
                            ...orig,
                            x: Math.round(finalX),
                            y: Math.round(finalY),
                            width: Math.round(newW),
                            height: Math.round(newH),
                        },
                    },
                });
            });
            return;
        }

        if (g.kind === "rotate-node") {
            g.moved = true;
            const angle =
                (Math.atan2(worldPt.y - g.center.y, worldPt.x - g.center.x) * 180) / Math.PI;
            let nextRot = g.initialRotation + (angle - g.startAngle);
            if (e.shiftKey) {
                nextRot = Math.round(nextRot / 15) * 15;
            }
            nextRot = ((Math.round(nextRot) % 360) + 360) % 360;
            const snap = g.snapshot;
            scheduleRaf(() => {
                updateDraft({
                    ...snap,
                    nodes: {
                        ...snap.nodes,
                        [g.node.id]: { ...g.node, rotation: nextRot },
                    },
                });
            });
            return;
        }

        if (g.kind === "draw-connector") {
            g.currentWorld = worldPt;
            const current = docRef.current;
            const visibleNodes = current.nodeOrder
                .map((id) => current.nodes[id])
                .filter((n): n is DiagramNode => !!n && !n.hidden && n.id !== g.source.nodeId);
            const snapPort = findNearestPortOnNodes(
                visibleNodes,
                worldPt,
                20 / liveVpRef.current.zoom
            );
            g.snapTarget = snapPort;
            scheduleRaf(() => {
                setConnectorPreview({
                    start: { x: g.source.x, y: g.source.y },
                    end: snapPort ? { x: snapPort.port.x, y: snapPort.port.y } : worldPt,
                    snapPort: snapPort?.port ?? null,
                });
            });
            return;
        }

        if (g.kind === "drag-connector-end") {
            g.moved = true;
            g.currentWorld = worldPt;
            const snap = g.snapshot;
            const visibleNodes = snap.nodeOrder
                .map((id) => snap.nodes[id])
                .filter((n): n is DiagramNode => !!n && !n.hidden);
            const snapPort = findNearestPortOnNodes(
                visibleNodes,
                worldPt,
                20 / liveVpRef.current.zoom
            );
            g.snapTarget = snapPort;
            const existing = snap.connectors[g.connectorId];
            if (!existing) return;
            const nextEndpoint = snapPort
                ? {
                      nodeId: snapPort.nodeId,
                      portId: snapPort.port.id,
                      x: snapPort.port.x,
                      y: snapPort.port.y,
                  }
                : { x: Math.round(worldPt.x), y: Math.round(worldPt.y) };
            scheduleRaf(() => {
                updateDraft({
                    ...snap,
                    connectors: {
                        ...snap.connectors,
                        [g.connectorId]: {
                            ...existing,
                            [g.end]: nextEndpoint,
                        },
                    },
                });
            });
            return;
        }

        if (g.kind === "drag-waypoint") {
            g.moved = true;
            const snap = draftDocRef.current ?? docRef.current;
            const existing = snap.connectors[g.connectorId];
            if (!existing) return;
            const wx = snap.canvas.snapToGrid && !e.altKey
                ? snapToGridValue(worldPt.x, snap.canvas.gridSize)
                : Math.round(worldPt.x);
            const wy = snap.canvas.snapToGrid && !e.altKey
                ? snapToGridValue(worldPt.y, snap.canvas.gridSize)
                : Math.round(worldPt.y);
            const nextWaypoints = existing.waypoints.map((wp, idx) =>
                idx === g.waypointIndex ? { x: wx, y: wy } : wp
            );
            scheduleRaf(() => {
                updateDraft({
                    ...snap,
                    connectors: {
                        ...snap.connectors,
                        [g.connectorId]: { ...existing, waypoints: nextWaypoints },
                    },
                });
            });
        }
    };

    const handleCanvasPointerUp = (e?: React.PointerEvent<SVGSVGElement>) => {
        if (e && e.pointerType === "touch") {
            touchPointsRef.current.delete(e.pointerId);
            if (touchPointsRef.current.size < 2 && pinchLastRef.current) {
                pinchLastRef.current = null;
                setIsPanning(false);
                applyLiveViewport(liveVpRef.current, true);
            }
        }

        if (rafRef.current !== null) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
        if (pendingFrameFn.current) {
            const flush = pendingFrameFn.current;
            pendingFrameFn.current = null;
            flush();
        }

        const g = gestureRef.current;
        gestureRef.current = { kind: "idle" };
        setGuides([]);

        if (g.kind === "pan") {
            setIsPanning(false);
            applyLiveViewport(liveVpRef.current, true);
            return;
        }

        if (g.kind === "marquee") {
            const box: Rect = {
                x: Math.min(g.startWorld.x, g.currentWorld.x),
                y: Math.min(g.startWorld.y, g.currentWorld.y),
                width: Math.abs(g.currentWorld.x - g.startWorld.x),
                height: Math.abs(g.currentWorld.y - g.startWorld.y),
            };
            setMarqueeRect(null);
            if (box.width > 4 || box.height > 4) {
                const current = docRef.current;
                const matched = current.nodeOrder.filter((id) => {
                    const n = current.nodes[id];
                    return n && !n.hidden && rectsIntersect(box, getNodeAABB(n));
                });
                if (g.additive) {
                    const merged = Array.from(new Set([...selectedNodeIds, ...matched]));
                    setSelectedNodes(merged);
                } else {
                    setSelectedNodes(matched);
                }
            }
            return;
        }

        if (g.kind === "drag-nodes" || g.kind === "resize-node" || g.kind === "rotate-node") {
            const finalDoc = draftDocRef.current;
            updateDraft(null);
            if (g.moved && finalDoc) {
                pushHistorySnapshot(diagramId, g.snapshot);
                commitWithViewport(finalDoc, false);
            }
            return;
        }

        if (g.kind === "draw-connector") {
            setConnectorPreview(null);
            const endPt = g.snapTarget
                ? {
                      nodeId: g.snapTarget.nodeId,
                      portId: g.snapTarget.port.id,
                      x: g.snapTarget.port.x,
                      y: g.snapTarget.port.y,
                  }
                : { x: Math.round(g.currentWorld.x), y: Math.round(g.currentWorld.y) };

            const dist = Math.hypot(endPt.x - g.source.x, endPt.y - g.source.y);
            if (dist >= 12 || g.snapTarget) {
                const current = docRef.current;
                const newConn = createConnector({
                    routeType: connectorDefaults.routeType,
                    source: g.source,
                    target: endPt,
                    startMarker: connectorDefaults.startMarker,
                    endMarker: connectorDefaults.endMarker,
                    stroke: connectorDefaults.stroke,
                    strokeWidth: connectorDefaults.strokeWidth,
                    strokeStyle: connectorDefaults.strokeStyle,
                });
                pushHistorySnapshot(diagramId, current);
                commitWithViewport(
                    {
                        ...current,
                        connectors: { ...current.connectors, [newConn.id]: newConn },
                        connectorOrder: [...current.connectorOrder, newConn.id],
                    },
                    false
                );
                setSelectedConnectors([newConn.id]);
            }
            return;
        }

        if (g.kind === "drag-connector-end" || g.kind === "drag-waypoint") {
            const finalDoc = draftDocRef.current;
            updateDraft(null);
            if (g.moved && finalDoc) {
                pushHistorySnapshot(diagramId, g.snapshot);
                commitWithViewport(finalDoc, false);
            }
        }
    };

    const handleCanvasDrop = async (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        const worldPt = screenToWorld(e.clientX, e.clientY);
        const current = docRef.current;

        const shapeId = e.dataTransfer.getData("application/x-qpx-shape") as ShapeId;
        if (shapeId) {
            const def = getShapeDefinition(shapeId);
            const rawX = worldPt.x - def.defaultSize.width / 2;
            const rawY = worldPt.y - def.defaultSize.height / 2;
            const x = current.canvas.snapToGrid
                ? snapToGridValue(rawX, current.canvas.gridSize)
                : rawX;
            const y = current.canvas.snapToGrid
                ? snapToGridValue(rawY, current.canvas.gridSize)
                : rawY;
            const newNode = createShapeNode({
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
            pushHistorySnapshot(diagramId, current);
            commitWithViewport(
                {
                    ...current,
                    nodes: { ...current.nodes, [newNode.id]: newNode },
                    nodeOrder: [...current.nodeOrder, newNode.id],
                },
                false
            );
            setSelectedNodes([newNode.id]);
            return;
        }

        const files = e.dataTransfer.files;
        if (files && files.length > 0) {
            const imageFile = Array.from(files).find((f) => f.type.startsWith("image/"));
            if (imageFile) {
                try {
                    const asset = await ingestImageFileAsAsset(imageFile, current.assets);
                    const latest = docRef.current;
                    const scale = Math.min(1, 320 / asset.naturalWidth);
                    const w = Math.max(60, Math.round(asset.naturalWidth * scale));
                    const h = Math.max(40, Math.round(asset.naturalHeight * scale));
                    const imgNode = createImageNode({
                        assetId: asset.id,
                        name: asset.name,
                        x: worldPt.x - w / 2,
                        y: worldPt.y - h / 2,
                        width: w,
                        height: h,
                    });
                    pushHistorySnapshot(diagramId, latest);
                    commitWithViewport(
                        {
                            ...latest,
                            assets: { ...latest.assets, [asset.id]: asset },
                            nodes: { ...latest.nodes, [imgNode.id]: imgNode },
                            nodeOrder: [...latest.nodeOrder, imgNode.id],
                        },
                        false
                    );
                    setSelectedNodes([imgNode.id]);
                } catch (err) {
                    toast({
                        variant: "error",
                        message: err instanceof Error ? err.message : "Failed to load image.",
                    });
                }
            }
        }
    };

    const commitInlineText = (nextContent: string) => {
        if (!editingNodeId) return;
        const current = docRef.current;
        const node = current.nodes[editingNodeId];
        setEditingNodeId(null);
        if (!node || !node.text || node.text.content === nextContent) return;
        pushHistorySnapshot(diagramId, current);
        commitWithViewport(
            {
                ...current,
                nodes: {
                    ...current.nodes,
                    [node.id]: {
                        ...node,
                        text: { ...node.text, content: nextContent },
                    },
                },
            },
            false
        );
    };

    const commitConnectorLabel = (nextContent: string) => {
        if (!editingConnectorId) return;
        const current = docRef.current;
        const conn = current.connectors[editingConnectorId];
        setEditingConnectorId(null);
        if (!conn) return;
        const trimmed = nextContent.trim();
        if ((conn.label?.content ?? "") === trimmed) return;
        pushHistorySnapshot(diagramId, current);
        commitWithViewport(
            {
                ...current,
                connectors: {
                    ...current.connectors,
                    [conn.id]: {
                        ...conn,
                        label: trimmed
                            ? {
                                  content: trimmed,
                                  position: conn.label?.position ?? 0.5,
                                  fontSize: conn.label?.fontSize ?? 11,
                                  fontFamily:
                                      conn.label?.fontFamily ??
                                      "Plus Jakarta Sans, system-ui, sans-serif",
                                  fontWeight: conn.label?.fontWeight ?? 600,
                                  color: conn.label?.color ?? "#334155",
                                  backgroundColor: conn.label?.backgroundColor ?? "#ffffff",
                              }
                            : undefined,
                    },
                },
            },
            false
        );
    };

    // Viewport culling for large diagrams (> 60 nodes)
    const visibleNodeOrder = useMemo(() => {
        if (activeDoc.nodeOrder.length <= 60) return activeDoc.nodeOrder;
        const vp = activeDoc.viewport;
        const margin = 240 / vp.zoom;
        const viewBox: Rect = {
            x: -vp.x / vp.zoom - margin,
            y: -vp.y / vp.zoom - margin,
            width: viewportSize.width / vp.zoom + margin * 2,
            height: viewportSize.height / vp.zoom + margin * 2,
        };
        const selectedSet = new Set(selectedNodeIds);
        return activeDoc.nodeOrder.filter((id) => {
            if (selectedSet.has(id)) return true;
            const n = activeDoc.nodes[id];
            return n ? rectsIntersect(viewBox, getNodeAABB(n)) : false;
        });
    }, [activeDoc.nodeOrder, activeDoc.nodes, activeDoc.viewport, selectedNodeIds, viewportSize.height, viewportSize.width]);

    const visibleNodeSet = useMemo(() => new Set(visibleNodeOrder), [visibleNodeOrder]);

    const selectedSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds]);
    const selectedConnSet = useMemo(() => new Set(selectedConnectorIds), [selectedConnectorIds]);

    const singleSelectedNode =
        selectedNodeIds.length === 1 ? activeDoc.nodes[selectedNodeIds[0]] ?? null : null;

    const multiSelectionBox = useMemo(() => {
        if (selectedNodeIds.length <= 1) return null;
        const nodes = selectedNodeIds.map((id) => activeDoc.nodes[id]).filter(Boolean);
        return getSelectionAABB(nodes);
    }, [activeDoc.nodes, selectedNodeIds]);

    const singleSelectedConn =
        selectedConnectorIds.length === 1
            ? activeDoc.connectors[selectedConnectorIds[0]] ?? null
            : null;
    const singleSelectedConnRouted = useMemo(() => {
        if (!singleSelectedConn) return null;
        return routeConnector(singleSelectedConn, activeDoc.nodes);
    }, [activeDoc.nodes, singleSelectedConn]);

    const singleConnMidpoints = useMemo(() => {
        if (!singleSelectedConn || !singleSelectedConnRouted) return [];
        if (singleSelectedConn.routeType === "curved" || singleSelectedConn.locked) return [];
        const minLen = 34 / activeDoc.viewport.zoom;

        if (singleSelectedConn.routeType === "orthogonal") {
            const wps = singleSelectedConn.waypoints;
            const mids: { idx: number; x: number; y: number }[] = [];
            if (wps.length === 0) {
                const pts = singleSelectedConnRouted.points;
                for (let k = 0; k < pts.length - 1; k++) {
                    const a = pts[k];
                    const b = pts[k + 1];
                    if (Math.hypot(b.x - a.x, b.y - a.y) >= minLen) {
                        mids.push({ idx: 0, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
                    }
                }
                return mids;
            }

            const chain = [
                singleSelectedConnRouted.start.point,
                ...wps,
                singleSelectedConnRouted.end.point,
            ];
            const startDir = singleSelectedConnRouted.start.dir;
            for (let idx = 0; idx < chain.length - 1; idx++) {
                const a = chain[idx];
                const b = chain[idx + 1];
                if (Math.abs(a.x - b.x) > 0.5 && Math.abs(a.y - b.y) > 0.5) {
                    const corner =
                        idx === 0 && (startDir === "top" || startDir === "bottom")
                            ? { x: a.x, y: b.y }
                            : { x: b.x, y: a.y };
                    const len1 = Math.hypot(corner.x - a.x, corner.y - a.y);
                    const len2 = Math.hypot(b.x - corner.x, b.y - corner.y);
                    if (len1 >= len2 && len1 >= minLen) {
                        mids.push({ idx, x: (a.x + corner.x) / 2, y: (a.y + corner.y) / 2 });
                    } else if (len2 >= minLen) {
                        mids.push({ idx, x: (corner.x + b.x) / 2, y: (corner.y + b.y) / 2 });
                    }
                } else if (Math.hypot(b.x - a.x, b.y - a.y) >= minLen) {
                    mids.push({ idx, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
                }
            }
            return mids;
        }

        const chain = [
            singleSelectedConnRouted.start.point,
            ...singleSelectedConn.waypoints,
            singleSelectedConnRouted.end.point,
        ];
        const mids: { idx: number; x: number; y: number }[] = [];
        for (let idx = 0; idx < chain.length - 1; idx++) {
            const pt = chain[idx];
            const nextPt = chain[idx + 1];
            if (Math.hypot(nextPt.x - pt.x, nextPt.y - pt.y) >= minLen) {
                mids.push({ idx, x: (pt.x + nextPt.x) / 2, y: (pt.y + nextPt.y) / 2 });
            }
        }
        return mids;
    }, [activeDoc.viewport.zoom, singleSelectedConn, singleSelectedConnRouted]);

    const portNode = useMemo(() => {
        if (hoveredNodeId && activeDoc.nodes[hoveredNodeId]) {
            return activeDoc.nodes[hoveredNodeId];
        }
        if (singleSelectedNode && !singleSelectedNode.locked) {
            return singleSelectedNode;
        }
        return null;
    }, [activeDoc.nodes, hoveredNodeId, singleSelectedNode]);

    const visiblePorts = useMemo(() => {
        if (!portNode || portNode.hidden) return [];
        return getNodePortsWorld(portNode);
    }, [portNode]);

    const editingNode = editingNodeId ? activeDoc.nodes[editingNodeId] ?? null : null;
    const editingConn = editingConnectorId ? activeDoc.connectors[editingConnectorId] ?? null : null;
    const editingConnRouted = useMemo(() => {
        if (!editingConn) return null;
        return routeConnector(editingConn, activeDoc.nodes);
    }, [activeDoc.nodes, editingConn]);

    const gridStep = useMemo(() => {
        let step = Math.max(8, activeDoc.canvas.gridSize) * activeDoc.viewport.zoom;
        while (step > 0 && step < 8) {
            step *= 2;
        }
        return step;
    }, [activeDoc.canvas.gridSize, activeDoc.viewport.zoom]);
    const gridPatternBg = useMemo(() => {
        if (!activeDoc.canvas.showGrid) return undefined;
        if (activeDoc.canvas.gridStyle === "lines") {
            return `linear-gradient(to right, rgba(148,163,184,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.18) 1px, transparent 1px)`;
        }
        return "radial-gradient(circle, rgba(148,163,184,0.42) 1.1px, transparent 1.1px)";
    }, [activeDoc.canvas.gridStyle, activeDoc.canvas.showGrid]);

    const cursorClass = isPanning
        ? "cursor-grabbing"
        : spacePressed || activeTool === "pan"
          ? "cursor-grab"
          : activeTool === "connector" || activeTool === "text"
            ? "cursor-crosshair"
            : "cursor-default";

    return (
        <div
            ref={containerRef}
            data-lenis-prevent
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleCanvasDrop}
            onContextMenu={(e) => {
                e.preventDefault();
                onOpenContextMenu({ x: e.clientX, y: e.clientY });
            }}
            className={cn(
                "relative min-w-0 flex-1 overflow-hidden select-none outline-none",
                activeDoc.canvas.transparentBackground &&
                    "bg-[#f8fafd] bg-[radial-gradient(rgba(148,163,184,0.22)_1px,transparent_1px)] [background-size:16px_16px] dark:bg-[#0c0b10]",
                cursorClass
            )}
            style={{
                backgroundColor: activeDoc.canvas.transparentBackground
                    ? undefined
                    : activeDoc.canvas.backgroundColor,
                backgroundImage: gridPatternBg,
                backgroundSize: activeDoc.canvas.showGrid ? `${gridStep}px ${gridStep}px` : undefined,
                backgroundPosition: activeDoc.canvas.showGrid
                    ? `${activeDoc.viewport.x % gridStep}px ${activeDoc.viewport.y % gridStep}px`
                    : undefined,
            }}
        >
            {activeDoc.nodeOrder.length === 0 && activeDoc.connectorOrder.length === 0 && (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6">
                    <div className="max-w-sm rounded-2xl border border-black/10 bg-[var(--surface)] px-6 py-5 text-center shadow-lg dark:border-white/12">
                        <p className="text-sm font-semibold text-[#141414] dark:text-white">
                            Blank Visual Canvas
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#141414]/65 dark:text-white/65">
                            Click or drag shapes from the Shape Library on the left, drop images
                            directly onto the canvas, or load a starter template.
                        </p>
                    </div>
                </div>
            )}

            <svg
                ref={svgRef}
                tabIndex={0}
                className="block h-full w-full touch-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1856FF]/40"
                role="application"
                aria-label="Interactive diagram canvas. Use arrows to nudge selected items, Enter to edit text, Delete to remove."
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                onPointerLeave={() => {
                    if (hoveredNodeId) setHoveredNodeId(null);
                    if (hoveredPort) setHoveredPort(null);
                }}
            >
                <defs>
                    <filter id="qpx-node-shadow" x="-15%" y="-15%" width="130%" height="135%">
                        <feDropShadow
                            dx="0"
                            dy="3"
                            stdDeviation="4"
                            floodColor="#0f172a"
                            floodOpacity="0.08"
                        />
                    </filter>
                </defs>

                <g
                    transform={`translate(${activeDoc.viewport.x}, ${activeDoc.viewport.y}) scale(${activeDoc.viewport.zoom})`}
                >
                    {/* Nodes layer */}
                    {visibleNodeOrder.map((id) => {
                        const node = activeDoc.nodes[id];
                        if (!node) return null;
                        const asset = node.kind === "image" ? activeDoc.assets[node.assetId] : undefined;
                        return (
                            <CanvasNodeItem
                                key={node.id}
                                node={node}
                                asset={asset}
                                selected={selectedSet.has(node.id)}
                                isEditing={editingNodeId === node.id}
                                onNodePointerDown={handleNodePointerDown}
                                onNodeDoubleClick={handleNodeDoubleClick}
                                onNodeContextMenu={handleNodeContextMenu}
                            />
                        );
                    })}

                    {/* Connectors layer */}
                    {activeDoc.connectorOrder.map((cid) => {
                        const conn = activeDoc.connectors[cid];
                        if (!conn || isConnectorHidden(conn, activeDoc.nodes)) return null;
                        if (
                            activeDoc.nodeOrder.length > 60 &&
                            conn.source.nodeId &&
                            conn.target.nodeId &&
                            !visibleNodeSet.has(conn.source.nodeId) &&
                            !visibleNodeSet.has(conn.target.nodeId) &&
                            !selectedConnSet.has(cid)
                        ) {
                            return null;
                        }
                        return (
                            <CanvasConnectorItem
                                key={conn.id}
                                connector={conn}
                                nodes={activeDoc.nodes}
                                canvasBgColor={
                                    activeDoc.canvas.transparentBackground
                                        ? "#ffffff"
                                        : activeDoc.canvas.backgroundColor || "#ffffff"
                                }
                                selected={selectedConnSet.has(conn.id)}
                                isEditingLabel={editingConnectorId === conn.id}
                                onConnectorPointerDown={handleConnectorPointerDown}
                                onConnectorDoubleClick={handleConnectorDoubleClick}
                                onConnectorContextMenu={handleConnectorContextMenu}
                            />
                        );
                    })}

                    {/* Smart alignment guides */}
                    {guides.map((guide, i) =>
                        guide.axis === "x" ? (
                            <line
                                key={i}
                                x1={guide.pos}
                                y1={guide.from}
                                x2={guide.pos}
                                y2={guide.to}
                                stroke="#ec4899"
                                strokeWidth={1 / activeDoc.viewport.zoom}
                                strokeDasharray={`${4 / activeDoc.viewport.zoom} ${3 / activeDoc.viewport.zoom}`}
                                pointerEvents="none"
                            />
                        ) : (
                            <line
                                key={i}
                                x1={guide.from}
                                y1={guide.pos}
                                x2={guide.to}
                                y2={guide.pos}
                                stroke="#ec4899"
                                strokeWidth={1 / activeDoc.viewport.zoom}
                                strokeDasharray={`${4 / activeDoc.viewport.zoom} ${3 / activeDoc.viewport.zoom}`}
                                pointerEvents="none"
                            />
                        )
                    )}

                    {/* Marquee selection box */}
                    {marqueeRect && (
                        <rect
                            x={marqueeRect.x}
                            y={marqueeRect.y}
                            width={marqueeRect.width}
                            height={marqueeRect.height}
                            fill="#1856ff"
                            fillOpacity={0.08}
                            stroke="#1856ff"
                            strokeWidth={1.25 / activeDoc.viewport.zoom}
                            strokeDasharray={`${4 / activeDoc.viewport.zoom} ${3 / activeDoc.viewport.zoom}`}
                            pointerEvents="none"
                        />
                    )}

                    {/* Connection ports overlay */}
                    {portNode &&
                        visiblePorts.map((port) => {
                            const zoom = activeDoc.viewport.zoom;
                            const r = 4.5 / zoom;
                            const isHot =
                                hoveredPort?.nodeId === portNode.id && hoveredPort?.portId === port.id;
                            const offsetOutward =
                                singleSelectedNode?.id === portNode.id && !singleSelectedNode.locked;
                            const delta = offsetOutward
                                ? getCardinalStemOffset(port.dir, 14 / zoom)
                                : { x: 0, y: 0 };
                            const drawX = port.x + delta.x;
                            const drawY = port.y + delta.y;
                            return (
                                <g key={`${portNode.id}:${port.id}`}>
                                    {offsetOutward && (
                                        <line
                                            x1={port.x}
                                            y1={port.y}
                                            x2={drawX}
                                            y2={drawY}
                                            stroke="#1856ff"
                                            strokeOpacity={0.5}
                                            strokeWidth={1 / zoom}
                                            pointerEvents="none"
                                        />
                                    )}
                                    <circle
                                        cx={drawX}
                                        cy={drawY}
                                        r={isHot ? r * 1.35 : r}
                                        fill={isHot ? "#1856ff" : "#ffffff"}
                                        stroke="#1856ff"
                                        strokeWidth={1.5 / zoom}
                                        className="cursor-crosshair"
                                        onPointerEnter={() =>
                                            setHoveredPort({ nodeId: portNode.id, portId: port.id })
                                        }
                                        onPointerLeave={() => setHoveredPort(null)}
                                        onPointerDown={(e) =>
                                            handlePortPointerDown(e, portNode.id, port.id)
                                        }
                                    />
                                </g>
                            );
                        })}

                    {/* Live connector drag preview */}
                    {connectorPreview && (
                        <g pointerEvents="none">
                            <line
                                x1={connectorPreview.start.x}
                                y1={connectorPreview.start.y}
                                x2={connectorPreview.end.x}
                                y2={connectorPreview.end.y}
                                stroke="#1856ff"
                                strokeWidth={2 / activeDoc.viewport.zoom}
                                strokeDasharray={`${5 / activeDoc.viewport.zoom} ${4 / activeDoc.viewport.zoom}`}
                            />
                            {connectorPreview.snapPort && (
                                <circle
                                    cx={connectorPreview.snapPort.x}
                                    cy={connectorPreview.snapPort.y}
                                    r={7 / activeDoc.viewport.zoom}
                                    fill="#1856ff"
                                    fillOpacity={0.22}
                                    stroke="#1856ff"
                                    strokeWidth={1.75 / activeDoc.viewport.zoom}
                                />
                            )}
                        </g>
                    )}

                    {/* Single selected node transform handles */}
                    {singleSelectedNode && !editingNodeId && (
                        <g
                            transform={`translate(${singleSelectedNode.x}, ${singleSelectedNode.y}) rotate(${singleSelectedNode.rotation}, ${singleSelectedNode.width / 2}, ${singleSelectedNode.height / 2})`}
                        >
                            <rect
                                x={0}
                                y={0}
                                width={singleSelectedNode.width}
                                height={singleSelectedNode.height}
                                fill="none"
                                stroke={singleSelectedNode.locked ? "#f59e0b" : "#1856ff"}
                                strokeWidth={1.5 / activeDoc.viewport.zoom}
                                pointerEvents="none"
                            />
                            {!singleSelectedNode.locked && (
                                <>
                                    {/* Rotation stem & handle */}
                                    <line
                                        x1={singleSelectedNode.width / 2}
                                        y1={0}
                                        x2={singleSelectedNode.width / 2}
                                        y2={-24 / activeDoc.viewport.zoom}
                                        stroke="#1856ff"
                                        strokeWidth={1.25 / activeDoc.viewport.zoom}
                                        pointerEvents="none"
                                    />
                                    <circle
                                        cx={singleSelectedNode.width / 2}
                                        cy={-24 / activeDoc.viewport.zoom}
                                        r={5.5 / activeDoc.viewport.zoom}
                                        fill="#ffffff"
                                        stroke="#1856ff"
                                        strokeWidth={1.6 / activeDoc.viewport.zoom}
                                        className="cursor-grab"
                                        onPointerDown={handleRotateHandlePointerDown}
                                    />

                                    {/* 8 Resize handles */}
                                    {RESIZE_HANDLES.map((h) => {
                                        const size = 8 / activeDoc.viewport.zoom;
                                        const hx = h.nx * singleSelectedNode.width - size / 2;
                                        const hy = h.ny * singleSelectedNode.height - size / 2;
                                        return (
                                            <rect
                                                key={h.id}
                                                x={hx}
                                                y={hy}
                                                width={size}
                                                height={size}
                                                rx={1.5 / activeDoc.viewport.zoom}
                                                fill="#ffffff"
                                                stroke="#1856ff"
                                                strokeWidth={1.5 / activeDoc.viewport.zoom}
                                                style={{
                                                    cursor: getRotatedResizeCursor(
                                                        h.angleDeg,
                                                        singleSelectedNode.rotation
                                                    ),
                                                }}
                                                onPointerDown={(e) =>
                                                    handleResizeHandlePointerDown(e, h.id)
                                                }
                                            />
                                        );
                                    })}
                                </>
                            )}
                        </g>
                    )}

                    {/* Multi-selection bounding box */}
                    {multiSelectionBox && (
                        <rect
                            x={multiSelectionBox.x}
                            y={multiSelectionBox.y}
                            width={multiSelectionBox.width}
                            height={multiSelectionBox.height}
                            fill="none"
                            stroke="#1856ff"
                            strokeWidth={1.4 / activeDoc.viewport.zoom}
                            strokeDasharray={`${5 / activeDoc.viewport.zoom} ${3 / activeDoc.viewport.zoom}`}
                            pointerEvents="none"
                        />
                    )}

                    {/* Single selected connector endpoint & waypoint handles */}
                    {singleSelectedConn && singleSelectedConnRouted && !singleSelectedConn.locked && (
                        <g>
                            {/* Segment midpoint insertion handles for polyline / straight / orthogonal */}
                            {singleConnMidpoints.map((m) => (
                                <circle
                                    key={`add_wp_${m.idx}`}
                                    cx={m.x}
                                    cy={m.y}
                                    r={4 / activeDoc.viewport.zoom}
                                    fill="#1856ff"
                                    fillOpacity={0.35}
                                    stroke="#1856ff"
                                    strokeWidth={1.2 / activeDoc.viewport.zoom}
                                    className="cursor-crosshair"
                                    onPointerDown={(e) =>
                                        handleInsertWaypoint(e, singleSelectedConn.id, m.idx, {
                                            x: m.x,
                                            y: m.y,
                                        })
                                    }
                                />
                            ))}
                            {/* Existing draggable waypoints (double-click to remove) */}
                            {singleSelectedConn.waypoints.map((wp, idx) => (
                                <circle
                                    key={`wp_${idx}`}
                                    cx={wp.x}
                                    cy={wp.y}
                                    r={5 / activeDoc.viewport.zoom}
                                    fill="#fef3c7"
                                    stroke="#f59e0b"
                                    strokeWidth={1.6 / activeDoc.viewport.zoom}
                                    className="cursor-move"
                                    onPointerDown={(e) =>
                                        handleWaypointPointerDown(e, singleSelectedConn.id, idx)
                                    }
                                    onDoubleClick={(e) =>
                                        handleRemoveWaypoint(e, singleSelectedConn.id, idx)
                                    }
                                />
                            ))}
                            <circle
                                cx={singleSelectedConnRouted.start.point.x}
                                cy={singleSelectedConnRouted.start.point.y}
                                r={5.5 / activeDoc.viewport.zoom}
                                fill="#ffffff"
                                stroke="#1856ff"
                                strokeWidth={1.75 / activeDoc.viewport.zoom}
                                className="cursor-pointer"
                                onPointerDown={(e) =>
                                    handleConnectorEndPointerDown(e, singleSelectedConn.id, "source")
                                }
                            />
                            <circle
                                cx={singleSelectedConnRouted.end.point.x}
                                cy={singleSelectedConnRouted.end.point.y}
                                r={5.5 / activeDoc.viewport.zoom}
                                fill="#ffffff"
                                stroke="#1856ff"
                                strokeWidth={1.75 / activeDoc.viewport.zoom}
                                className="cursor-pointer"
                                onPointerDown={(e) =>
                                    handleConnectorEndPointerDown(e, singleSelectedConn.id, "target")
                                }
                            />
                        </g>
                    )}
                </g>
            </svg>

            {/* Inline node text editor overlay */}
            {editingNode && editingNode.text && (() => {
                const bounds =
                    editingNode.kind === "shape"
                        ? getShapeTextBounds(editingNode.shapeType, editingNode.width, editingNode.height)
                        : { x: 0, y: 0, width: editingNode.width, height: editingNode.height };
                const vp = activeDoc.viewport;
                const left = vp.x + (editingNode.x + bounds.x) * vp.zoom;
                const top = vp.y + (editingNode.y + bounds.y) * vp.zoom;
                const width = Math.max(60, bounds.width * vp.zoom);
                const height = Math.max(32, bounds.height * vp.zoom);
                const originX = (editingNode.width / 2 - bounds.x) * vp.zoom;
                const originY = (editingNode.height / 2 - bounds.y) * vp.zoom;

                return (
                    <InlineNodeTextOverlay
                        key={editingNode.id}
                        initialContent={editingNode.text.content}
                        commitOnPlainEnter={editingNode.kind === "shape"}
                        onCommit={commitInlineText}
                        onCancel={() => setEditingNodeId(null)}
                        style={{
                            left,
                            top,
                            width,
                            height,
                            fontSize: Math.max(11, editingNode.text.fontSize * vp.zoom),
                            fontFamily: editingNode.text.fontFamily,
                            fontWeight: editingNode.text.fontWeight,
                            textAlign: editingNode.text.align,
                            lineHeight: editingNode.text.lineHeight,
                            transformOrigin: `${originX}px ${originY}px`,
                            transform: editingNode.rotation
                                ? `rotate(${editingNode.rotation}deg)`
                                : undefined,
                        }}
                    />
                );
            })()}

            {/* Inline connector label editor */}
            {editingConn && editingConnRouted && (
                <InlineConnectorLabelOverlay
                    key={editingConn.id}
                    initialContent={editingConn.label?.content ?? ""}
                    onCommit={commitConnectorLabel}
                    onCancel={() => setEditingConnectorId(null)}
                    style={{
                        left: clamp(
                            activeDoc.viewport.x +
                                editingConnRouted.labelPoint.x * activeDoc.viewport.zoom,
                            76,
                            Math.max(76, viewportSize.width - 76)
                        ),
                        top: clamp(
                            activeDoc.viewport.y +
                                editingConnRouted.labelPoint.y * activeDoc.viewport.zoom,
                            22,
                            Math.max(22, viewportSize.height - 22)
                        ),
                    }}
                />
            )}

            {showMinimap && (
                <CanvasMinimap
                    doc={activeDoc}
                    viewportWidth={viewportSize.width}
                    viewportHeight={viewportSize.height}
                    onPanTo={(x, y, immediate) =>
                        applyLiveViewport({ ...liveVpRef.current, x, y }, !!immediate)
                    }
                />
            )}
        </div>
    );
}
