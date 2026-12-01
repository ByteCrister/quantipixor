// ─── Visual Diagram Document & Editor Types ──────────────────────────────────

export const VISUAL_DOCUMENT_SCHEMA_VERSION = 1 as const;
export const DIAGRAM_FILE_SCHEMA = "quantipixor-diagram" as const;

export interface Point {
    x: number;
    y: number;
}

export interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export type GeneralShapeId =
    | "rectangle"
    | "rounded-rectangle"
    | "square"
    | "circle"
    | "ellipse"
    | "oval"
    | "triangle"
    | "right-triangle"
    | "diamond"
    | "parallelogram"
    | "trapezoid"
    | "pentagon"
    | "hexagon"
    | "octagon"
    | "cylinder"
    | "database"
    | "document"
    | "multi-document"
    | "cloud"
    | "star"
    | "callout"
    | "note"
    | "container";

export type TechShapeId =
    // Frontend & Application Layer
    | "tech-web-app"
    | "tech-browser"
    | "tech-mobile-app"
    | "tech-user-client"
    | "tech-frontend-service"
    | "tech-ui-component"
    // Backend & API Layer
    | "tech-backend-service"
    | "tech-api"
    | "tech-rest-endpoint"
    | "tech-app-server"
    | "tech-microservice"
    | "tech-auth-service"
    | "tech-load-balancer"
    // Database & Storage
    | "tech-relational-db"
    | "tech-sql-db"
    | "tech-nosql-db"
    | "tech-mongodb"
    | "tech-data-warehouse"
    | "tech-cache"
    | "tech-file-storage"
    | "tech-cloud-storage"
    // Infrastructure & Networking
    | "tech-server"
    | "tech-cloud-server"
    | "tech-vm"
    | "tech-container"
    | "tech-network"
    | "tech-router"
    | "tech-gateway"
    | "tech-firewall"
    | "tech-internet"
    | "tech-message-queue"
    // Development & Deployment
    | "tech-git-repo"
    | "tech-cicd-pipeline"
    | "tech-deployment"
    | "tech-docker-container"
    | "tech-kubernetes"
    | "tech-monitoring"
    | "tech-logging";

export type ShapeId = GeneralShapeId | TechShapeId;

export type ShapeCategory =
    | "general"
    | "flowchart"
    | "frontend"
    | "backend"
    | "database"
    | "infrastructure"
    | "devops";

export type StrokeStyle = "solid" | "dashed" | "dotted" | "none";
export type ConnectorStrokeStyle = "solid" | "dashed" | "dotted";
export type ConnectorRouteType = "straight" | "orthogonal" | "curved" | "polyline";
export type ArrowMarkerType =
    | "none"
    | "arrow"
    | "arrow-open"
    | "diamond"
    | "diamond-filled"
    | "circle"
    | "bar";

export type TextAlign = "left" | "center" | "right";
export type VerticalAlign = "top" | "middle" | "bottom";
export type FontWeightValue = 400 | 500 | 600 | 700;

export interface NodeStyle {
    fill: string;
    fillOpacity: number;
    stroke: string;
    strokeWidth: number;
    strokeStyle: StrokeStyle;
    accentColor?: string;
    cornerRadius?: number;
    shadow?: boolean;
}

export interface NodeTextConfig {
    content: string;
    fontFamily: string;
    fontSize: number;
    fontWeight: FontWeightValue;
    fontStyle: "normal" | "italic";
    color: string;
    align: TextAlign;
    verticalAlign: VerticalAlign;
    padding: number;
    backgroundColor?: string;
    lineHeight: number;
}

export interface ImageCropRect {
    /** Normalized 0..1 coordinates within source image */
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface DiagramImageAsset {
    id: string;
    name: string;
    mimeType: string;
    dataUrl: string;
    naturalWidth: number;
    naturalHeight: number;
    byteSize: number;
    hash?: string;
}

interface BaseDiagramNode {
    id: string;
    kind: "shape" | "text" | "image";
    x: number;
    y: number;
    width: number;
    height: number;
    rotation: number;
    opacity: number;
    locked: boolean;
    hidden?: boolean;
    groupId?: string;
    layerId?: string;
    style: NodeStyle;
    text?: NodeTextConfig;
}

export interface ShapeNode extends BaseDiagramNode {
    kind: "shape";
    shapeType: ShapeId;
    text: NodeTextConfig;
}

export interface TextNode extends BaseDiagramNode {
    kind: "text";
    text: NodeTextConfig;
}

export interface ImageNode extends BaseDiagramNode {
    kind: "image";
    assetId: string;
    fit: "contain" | "cover" | "fill";
    lockAspectRatio: boolean;
    crop?: ImageCropRect;
    borderRadius: number;
    alt: string;
}

export type DiagramNode = ShapeNode | TextNode | ImageNode;

export interface ConnectorEndpoint {
    nodeId?: string;
    portId?: string;
    x: number;
    y: number;
}

export interface ConnectorStyle {
    stroke: string;
    strokeWidth: number;
    strokeStyle: ConnectorStrokeStyle;
    opacity: number;
}

export interface ConnectorLabel {
    content: string;
    /** Normalized position along the connector path (0..1) */
    position: number;
    fontSize: number;
    fontFamily: string;
    fontWeight: FontWeightValue;
    color: string;
    backgroundColor: string;
}

export interface DiagramConnector {
    id: string;
    routeType: ConnectorRouteType;
    source: ConnectorEndpoint;
    target: ConnectorEndpoint;
    waypoints: Point[];
    curvature: number;
    startMarker: ArrowMarkerType;
    endMarker: ArrowMarkerType;
    style: ConnectorStyle;
    label?: ConnectorLabel;
    locked?: boolean;
}

export interface DiagramGroup {
    id: string;
    name: string;
    memberIds: string[];
    locked?: boolean;
}

export interface DiagramLayer {
    id: string;
    name: string;
    visible: boolean;
    locked: boolean;
}

export interface CanvasSettings {
    backgroundColor: string;
    transparentBackground?: boolean;
    showGrid: boolean;
    gridSize: number;
    gridStyle: "dots" | "lines";
    snapToGrid: boolean;
    snapToGuides: boolean;
}

export interface ViewportState {
    x: number;
    y: number;
    zoom: number;
}

export interface VisualDiagramDocument {
    version: typeof VISUAL_DOCUMENT_SCHEMA_VERSION;
    canvas: CanvasSettings;
    viewport: ViewportState;
    assets: Record<string, DiagramImageAsset>;
    nodes: Record<string, DiagramNode>;
    nodeOrder: string[];
    connectors: Record<string, DiagramConnector>;
    connectorOrder: string[];
    groups: Record<string, DiagramGroup>;
    layers: DiagramLayer[];
}

export type PdfPagePreset = "fit" | "a4-portrait" | "a4-landscape" | "letter-portrait" | "letter-landscape";

export interface DiagramExportOptions {
    background: "document" | "transparent" | "white" | "dark" | string;
    scale: 1 | 2 | 3 | 4;
    padding: number;
    jpegQuality: number;
    pdfPageSize: PdfPagePreset;
}

export interface NativeDiagramEnvelope {
    schema: typeof DIAGRAM_FILE_SCHEMA;
    schemaVersion: number;
    exportedAt: string;
    diagram: {
        title: string;
        type: string;
        engine: "visual" | "mermaid" | "plantuml";
        code: string;
        visual?: VisualDiagramDocument;
    };
}
