import { createDiagramId } from "./id";
import {
    VISUAL_DOCUMENT_SCHEMA_VERSION,
    type ArrowMarkerType,
    type CanvasSettings,
    type ConnectorRouteType,
    type DiagramConnector,
    type DiagramImageAsset,
    type DiagramNode,
    type ImageNode,
    type NodeStyle,
    type NodeTextConfig,
    type Point,
    type ShapeId,
    type ShapeNode,
    type TextNode,
    type VisualDiagramDocument,
} from "./visualTypes";

export const DEFAULT_FONT_FAMILY = "Plus Jakarta Sans, system-ui, sans-serif";
export const MONO_FONT_FAMILY = "JetBrains Mono, ui-monospace, monospace";

export function createDefaultCanvasSettings(): CanvasSettings {
    return {
        backgroundColor: "#f8fafd",
        transparentBackground: false,
        showGrid: true,
        gridSize: 20,
        gridStyle: "dots",
        snapToGrid: true,
        snapToGuides: true,
    };
}

export function createEmptyVisualDocument(): VisualDiagramDocument {
    return {
        version: VISUAL_DOCUMENT_SCHEMA_VERSION,
        canvas: createDefaultCanvasSettings(),
        viewport: { x: 80, y: 60, zoom: 1 },
        assets: {},
        nodes: {},
        nodeOrder: [],
        connectors: {},
        connectorOrder: [],
        groups: {},
        layers: [{ id: "layer-default", name: "Default", visible: true, locked: false }],
    };
}

export function createDefaultNodeStyle(overrides?: Partial<NodeStyle>): NodeStyle {
    return {
        fill: "#ffffff",
        fillOpacity: 1,
        stroke: "#cbd5e1",
        strokeWidth: 1.75,
        strokeStyle: "solid",
        accentColor: "#1856ff",
        cornerRadius: 10,
        shadow: true,
        ...overrides,
    };
}

export function createDefaultTextConfig(overrides?: Partial<NodeTextConfig>): NodeTextConfig {
    return {
        content: "",
        fontFamily: DEFAULT_FONT_FAMILY,
        fontSize: 13,
        fontWeight: 600,
        fontStyle: "normal",
        color: "#0f172a",
        align: "center",
        verticalAlign: "middle",
        padding: 10,
        lineHeight: 1.3,
        ...overrides,
    };
}

export function createShapeNode(params: {
    id?: string;
    shapeType: ShapeId;
    x: number;
    y: number;
    width: number;
    height: number;
    label?: string;
    style?: Partial<NodeStyle>;
    text?: Partial<NodeTextConfig>;
    rotation?: number;
    opacity?: number;
}): ShapeNode {
    const isTech = params.shapeType.startsWith("tech-");
    return {
        id: params.id ?? createDiagramId("node"),
        kind: "shape",
        shapeType: params.shapeType,
        x: Math.round(params.x),
        y: Math.round(params.y),
        width: Math.max(24, Math.round(params.width)),
        height: Math.max(24, Math.round(params.height)),
        rotation: params.rotation ?? 0,
        opacity: params.opacity ?? 1,
        locked: false,
        layerId: "layer-default",
        style: createDefaultNodeStyle(params.style),
        text: createDefaultTextConfig({
            content: params.label ?? "",
            verticalAlign: isTech ? "bottom" : "middle",
            fontSize: isTech ? 12 : 13,
            padding: isTech ? 8 : 10,
            ...params.text,
        }),
    };
}

export function createTextNode(params: {
    id?: string;
    x: number;
    y: number;
    width?: number;
    height?: number;
    content?: string;
    style?: Partial<NodeStyle>;
    text?: Partial<NodeTextConfig>;
}): TextNode {
    return {
        id: params.id ?? createDiagramId("text"),
        kind: "text",
        x: Math.round(params.x),
        y: Math.round(params.y),
        width: Math.max(40, Math.round(params.width ?? 180)),
        height: Math.max(28, Math.round(params.height ?? 48)),
        rotation: 0,
        opacity: 1,
        locked: false,
        layerId: "layer-default",
        style: createDefaultNodeStyle({
            fill: "transparent",
            fillOpacity: 0,
            stroke: "transparent",
            strokeWidth: 0,
            strokeStyle: "none",
            shadow: false,
            cornerRadius: 6,
            ...params.style,
        }),
        text: createDefaultTextConfig({
            content: params.content ?? "Double-click to edit",
            fontSize: 15,
            fontWeight: 500,
            align: "left",
            verticalAlign: "middle",
            padding: 6,
            ...params.text,
        }),
    };
}

