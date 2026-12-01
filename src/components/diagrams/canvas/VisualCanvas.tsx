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
import { routeConnector } from "@/lib/diagrams/geometry/connectors";
import {
    deleteSelectionFromDocument,
    duplicateNodesInDocument,
    expandSelectionWithGroups,
    groupNodesInDocument,
    toggleLockOnSelection,
    ungroupNodesInDocument,
} from "@/lib/diagrams/operations";
import { ingestImageFileAsAsset } from "@/lib/diagrams/imageAssets";
import { createDiagramId } from "@/lib/diagrams/id";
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

const RESIZE_HANDLES: { id: ResizeHandleId; nx: number; ny: number; cursor: string }[] = [
    { id: "nw", nx: 0, ny: 0, cursor: "nwse-resize" },
    { id: "n", nx: 0.5, ny: 0, cursor: "ns-resize" },
    { id: "ne", nx: 1, ny: 0, cursor: "nesw-resize" },
    { id: "e", nx: 1, ny: 0.5, cursor: "ew-resize" },
    { id: "se", nx: 1, ny: 1, cursor: "nwse-resize" },
    { id: "s", nx: 0.5, ny: 1, cursor: "ns-resize" },
    { id: "sw", nx: 0, ny: 1, cursor: "nesw-resize" },
    { id: "w", nx: 0, ny: 0.5, cursor: "ew-resize" },
];

