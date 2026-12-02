import { create } from "zustand";
import type {
    ArrowMarkerType,
    ConnectorRouteType,
    ConnectorStrokeStyle,
    DiagramConnector,
    DiagramImageAsset,
    DiagramNode,
    ShapeCategory,
    VisualDiagramDocument,
} from "@/types/diagram.types";
import { cloneVisualDocumentForHistory } from "@/lib/diagrams/documentFactory";

export type CanvasToolMode = "select" | "pan" | "connector" | "text";

export interface ClipboardPayload {
    nodes: DiagramNode[];
    connectors: DiagramConnector[];
    assets: Record<string, DiagramImageAsset>;
}

export interface ConnectorToolDefaults {
    routeType: ConnectorRouteType;
    startMarker: ArrowMarkerType;
    endMarker: ArrowMarkerType;
    strokeStyle: ConnectorStrokeStyle;
    stroke: string;
    strokeWidth: number;
}

const MAX_HISTORY_ENTRIES = 80;

interface HistoryBucket {
    past: VisualDiagramDocument[];
    future: VisualDiagramDocument[];
}

interface VisualEditorState {
    selectedNodeIds: string[];
    selectedConnectorIds: string[];
    activeTool: CanvasToolMode;
    connectorDefaults: ConnectorToolDefaults;
    editingNodeId: string | null;
    editingConnectorId: string | null;
    clipboard: ClipboardPayload | null;
    historyByDiagram: Record<string, HistoryBucket>;
    shapeSearchQuery: string;
    activeShapeCategory: ShapeCategory | "all";
    shapeLibraryOpen: boolean;
    inspectorOpen: boolean;
    showMinimap: boolean;
    cropNodeId: string | null;

    setSelectedNodes: (ids: string[]) => void;
    toggleNodeSelection: (id: string, additive: boolean) => void;
    setSelectedConnectors: (ids: string[]) => void;
    setSelection: (nodeIds: string[], connectorIds: string[]) => void;
    clearSelection: () => void;

    setActiveTool: (tool: CanvasToolMode) => void;
    updateConnectorDefaults: (patch: Partial<ConnectorToolDefaults>) => void;
    setEditingNodeId: (id: string | null) => void;
    setEditingConnectorId: (id: string | null) => void;
    setClipboard: (payload: ClipboardPayload | null) => void;

    setShapeSearchQuery: (q: string) => void;
    setActiveShapeCategory: (cat: ShapeCategory | "all") => void;
    setShapeLibraryOpen: (open: boolean) => void;
    setInspectorOpen: (open: boolean) => void;
    setShowMinimap: (show: boolean) => void;
    setCropNodeId: (id: string | null) => void;

    pushHistorySnapshot: (diagramId: string, snapshot: VisualDiagramDocument) => void;
    undoDocument: (
        diagramId: string,
        currentDoc: VisualDiagramDocument
    ) => VisualDiagramDocument | null;
    redoDocument: (
        diagramId: string,
        currentDoc: VisualDiagramDocument
    ) => VisualDiagramDocument | null;
    clearHistoryForDiagram: (diagramId: string) => void;
}

