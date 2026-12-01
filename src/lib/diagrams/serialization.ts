import {
    DIAGRAM_FILE_SCHEMA,
    VISUAL_DOCUMENT_SCHEMA_VERSION,
    type ArrowMarkerType,
    type CanvasSettings,
    type ConnectorRouteType,
    type DiagramConnector,
    type DiagramGroup,
    type DiagramImageAsset,
    type DiagramLayer,
    type DiagramNode,
    type DiagramRecord,
    type DiagramType,
    type DiagramEngine,
    type NativeDiagramEnvelope,
    type Point,
    type ShapeId,
    type VisualDiagramDocument,
} from "@/types/diagram.types";
import {
    createDefaultCanvasSettings,
    createDefaultNodeStyle,
    createDefaultTextConfig,
    createEmptyVisualDocument,
} from "./documentFactory";
import { createDiagramId } from "./id";

const VALID_ENGINES = new Set<DiagramEngine>(["visual", "mermaid", "plantuml"]);
const VALID_TYPES = new Set<DiagramType>([
    "architecture",
    "flowchart",
    "erd",
    "usecase",
    "activity",
    "workflow",
    "sequence",
    "class",
]);
const VALID_ROUTE_TYPES = new Set<ConnectorRouteType>(["straight", "orthogonal", "curved", "polyline"]);
const VALID_MARKERS = new Set<ArrowMarkerType>([
    "none",
    "arrow",
    "arrow-open",
    "diamond",
    "diamond-filled",
    "circle",
    "bar",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asFiniteNumber(value: unknown, fallback: number, min?: number, max?: number): number {
    if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
    let next = value;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    return next;
}

function asString(value: unknown, fallback: string): string {
    return typeof value === "string" ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
    return typeof value === "boolean" ? value : fallback;
}

function normalizeCanvasSettings(raw: unknown): CanvasSettings {
    const defaults = createDefaultCanvasSettings();
    if (!isRecord(raw)) return defaults;
    return {
        backgroundColor: asString(raw.backgroundColor, defaults.backgroundColor),
        transparentBackground: asBoolean(raw.transparentBackground, false),
        showGrid: asBoolean(raw.showGrid, defaults.showGrid),
        gridSize: asFiniteNumber(raw.gridSize, defaults.gridSize, 8, 120),
        gridStyle: raw.gridStyle === "lines" ? "lines" : "dots",
        snapToGrid: asBoolean(raw.snapToGrid, defaults.snapToGrid),
        snapToGuides: asBoolean(raw.snapToGuides, defaults.snapToGuides),
    };
}

function normalizeTextConfig(raw: unknown, fallbackAlign: "left" | "center" | "right" = "center") {
    const defaults = createDefaultTextConfig({ align: fallbackAlign });
    if (!isRecord(raw)) return defaults;
    const weight = raw.fontWeight;
    const safeWeight = weight === 400 || weight === 500 || weight === 600 || weight === 700 ? weight : defaults.fontWeight;
    return {
        content: asString(raw.content, defaults.content),
        fontFamily: asString(raw.fontFamily, defaults.fontFamily),
        fontSize: asFiniteNumber(raw.fontSize, defaults.fontSize, 8, 144),
        fontWeight: safeWeight,
        fontStyle: raw.fontStyle === "italic" ? ("italic" as const) : ("normal" as const),
        color: asString(raw.color, defaults.color),
        align:
            raw.align === "left" || raw.align === "center" || raw.align === "right"
                ? raw.align
                : defaults.align,
        verticalAlign:
            raw.verticalAlign === "top" || raw.verticalAlign === "middle" || raw.verticalAlign === "bottom"
                ? raw.verticalAlign
                : defaults.verticalAlign,
        padding: asFiniteNumber(raw.padding, defaults.padding, 0, 64),
        backgroundColor: typeof raw.backgroundColor === "string" ? raw.backgroundColor : undefined,
        lineHeight: asFiniteNumber(raw.lineHeight, defaults.lineHeight, 1, 2.5),
    };
}

function normalizeNodeStyle(raw: unknown) {
    const defaults = createDefaultNodeStyle();
    if (!isRecord(raw)) return defaults;
    const strokeStyle =
        raw.strokeStyle === "solid" ||
        raw.strokeStyle === "dashed" ||
        raw.strokeStyle === "dotted" ||
        raw.strokeStyle === "none"
            ? raw.strokeStyle
            : defaults.strokeStyle;
    return {
        fill: asString(raw.fill, defaults.fill),
        fillOpacity: asFiniteNumber(raw.fillOpacity, defaults.fillOpacity, 0, 1),
        stroke: asString(raw.stroke, defaults.stroke),
        strokeWidth: asFiniteNumber(raw.strokeWidth, defaults.strokeWidth, 0, 24),
        strokeStyle,
        accentColor: typeof raw.accentColor === "string" ? raw.accentColor : defaults.accentColor,
        cornerRadius: asFiniteNumber(raw.cornerRadius, defaults.cornerRadius ?? 10, 0, 120),
        shadow: asBoolean(raw.shadow, defaults.shadow ?? true),
    };
}

function normalizePoints(raw: unknown): Point[] {
    if (!Array.isArray(raw)) return [];
    const pts: Point[] = [];
    for (const item of raw) {
        if (isRecord(item) && typeof item.x === "number" && typeof item.y === "number") {
            if (Number.isFinite(item.x) && Number.isFinite(item.y)) {
                pts.push({ x: item.x, y: item.y });
            }
        }
    }
    return pts;
}

export function validateVisualDocument(raw: unknown): {
    doc: VisualDiagramDocument | null;
    error?: string;
} {
    if (!isRecord(raw)) {
        return { doc: null, error: "Invalid visual document structure." };
    }
    const base = createEmptyVisualDocument();
    const version = asFiniteNumber(raw.version, VISUAL_DOCUMENT_SCHEMA_VERSION, 1);
    if (version > VISUAL_DOCUMENT_SCHEMA_VERSION) {
        return {
            doc: null,
            error: `Unsupported diagram schema version (${version}).`,
        };
    }

    const assets: Record<string, DiagramImageAsset> = {};
    if (isRecord(raw.assets)) {
        for (const [id, entry] of Object.entries(raw.assets)) {
            if (!isRecord(entry) || typeof entry.dataUrl !== "string") continue;
            if (!entry.dataUrl.startsWith("data:image/")) continue;
            assets[id] = {
                id,
                name: asString(entry.name, "Image"),
                mimeType: asString(entry.mimeType, "image/png"),
                dataUrl: entry.dataUrl,
                naturalWidth: asFiniteNumber(entry.naturalWidth, 320, 1, 16384),
                naturalHeight: asFiniteNumber(entry.naturalHeight, 240, 1, 16384),
                byteSize: asFiniteNumber(entry.byteSize, entry.dataUrl.length, 0),
                hash: typeof entry.hash === "string" ? entry.hash : undefined,
            };
        }
    }

    const nodes: Record<string, DiagramNode> = {};
    if (isRecord(raw.nodes)) {
        for (const [id, entry] of Object.entries(raw.nodes)) {
            if (!isRecord(entry)) continue;
            const kind = entry.kind;
            const common = {
                id,
                x: asFiniteNumber(entry.x, 100),
                y: asFiniteNumber(entry.y, 100),
                width: asFiniteNumber(entry.width, 140, 20, 10000),
                height: asFiniteNumber(entry.height, 90, 20, 10000),
                rotation: asFiniteNumber(entry.rotation, 0, -3600, 3600),
                opacity: asFiniteNumber(entry.opacity, 1, 0, 1),
                locked: asBoolean(entry.locked, false),
                hidden: asBoolean(entry.hidden, false),
                groupId: typeof entry.groupId === "string" ? entry.groupId : undefined,
                layerId: typeof entry.layerId === "string" ? entry.layerId : "layer-default",
                style: normalizeNodeStyle(entry.style),
            };

            if (kind === "text") {
                nodes[id] = {
                    ...common,
                    kind: "text",
                    text: normalizeTextConfig(entry.text, "left"),
                };
            } else if (kind === "image" && typeof entry.assetId === "string" && assets[entry.assetId]) {
                let crop: { x: number; y: number; width: number; height: number } | undefined;
                if (isRecord(entry.crop)) {
                    const cx = asFiniteNumber(entry.crop.x, 0, 0, 0.95);
                    const cy = asFiniteNumber(entry.crop.y, 0, 0, 0.95);
                    const cw = asFiniteNumber(entry.crop.width, 1 - cx, 0.05, 1 - cx);
                    const ch = asFiniteNumber(entry.crop.height, 1 - cy, 0.05, 1 - cy);
                    crop = { x: cx, y: cy, width: cw, height: ch };
                }
                nodes[id] = {
                    ...common,
                    kind: "image",
                    assetId: entry.assetId,
                    fit:
                        entry.fit === "cover" || entry.fit === "fill" || entry.fit === "contain"
                            ? entry.fit
                            : "contain",
                    lockAspectRatio: asBoolean(entry.lockAspectRatio, true),
                    crop,
                    borderRadius: asFiniteNumber(entry.borderRadius, 8, 0, 500),
                    alt: asString(entry.alt, assets[entry.assetId].name),
                };
            } else if (kind === "shape") {
                const shapeType = asString(entry.shapeType, "rectangle") as ShapeId;
                nodes[id] = {
                    ...common,
                    kind: "shape",
                    shapeType,
                    text: normalizeTextConfig(entry.text, "center"),
                };
            }
        }
    }

    const nodeOrderRaw = Array.isArray(raw.nodeOrder) ? raw.nodeOrder : Object.keys(nodes);
    const seenNodes = new Set<string>();
    const nodeOrder: string[] = [];
    for (const id of nodeOrderRaw) {
        if (typeof id === "string" && nodes[id] && !seenNodes.has(id)) {
            seenNodes.add(id);
            nodeOrder.push(id);
        }
    }
    for (const id of Object.keys(nodes)) {
        if (!seenNodes.has(id)) nodeOrder.push(id);
    }

    const connectors: Record<string, DiagramConnector> = {};
    if (isRecord(raw.connectors)) {
        for (const [id, entry] of Object.entries(raw.connectors)) {
            if (!isRecord(entry) || !isRecord(entry.source) || !isRecord(entry.target)) continue;
            const srcNodeId =
                typeof entry.source.nodeId === "string" && nodes[entry.source.nodeId]
                    ? entry.source.nodeId
                    : undefined;
            const tgtNodeId =
                typeof entry.target.nodeId === "string" && nodes[entry.target.nodeId]
                    ? entry.target.nodeId
                    : undefined;
            const routeType = VALID_ROUTE_TYPES.has(entry.routeType as ConnectorRouteType)
                ? (entry.routeType as ConnectorRouteType)
                : "orthogonal";
            const startMarker = VALID_MARKERS.has(entry.startMarker as ArrowMarkerType)
                ? (entry.startMarker as ArrowMarkerType)
                : "none";
            const endMarker = VALID_MARKERS.has(entry.endMarker as ArrowMarkerType)
                ? (entry.endMarker as ArrowMarkerType)
                : "arrow";

            const styleRaw = isRecord(entry.style) ? entry.style : {};
            const strokeStyle =
                styleRaw.strokeStyle === "dashed" || styleRaw.strokeStyle === "dotted"
                    ? styleRaw.strokeStyle
                    : "solid";

            let label: DiagramConnector["label"];
            if (isRecord(entry.label) && typeof entry.label.content === "string") {
                const lw = entry.label.fontWeight;
                label = {
                    content: entry.label.content,
                    position: asFiniteNumber(entry.label.position, 0.5, 0.05, 0.95),
                    fontSize: asFiniteNumber(entry.label.fontSize, 11, 8, 48),
                    fontFamily: asString(entry.label.fontFamily, "Plus Jakarta Sans, system-ui, sans-serif"),
                    fontWeight: lw === 400 || lw === 500 || lw === 600 || lw === 700 ? lw : 600,
                    color: asString(entry.label.color, "#334155"),
                    backgroundColor: asString(entry.label.backgroundColor, "#ffffff"),
                };
            }

            connectors[id] = {
                id,
                routeType,
                source: {
                    nodeId: srcNodeId,
                    portId: typeof entry.source.portId === "string" ? entry.source.portId : undefined,
                    x: asFiniteNumber(entry.source.x, 100),
                    y: asFiniteNumber(entry.source.y, 100),
                },
                target: {
                    nodeId: tgtNodeId,
                    portId: typeof entry.target.portId === "string" ? entry.target.portId : undefined,
                    x: asFiniteNumber(entry.target.x, 260),
                    y: asFiniteNumber(entry.target.y, 100),
                },
                waypoints: normalizePoints(entry.waypoints),
                curvature: asFiniteNumber(entry.curvature, 0.45, 0, 2),
                startMarker,
                endMarker,
                style: {
                    stroke: asString(styleRaw.stroke, "#475569"),
                    strokeWidth: asFiniteNumber(styleRaw.strokeWidth, 2, 0.5, 20),
                    strokeStyle,
                    opacity: asFiniteNumber(styleRaw.opacity, 1, 0, 1),
                },
                label,
                locked: asBoolean(entry.locked, false),
            };
        }
    }

    const connOrderRaw = Array.isArray(raw.connectorOrder)
        ? raw.connectorOrder
        : Object.keys(connectors);
    const seenConns = new Set<string>();
    const connectorOrder: string[] = [];
    for (const id of connOrderRaw) {
        if (typeof id === "string" && connectors[id] && !seenConns.has(id)) {
            seenConns.add(id);
            connectorOrder.push(id);
        }
    }
    for (const id of Object.keys(connectors)) {
        if (!seenConns.has(id)) connectorOrder.push(id);
    }

    const groups: Record<string, DiagramGroup> = {};
    if (isRecord(raw.groups)) {
        for (const [id, entry] of Object.entries(raw.groups)) {
            if (!isRecord(entry) || !Array.isArray(entry.memberIds)) continue;
            const members = entry.memberIds.filter(
                (mid): mid is string => typeof mid === "string" && !!nodes[mid]
            );
            if (members.length > 0) {
                groups[id] = {
                    id,
                    name: asString(entry.name, "Group"),
                    memberIds: members,
                    locked: asBoolean(entry.locked, false),
                };
            }
        }
    }

    const layers: DiagramLayer[] = [];
    if (Array.isArray(raw.layers)) {
        for (const entry of raw.layers) {
            if (!isRecord(entry) || typeof entry.id !== "string") continue;
            layers.push({
                id: entry.id,
                name: asString(entry.name, "Layer"),
                visible: asBoolean(entry.visible, true),
                locked: asBoolean(entry.locked, false),
            });
        }
    }
    if (layers.length === 0) {
        layers.push(...base.layers);
    }

    const vpRaw = isRecord(raw.viewport) ? raw.viewport : {};
    const viewport = {
        x: asFiniteNumber(vpRaw.x, base.viewport.x),
        y: asFiniteNumber(vpRaw.y, base.viewport.y),
        zoom: asFiniteNumber(vpRaw.zoom, base.viewport.zoom, 0.1, 5),
    };

    return {
        doc: {
            version: VISUAL_DOCUMENT_SCHEMA_VERSION,
            canvas: normalizeCanvasSettings(raw.canvas),
            viewport,
            assets,
            nodes,
            nodeOrder,
            connectors,
            connectorOrder,
            groups,
            layers,
        },
    };
}

export function serializeNativeDiagram(record: DiagramRecord): string {
    const envelope: NativeDiagramEnvelope = {
        schema: DIAGRAM_FILE_SCHEMA,
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        diagram: {
            title: record.title,
            type: record.type,
            engine: record.engine,
            code: record.code,
            visual: record.visual,
        },
    };
    return JSON.stringify(envelope, null, 2);
}

export function parseImportedDiagramJson(jsonText: string): {
    record: Omit<DiagramRecord, "id" | "createdAt" | "updatedAt"> | null;
    error?: string;
} {
    let parsed: unknown;
    try {
        parsed = JSON.parse(jsonText);
    } catch {
        return { record: null, error: "File is not valid JSON." };
    }

    if (!isRecord(parsed)) {
        return { record: null, error: "Expected a JSON object." };
    }

    // Support both wrapped NativeDiagramEnvelope and bare VisualDiagramDocument
    if (parsed.schema === DIAGRAM_FILE_SCHEMA && isRecord(parsed.diagram)) {
        const d = parsed.diagram;
        const engineRaw = d.engine;
        const engine: DiagramEngine = VALID_ENGINES.has(engineRaw as DiagramEngine)
            ? (engineRaw as DiagramEngine)
            : d.visual
              ? "visual"
              : "mermaid";
        const typeRaw = d.type;
        const type: DiagramType = VALID_TYPES.has(typeRaw as DiagramType)
            ? (typeRaw as DiagramType)
            : engine === "visual"
              ? "architecture"
              : "workflow";
        const title = asString(d.title, "Imported Diagram").trim() || "Imported Diagram";
        const code = asString(d.code, "");

        let visual: VisualDiagramDocument | undefined;
        if (engine === "visual" || d.visual !== undefined) {
            const res = validateVisualDocument(d.visual ?? createEmptyVisualDocument());
            if (!res.doc) return { record: null, error: res.error ?? "Invalid visual diagram data." };
            visual = res.doc;
        }

        return {
            record: {
                title,
                type,
                engine,
                code,
                visual,
            },
        };
    }

    if (typeof parsed.version === "number" && (isRecord(parsed.nodes) || Array.isArray(parsed.nodeOrder))) {
        const res = validateVisualDocument(parsed);
        if (!res.doc) return { record: null, error: res.error };
        return {
            record: {
                title: `Imported Diagram ${createDiagramId().slice(0, 4)}`,
                type: "architecture",
                engine: "visual",
                code: "",
                visual: res.doc,
            },
        };
    }

    return {
        record: null,
        error: "Unrecognized diagram format. Expected a Quantipixor diagram JSON file.",
    };
}