export function VisualCanvas({
    diagramId,
    doc,
    onCommitDocument,
    onViewportChange,
    onOpenContextMenu,
    onFitToScreenRef,
}: VisualCanvasProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const gestureRef = useRef<GestureState>({ kind: "idle" });
    const rafRef = useRef<number | null>(null);
    const pendingFrameFn = useRef<(() => void) | null>(null);

    const [draftDoc, setDraftDoc] = useState<VisualDiagramDocument | null>(null);
    const draftDocRef = useRef<VisualDiagramDocument | null>(null);
    const updateDraft = useCallback((next: VisualDiagramDocument | null) => {
        draftDocRef.current = next;
        setDraftDoc(next);
    }, []);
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
    const [inlineTextDraft, setInlineTextDraft] = useState("");
    const [inlineLabelDraft, setInlineLabelDraft] = useState("");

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

    const activeDoc = draftDoc ?? doc;
    const docRef = useRef(activeDoc);
    useEffect(() => {
        docRef.current = activeDoc;
    }, [activeDoc]);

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
        };
    }, []);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const ro = new ResizeObserver((entries) => {
            const rect = entries[0].contentRect;
            setViewportSize({ width: rect.width, height: rect.height });
        });
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    const screenToWorld = useCallback((clientX: number, clientY: number): Point => {
        const el = containerRef.current;
        const vp = docRef.current.viewport;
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
            onViewportChange({ x: 80, y: 60, zoom: 1 });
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
        onViewportChange({ x: nextX, y: nextY, zoom: nextZoom });
    }, [onViewportChange, viewportSize.height, viewportSize.width]);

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
            e.preventDefault();
            e.stopPropagation();
            const currentVp = docRef.current.viewport;
            const rect = el.getBoundingClientRect();

            if (e.ctrlKey || e.metaKey) {
                const mouseX = e.clientX - rect.left;
                const mouseY = e.clientY - rect.top;
                const factor = e.deltaY > 0 ? 0.9 : 1.1;
                const nextZoom = clamp(+(currentVp.zoom * factor).toFixed(3), 0.1, 4);
                if (nextZoom === currentVp.zoom) return;
                const worldX = (mouseX - currentVp.x) / currentVp.zoom;
                const worldY = (mouseY - currentVp.y) / currentVp.zoom;
                onViewportChange({
                    zoom: nextZoom,
                    x: mouseX - worldX * nextZoom,
                    y: mouseY - worldY * nextZoom,
                });
            } else {
                const dx = e.shiftKey && e.deltaX === 0 ? -e.deltaY : -e.deltaX;
                const dy = e.shiftKey && e.deltaX === 0 ? 0 : -e.deltaY;
                onViewportChange({
                    ...currentVp,
                    x: currentVp.x + dx,
                    y: currentVp.y + dy,
                });
            }
        };
        el.addEventListener("wheel", onWheel, { passive: false });
        return () => el.removeEventListener("wheel", onWheel);
    }, [onViewportChange]);

    // Global keyboard shortcuts for visual canvas
    useEffect(() => {
        const isEditableTarget = (el: EventTarget | null): boolean => {
            if (!(el instanceof HTMLElement)) return false;
            const tag = el.tagName;
            return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
        };

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.code === "Space" && !isEditableTarget(e.target)) {
                e.preventDefault();
                setSpacePressed(true);
                return;
            }
            if (isEditableTarget(e.target)) return;

            const state = useVisualEditorStore.getState();
            const current = docRef.current;
            const mod = e.ctrlKey || e.metaKey;

            if (mod && e.key.toLowerCase() === "z") {
                e.preventDefault();
                if (e.shiftKey) {
                    const redone = redoDocument(diagramId, current);
                    if (redone) onCommitDocument(redone, false);
                } else {
                    const undone = undoDocument(diagramId, current);
                    if (undone) onCommitDocument(undone, false);
                }
                return;
            }
            if (mod && e.key.toLowerCase() === "y") {
                e.preventDefault();
                const redone = redoDocument(diagramId, current);
                if (redone) onCommitDocument(redone, false);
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
                    onCommitDocument(res.doc, false);
                    setSelection(res.newNodeIds, res.newConnectorIds);
                }
                return;
            }
            if (mod && e.key.toLowerCase() === "c") {
                if (state.selectedNodeIds.length > 0) {
                    const nodesToCopy = state.selectedNodeIds
                        .map((id) => current.nodes[id])
                        .filter(Boolean);
                    const idSet = new Set(nodesToCopy.map((n) => n.id));
                    const connsToCopy = current.connectorOrder
                        .map((cid) => current.connectors[cid])
                        .filter(
                            (c) =>
                                c &&
                                c.source.nodeId &&
                                c.target.nodeId &&
                                idSet.has(c.source.nodeId) &&
                                idSet.has(c.target.nodeId)
                        );
                    const assetsCopy: VisualDiagramDocument["assets"] = {};
                    for (const n of nodesToCopy) {
                        if (n.kind === "image" && current.assets[n.assetId]) {
                            assetsCopy[n.assetId] = current.assets[n.assetId];
                        }
                    }
                    setClipboard({ nodes: nodesToCopy, connectors: connsToCopy, assets: assetsCopy });
                    toast({ variant: "info", message: `Copied ${nodesToCopy.length} item(s).` });
                }
                return;
            }
            if (mod && e.key.toLowerCase() === "x") {
                if (state.selectedNodeIds.length > 0) {
                    const nodesToCopy = state.selectedNodeIds
                        .map((id) => current.nodes[id])
                        .filter(Boolean);
                    const idSet = new Set(nodesToCopy.map((n) => n.id));
                    const connsToCopy = current.connectorOrder
                        .map((cid) => current.connectors[cid])
                        .filter(
                            (c) =>
                                c &&
                                c.source.nodeId &&
                                c.target.nodeId &&
                                idSet.has(c.source.nodeId) &&
                                idSet.has(c.target.nodeId)
                        );
                    const assetsCopy: VisualDiagramDocument["assets"] = {};
                    for (const n of nodesToCopy) {
                        if (n.kind === "image" && current.assets[n.assetId]) {
                            assetsCopy[n.assetId] = current.assets[n.assetId];
                        }
                    }
                    setClipboard({ nodes: nodesToCopy, connectors: connsToCopy, assets: assetsCopy });
                    pushHistorySnapshot(diagramId, current);
                    onCommitDocument(
                        deleteSelectionFromDocument(current, state.selectedNodeIds, state.selectedConnectorIds),
                        false
                    );
                    clearSelection();
                }
                return;
            }
            if (mod && e.key.toLowerCase() === "v" && state.clipboard) {
                e.preventDefault();
                const clip = state.clipboard;
                if (clip.nodes.length === 0) return;
                pushHistorySnapshot(diagramId, current);
                const nextNodes = { ...current.nodes };
                const nextOrder = [...current.nodeOrder];
                const idMap = new Map<string, string>();
                const newIds: string[] = [];
                for (const n of clip.nodes) {
                    const newId = createDiagramId("node");
                    idMap.set(n.id, newId);
                    nextNodes[newId] = {
                        ...n,
                        id: newId,
                        x: n.x + 32,
                        y: n.y + 32,
                        groupId: undefined,
                        locked: false,
                    };
                    nextOrder.push(newId);
                    newIds.push(newId);
                }
                const nextConns = { ...current.connectors };
                const nextConnOrder = [...current.connectorOrder];
                for (const c of clip.connectors) {
                    const sId = c.source.nodeId ? idMap.get(c.source.nodeId) : undefined;
                    const tId = c.target.nodeId ? idMap.get(c.target.nodeId) : undefined;
                    if (!sId || !tId) continue;
                    const cid = createDiagramId("conn");
                    nextConns[cid] = {
                        ...c,
                        id: cid,
                        source: { ...c.source, nodeId: sId },
                        target: { ...c.target, nodeId: tId },
                    };
                    nextConnOrder.push(cid);
                }
                onCommitDocument(
                    {
                        ...current,
                        assets: { ...current.assets, ...clip.assets },
                        nodes: nextNodes,
                        nodeOrder: nextOrder,
                        connectors: nextConns,
                        connectorOrder: nextConnOrder,
                    },
                    false
                );
                setSelectedNodes(newIds);
                return;
            }
            if (mod && e.key.toLowerCase() === "g") {
                e.preventDefault();
                if (e.shiftKey) {
                    pushHistorySnapshot(diagramId, current);
                    onCommitDocument(ungroupNodesInDocument(current, state.selectedNodeIds), false);
                } else if (state.selectedNodeIds.length >= 2) {
                    pushHistorySnapshot(diagramId, current);
                    onCommitDocument(groupNodesInDocument(current, state.selectedNodeIds), false);
                }
                return;
            }
            if (mod && e.key.toLowerCase() === "l") {
                e.preventDefault();
                if (state.selectedNodeIds.length > 0 || state.selectedConnectorIds.length > 0) {
                    pushHistorySnapshot(diagramId, current);
                    onCommitDocument(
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
                onViewportChange({ ...current.viewport, zoom: 1 });
                return;
            }
            if (mod && (e.key === "=" || e.key === "+")) {
                e.preventDefault();
                onViewportChange({
                    ...current.viewport,
                    zoom: clamp(+(current.viewport.zoom + 0.15).toFixed(2), 0.1, 4),
                });
                return;
            }
            if (mod && (e.key === "-" || e.key === "_")) {
                e.preventDefault();
                onViewportChange({
                    ...current.viewport,
                    zoom: clamp(+(current.viewport.zoom - 0.15).toFixed(2), 0.1, 4),
                });
                return;
            }

            if (e.key === "Delete" || e.key === "Backspace") {
                if (state.selectedNodeIds.length > 0 || state.selectedConnectorIds.length > 0) {
                    e.preventDefault();
                    pushHistorySnapshot(diagramId, current);
                    onCommitDocument(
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
                        onCommitDocument({ ...current, nodes: nextNodes }, false);
                    }
                }
                return;
            }

            if (e.key === "Escape") {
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
                        setInlineTextDraft(node.text.content);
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

        window.addEventListener("keydown", onKeyDown);
        window.addEventListener("keyup", onKeyUp);
        return () => {
            window.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("keyup", onKeyUp);
        };
    }, [
        clearSelection,
        diagramId,
        fitToScreen,
        onCommitDocument,
        onViewportChange,
        pushHistorySnapshot,
        redoDocument,
        setActiveTool,
        setClipboard,
        setEditingConnectorId,
        setEditingNodeId,
        setSelectedNodes,
        setSelection,
        undoDocument,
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
                const current = docRef.current;
                const asset = await ingestImageFileAsAsset(file, current.assets);
                const maxW = 320;
                const scale = Math.min(1, maxW / asset.naturalWidth);
                const w = Math.max(60, Math.round(asset.naturalWidth * scale));
                const h = Math.max(40, Math.round(asset.naturalHeight * scale));
                const centerWorld = {
                    x: (viewportSize.width / 2 - current.viewport.x) / current.viewport.zoom - w / 2,
                    y: (viewportSize.height / 2 - current.viewport.y) / current.viewport.zoom - h / 2,
                };
                const imgNode = createImageNode({
                    assetId: asset.id,
                    name: asset.name,
                    x: centerWorld.x,
                    y: centerWorld.y,
                    width: w,
                    height: h,
                });
                pushHistorySnapshot(diagramId, current);
                onCommitDocument(
                    {
                        ...current,
                        assets: { ...current.assets, [asset.id]: asset },
                        nodes: { ...current.nodes, [imgNode.id]: imgNode },
                        nodeOrder: [...current.nodeOrder, imgNode.id],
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
    }, [diagramId, onCommitDocument, pushHistorySnapshot, setSelectedNodes, viewportSize.height, viewportSize.width]);

    const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
        if (editingNodeId || editingConnectorId) return;

        // Middle mouse, space+drag, or Pan tool
        if (e.button === 1 || spacePressed || activeTool === "pan") {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            setIsPanning(true);
            gestureRef.current = {
                kind: "pan",
                startClient: { x: e.clientX, y: e.clientY },
                startPan: { x: activeDoc.viewport.x, y: activeDoc.viewport.y },
            };
            return;
        }

        if (e.button !== 0) return;
        const worldPt = screenToWorld(e.clientX, e.clientY);

        if (activeTool === "text") {
            const textNode = createTextNode({
                x: activeDoc.canvas.snapToGrid
                    ? snapToGridValue(worldPt.x - 80, activeDoc.canvas.gridSize)
                    : worldPt.x - 80,
                y: activeDoc.canvas.snapToGrid
                    ? snapToGridValue(worldPt.y - 20, activeDoc.canvas.gridSize)
                    : worldPt.y - 20,
            });
            pushHistorySnapshot(diagramId, activeDoc);
            onCommitDocument(
                {
                    ...activeDoc,
                    nodes: { ...activeDoc.nodes, [textNode.id]: textNode },
                    nodeOrder: [...activeDoc.nodeOrder, textNode.id],
                },
                false
            );
            setSelectedNodes([textNode.id]);
            setInlineTextDraft(textNode.text.content);
            setEditingNodeId(textNode.id);
            setActiveTool("select");
            return;
        }

        if (activeTool === "connector") {
            const visibleNodes = activeDoc.nodeOrder
                .map((id) => activeDoc.nodes[id])
                .filter((n): n is DiagramNode => !!n && !n.hidden);
            const portHit = findNearestPortOnNodes(visibleNodes, worldPt, 20);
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

            if (activeTool === "connector") {
                const worldPt = screenToWorld(e.clientX, e.clientY);
                const nearest = findNearestPortOnNodes([node], worldPt, 120);
                containerRef.current?.querySelector("svg")?.setPointerCapture(e.pointerId);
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
            containerRef.current?.querySelector("svg")?.setPointerCapture(e.pointerId);
            gestureRef.current = {
                kind: "drag-nodes",
                startWorld: worldPt,
                snapshot: current,
                nodeIds: movableIds,
                initialPositions,
                moved: false,
            };
        },
        [activeTool, screenToWorld, setSelectedNodes, spacePressed, toggleNodeSelection]
    );

    const handlePortPointerDown = useCallback(
        (e: React.PointerEvent, nodeId: string, portId: string) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            const current = docRef.current;
            const node = current.nodes[nodeId];
            if (!node) return;
            const ports = getNodePortsWorld(node);
            const port = ports.find((p) => p.id === portId);
            if (!port) return;
            containerRef.current?.querySelector("svg")?.setPointerCapture(e.pointerId);
            gestureRef.current = {
                kind: "draw-connector",
                source: { nodeId, portId, x: port.x, y: port.y },
                currentWorld: { x: port.x, y: port.y },
                snapTarget: null,
            };
        },
        []
    );

    const handleConnectorPointerDown = useCallback(
        (e: React.PointerEvent, connectorId: string) => {
            if (e.button === 1 || spacePressed || activeTool === "pan") return;
            e.stopPropagation();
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
                setInlineTextDraft(node.text.content);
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
            setInlineLabelDraft(conn.label?.content ?? "");
            setEditingConnectorId(connectorId);
        },
        [setEditingConnectorId]
    );

    const handleResizeHandlePointerDown = (e: React.PointerEvent, handle: ResizeHandleId) => {
        if (e.button !== 0 || selectedNodeIds.length !== 1) return;
        e.stopPropagation();
        const current = docRef.current;
        const node = current.nodes[selectedNodeIds[0]];
        if (!node || node.locked) return;

        const isShapeLocked =
            node.kind === "shape" && !!getShapeDefinition(node.shapeType).aspectRatioLocked;
        const isImageLocked = node.kind === "image" && node.lockAspectRatio;

        containerRef.current?.querySelector("svg")?.setPointerCapture(e.pointerId);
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
        if (e.button !== 0 || selectedNodeIds.length !== 1) return;
        e.stopPropagation();
        const current = docRef.current;
        const node = current.nodes[selectedNodeIds[0]];
        if (!node || node.locked) return;
        const center = getNodeCenter(node);
        const worldPt = screenToWorld(e.clientX, e.clientY);
        const startAngle = (Math.atan2(worldPt.y - center.y, worldPt.x - center.x) * 180) / Math.PI;
        containerRef.current?.querySelector("svg")?.setPointerCapture(e.pointerId);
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
        if (e.button !== 0) return;
        e.stopPropagation();
        const current = docRef.current;
        const conn = current.connectors[connectorId];
        if (!conn || conn.locked) return;
        const worldPt = screenToWorld(e.clientX, e.clientY);
        containerRef.current?.querySelector("svg")?.setPointerCapture(e.pointerId);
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
        if (e.button !== 0) return;
        e.stopPropagation();
        const current = docRef.current;
        const conn = current.connectors[connectorId];
        if (!conn || conn.locked) return;
        containerRef.current?.querySelector("svg")?.setPointerCapture(e.pointerId);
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
        if (e.button !== 0) return;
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
        containerRef.current?.querySelector("svg")?.setPointerCapture(e.pointerId);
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
        onCommitDocument(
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
        const g = gestureRef.current;
        if (g.kind === "idle") {
            const worldPt = screenToWorld(e.clientX, e.clientY);
            const current = docRef.current;
            let hit: string | null = null;
            for (let i = current.nodeOrder.length - 1; i >= 0; i--) {
                const n = current.nodes[current.nodeOrder[i]];
                if (!n || n.hidden) continue;
                const b = getNodeAABB(n);
                if (
                    worldPt.x >= b.x - 12 &&
                    worldPt.x <= b.x + b.width + 12 &&
                    worldPt.y >= b.y - 12 &&
                    worldPt.y <= b.y + b.height + 12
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
                onViewportChange({
                    ...docRef.current.viewport,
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
            if (Math.hypot(rawDx, rawDy) > 1.5) g.moved = true;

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
                        .filter((id) => !movingSet.has(id))
                        .map((id) => snap.nodes[id])
                        .filter(Boolean);
                    const res = computeAlignmentGuides(movingBox, staticNodes, 6);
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
            if (lockAspect && (h.length === 2 || h === "e" || h === "w" || h === "n" || h === "s")) {
                const ratio = orig.width / Math.max(1, orig.height);
                if (h === "n" || h === "s") {
                    newW = Math.max(24, newH * ratio);
                } else {
                    newH = Math.max(24, newW / ratio);
                }
                if (h.includes("w")) left = right - newW;
                else right = left + newW;
                if (h.includes("n")) top = bottom - newH;
                else bottom = top + newH;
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
            const snapPort = findNearestPortOnNodes(visibleNodes, worldPt, 20);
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
            const snapPort = findNearestPortOnNodes(visibleNodes, worldPt, 20);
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
            const snap = docRef.current;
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

    const handleCanvasPointerUp = () => {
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
                onCommitDocument(finalDoc, false);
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
                onCommitDocument(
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
                onCommitDocument(finalDoc, false);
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
            onCommitDocument(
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
                    pushHistorySnapshot(diagramId, current);
                    onCommitDocument(
                        {
                            ...current,
                            assets: { ...current.assets, [asset.id]: asset },
                            nodes: { ...current.nodes, [imgNode.id]: imgNode },
                            nodeOrder: [...current.nodeOrder, imgNode.id],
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

    const commitInlineText = () => {
        if (!editingNodeId) return;
        const node = activeDoc.nodes[editingNodeId];
        setEditingNodeId(null);
        if (!node || !node.text || node.text.content === inlineTextDraft) return;
        pushHistorySnapshot(diagramId, activeDoc);
        onCommitDocument(
            {
                ...activeDoc,
                nodes: {
                    ...activeDoc.nodes,
                    [node.id]: {
                        ...node,
                        text: { ...node.text, content: inlineTextDraft },
                    },
                },
            },
            false
        );
    };

    const commitConnectorLabel = () => {
        if (!editingConnectorId) return;
        const conn = activeDoc.connectors[editingConnectorId];
        setEditingConnectorId(null);
        if (!conn) return;
        const trimmed = inlineLabelDraft.trim();
        if ((conn.label?.content ?? "") === trimmed) return;
        pushHistorySnapshot(diagramId, activeDoc);
        onCommitDocument(
            {
                ...activeDoc,
                connectors: {
                    ...activeDoc.connectors,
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
        const chain = [
            singleSelectedConnRouted.start.point,
            ...singleSelectedConn.waypoints,
            singleSelectedConnRouted.end.point,
        ];
        const mids: { idx: number; x: number; y: number }[] = [];
        for (let idx = 0; idx < chain.length - 1; idx++) {
            const pt = chain[idx];
            const nextPt = chain[idx + 1];
            if (Math.hypot(nextPt.x - pt.x, nextPt.y - pt.y) >= 34) {
                mids.push({ idx, x: (pt.x + nextPt.x) / 2, y: (pt.y + nextPt.y) / 2 });
            }
        }
        return mids;
    }, [singleSelectedConn, singleSelectedConnRouted]);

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

    const gridStep = Math.max(8, activeDoc.canvas.gridSize) * activeDoc.viewport.zoom;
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
                "relative flex-1 overflow-hidden select-none outline-none",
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
                    <div className="max-w-sm rounded-2xl border border-black/8 bg-[color-mix(in_srgb,var(--surface)_90%,transparent)] px-6 py-5 text-center shadow-lg backdrop-blur-md dark:border-white/10">
                        <p className="text-sm font-semibold text-[#141414] dark:text-white">
                            Blank Visual Canvas
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#141414]/60 dark:text-white/55">
                            Click or drag shapes from the Shape Library on the left, drop images
                            directly onto the canvas, or load a starter template.
                        </p>
                    </div>
                </div>
            )}

            <svg
                className="block h-full w-full touch-none"
                role="application"
                aria-label="Interactive diagram canvas"
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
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
                                onNodeContextMenu={(e, nid) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    if (!selectedSet.has(nid)) {
                                        setSelectedNodes(expandSelectionWithGroups(activeDoc, [nid]));
                                    }
                                    onOpenContextMenu({ x: e.clientX, y: e.clientY });
                                }}
                            />
                        );
                    })}

                    {/* Connectors layer */}
                    {activeDoc.connectorOrder.map((cid) => {
                        const conn = activeDoc.connectors[cid];
                        if (!conn) return null;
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
                                selected={selectedConnSet.has(conn.id)}
                                isEditingLabel={editingConnectorId === conn.id}
                                onConnectorPointerDown={handleConnectorPointerDown}
                                onConnectorDoubleClick={handleConnectorDoubleClick}
                                onConnectorContextMenu={(e, id) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setSelectedConnectors([id]);
                                    onOpenContextMenu({ x: e.clientX, y: e.clientY });
                                }}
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
                            const r = 4.5 / activeDoc.viewport.zoom;
                            const isHot =
                                hoveredPort?.nodeId === portNode.id && hoveredPort?.portId === port.id;
                            return (
                                <circle
                                    key={`${portNode.id}:${port.id}`}
                                    cx={port.x}
                                    cy={port.y}
                                    r={isHot ? r * 1.35 : r}
                                    fill={isHot ? "#1856ff" : "#ffffff"}
                                    stroke="#1856ff"
                                    strokeWidth={1.5 / activeDoc.viewport.zoom}
                                    className="cursor-crosshair"
                                    onPointerEnter={() =>
                                        setHoveredPort({ nodeId: portNode.id, portId: port.id })
                                    }
                                    onPointerLeave={() => setHoveredPort(null)}
                                    onPointerDown={(e) =>
                                        handlePortPointerDown(e, portNode.id, port.id)
                                    }
                                />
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
                                                style={{ cursor: h.cursor }}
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

                return (
                    <textarea
                        autoFocus
                        value={inlineTextDraft}
                        onChange={(e) => setInlineTextDraft(e.target.value)}
                        onBlur={commitInlineText}
                        onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                            if (e.key === "Escape") {
                                setEditingNodeId(null);
                            } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey || editingNode.kind === "shape")) {
                                if (!e.shiftKey) {
                                    e.preventDefault();
                                    commitInlineText();
                                }
                            }
                        }}
                        aria-label="Edit node text"
                        className="absolute z-30 resize-none rounded-md border-2 border-[#1856FF] bg-white/95 px-2 py-1 text-slate-900 shadow-md outline-none"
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
                            transform: editingNode.rotation
                                ? `rotate(${editingNode.rotation}deg)`
                                : undefined,
                        }}
                    />
                );
            })()}

            {/* Inline connector label editor */}
            {editingConn && editingConnRouted && (
                <input
                    autoFocus
                    type="text"
                    value={inlineLabelDraft}
                    onChange={(e) => setInlineLabelDraft(e.target.value)}
                    onBlur={commitConnectorLabel}
                    onKeyDown={(e) => {
                        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                        if (e.key === "Enter") {
                            e.preventDefault();
                            commitConnectorLabel();
                        } else if (e.key === "Escape") {
                            setEditingConnectorId(null);
                        }
                    }}
                    placeholder="Connector label..."
                    aria-label="Edit connector label"
                    className="absolute z-30 w-36 -translate-x-1/2 -translate-y-1/2 rounded-md border-2 border-[#1856FF] bg-white px-2 py-1 text-center text-xs font-semibold text-slate-900 shadow-lg outline-none"
                    style={{
                        left:
                            activeDoc.viewport.x +
                            editingConnRouted.labelPoint.x * activeDoc.viewport.zoom,
                        top:
                            activeDoc.viewport.y +
                            editingConnRouted.labelPoint.y * activeDoc.viewport.zoom,
                    }}
                />
            )}

            {showMinimap && (
                <CanvasMinimap
                    doc={activeDoc}
                    viewportWidth={viewportSize.width}
                    viewportHeight={viewportSize.height}
                    onPanTo={(x, y) => onViewportChange({ ...activeDoc.viewport, x, y })}
                />
            )}
        </div>
    );
}