export const useVisualEditorStore = create<VisualEditorState>((set, get) => ({
    selectedNodeIds: [],
    selectedConnectorIds: [],
    activeTool: "select",
    connectorDefaults: {
        routeType: "orthogonal",
        startMarker: "none",
        endMarker: "arrow",
        strokeStyle: "solid",
        stroke: "#475569",
        strokeWidth: 2,
    },
    editingNodeId: null,
    editingConnectorId: null,
    clipboard: null,
    historyByDiagram: {},
    shapeSearchQuery: "",
    activeShapeCategory: "all",
    shapeLibraryOpen: typeof window !== "undefined" ? window.innerWidth >= 768 : true,
    inspectorOpen: typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
    showMinimap: true,
    cropNodeId: null,

    setSelectedNodes: (ids) =>
        set({ selectedNodeIds: ids, selectedConnectorIds: [], editingConnectorId: null }),

    toggleNodeSelection: (id, additive) =>
        set((s) => {
            if (!additive) {
                return { selectedNodeIds: [id], selectedConnectorIds: [], editingConnectorId: null };
            }
            const exists = s.selectedNodeIds.includes(id);
            return {
                selectedNodeIds: exists
                    ? s.selectedNodeIds.filter((item) => item !== id)
                    : [...s.selectedNodeIds, id],
                selectedConnectorIds: [],
            };
        }),

    setSelectedConnectors: (ids) =>
        set({ selectedConnectorIds: ids, selectedNodeIds: [], editingNodeId: null }),

    setSelection: (nodeIds, connectorIds) =>
        set({ selectedNodeIds: nodeIds, selectedConnectorIds: connectorIds }),

    clearSelection: () =>
        set({
            selectedNodeIds: [],
            selectedConnectorIds: [],
            editingNodeId: null,
            editingConnectorId: null,
        }),

    setActiveTool: (tool) => set({ activeTool: tool }),

    updateConnectorDefaults: (patch) =>
        set((s) => ({ connectorDefaults: { ...s.connectorDefaults, ...patch } })),

    setEditingNodeId: (id) => set({ editingNodeId: id, editingConnectorId: null }),
    setEditingConnectorId: (id) => set({ editingConnectorId: id, editingNodeId: null }),
    setClipboard: (payload) => set({ clipboard: payload }),

    setShapeSearchQuery: (q) => set({ shapeSearchQuery: q }),
    setActiveShapeCategory: (cat) => set({ activeShapeCategory: cat }),
    setShapeLibraryOpen: (open) => set({ shapeLibraryOpen: open }),
    setInspectorOpen: (open) => set({ inspectorOpen: open }),
    setShowMinimap: (show) => set({ showMinimap: show }),
    setCropNodeId: (id) => set({ cropNodeId: id }),

    pushHistorySnapshot: (diagramId, snapshot) =>
        set((s) => {
            const bucket = s.historyByDiagram[diagramId] ?? { past: [], future: [] };
            const cloned = cloneVisualDocumentForHistory(snapshot);
            const past =
                bucket.past.length >= MAX_HISTORY_ENTRIES
                    ? [...bucket.past.slice(bucket.past.length - MAX_HISTORY_ENTRIES + 1), cloned]
                    : [...bucket.past, cloned];
            return {
                historyByDiagram: {
                    ...s.historyByDiagram,
                    [diagramId]: { past, future: [] },
                },
            };
        }),

    undoDocument: (diagramId, currentDoc) => {
        const bucket = get().historyByDiagram[diagramId];
        if (!bucket || bucket.past.length === 0) return null;
        const previous = bucket.past[bucket.past.length - 1];
        const nextPast = bucket.past.slice(0, -1);
        const currentClone = cloneVisualDocumentForHistory(currentDoc);
        set((s) => ({
            historyByDiagram: {
                ...s.historyByDiagram,
                [diagramId]: {
                    past: nextPast,
                    future: [currentClone, ...bucket.future].slice(0, MAX_HISTORY_ENTRIES),
                },
            },
            editingNodeId: null,
            editingConnectorId: null,
        }));
        return cloneVisualDocumentForHistory(previous);
    },

    redoDocument: (diagramId, currentDoc) => {
        const bucket = get().historyByDiagram[diagramId];
        if (!bucket || bucket.future.length === 0) return null;
        const nextDoc = bucket.future[0];
        const nextFuture = bucket.future.slice(1);
        const currentClone = cloneVisualDocumentForHistory(currentDoc);
        set((s) => ({
            historyByDiagram: {
                ...s.historyByDiagram,
                [diagramId]: {
                    past: [...bucket.past, currentClone].slice(-MAX_HISTORY_ENTRIES),
                    future: nextFuture,
                },
            },
            editingNodeId: null,
            editingConnectorId: null,
        }));
        return cloneVisualDocumentForHistory(nextDoc);
    },

    clearHistoryForDiagram: (diagramId) =>
        set((s) => {
            if (!s.historyByDiagram[diagramId]) return s;
            const rest = { ...s.historyByDiagram };
            delete rest[diagramId];
            return { historyByDiagram: rest };
        }),
}));