export function createImageNode(params: {
    id?: string;
    assetId: string;
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
}): ImageNode {
    return {
        id: params.id ?? createDiagramId("img"),
        kind: "image",
        assetId: params.assetId,
        alt: params.name,
        fit: "contain",
        lockAspectRatio: true,
        borderRadius: 8,
        x: Math.round(params.x),
        y: Math.round(params.y),
        width: Math.max(24, Math.round(params.width)),
        height: Math.max(24, Math.round(params.height)),
        rotation: 0,
        opacity: 1,
        locked: false,
        layerId: "layer-default",
        style: createDefaultNodeStyle({
            fill: "transparent",
            fillOpacity: 0,
            stroke: "transparent",
            strokeWidth: 0,
            strokeStyle: "none",
            shadow: false,
            cornerRadius: 8,
        }),
    };
}

export function createConnector(params: {
    id?: string;
    routeType?: ConnectorRouteType;
    source: { nodeId?: string; portId?: string; x: number; y: number };
    target: { nodeId?: string; portId?: string; x: number; y: number };
    startMarker?: ArrowMarkerType;
    endMarker?: ArrowMarkerType;
    stroke?: string;
    strokeWidth?: number;
    strokeStyle?: "solid" | "dashed" | "dotted";
    label?: string;
    waypoints?: Point[];
}): DiagramConnector {
    return {
        id: params.id ?? createDiagramId("conn"),
        routeType: params.routeType ?? "orthogonal",
        source: { ...params.source },
        target: { ...params.target },
        waypoints: params.waypoints ? params.waypoints.map((p) => ({ ...p })) : [],
        curvature: 0.45,
        startMarker: params.startMarker ?? "none",
        endMarker: params.endMarker ?? "arrow",
        style: {
            stroke: params.stroke ?? "#475569",
            strokeWidth: params.strokeWidth ?? 2,
            strokeStyle: params.strokeStyle ?? "solid",
            opacity: 1,
        },
        label: params.label
            ? {
                  content: params.label,
                  position: 0.5,
                  fontSize: 11,
                  fontFamily: DEFAULT_FONT_FAMILY,
                  fontWeight: 600,
                  color: "#334155",
                  backgroundColor: "#ffffff",
              }
            : undefined,
    };
}

/**
 * Shallow-structural clone of a visual diagram document for undo snapshots.
 * Reuses immutable `assets` map references to avoid copying large image data URLs.
 */
export function cloneVisualDocumentForHistory(doc: VisualDiagramDocument): VisualDiagramDocument {
    const nodes: Record<string, DiagramNode> = {};
    for (const id of Object.keys(doc.nodes)) {
        const n = doc.nodes[id];
        nodes[id] = {
            ...n,
            style: { ...n.style },
            text: n.text ? { ...n.text } : undefined,
            ...(n.kind === "image" && n.crop ? { crop: { ...n.crop } } : {}),
        } as DiagramNode;
    }
    const connectors: Record<string, DiagramConnector> = {};
    for (const id of Object.keys(doc.connectors)) {
        const c = doc.connectors[id];
        connectors[id] = {
            ...c,
            source: { ...c.source },
            target: { ...c.target },
            waypoints: c.waypoints.map((p) => ({ ...p })),
            style: { ...c.style },
            label: c.label ? { ...c.label } : undefined,
        };
    }
    const groups: VisualDiagramDocument["groups"] = {};
    for (const id of Object.keys(doc.groups)) {
        const g = doc.groups[id];
        groups[id] = { ...g, memberIds: [...g.memberIds] };
    }
    return {
        ...doc,
        canvas: { ...doc.canvas },
        viewport: { ...doc.viewport },
        assets: doc.assets,
        nodes,
        nodeOrder: [...doc.nodeOrder],
        connectors,
        connectorOrder: [...doc.connectorOrder],
        groups,
        layers: doc.layers.map((l) => ({ ...l })),
    };
}

export function addAssetToDocument(
    doc: VisualDiagramDocument,
    asset: DiagramImageAsset
): VisualDiagramDocument {
    return {
        ...doc,
        assets: {
            ...doc.assets,
            [asset.id]: asset,
        },
    };
}
