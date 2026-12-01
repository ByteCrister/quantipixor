import type { Rect, ShapeCategory, ShapeId } from "../visualTypes";

export type PrimitiveColorRole =
    | "fill"
    | "stroke"
    | "accent"
    | "accent-soft"
    | "contrast"
    | "subtle"
    | "none";

export interface BaseVectorPrimitive {
    fill?: PrimitiveColorRole;
    fillOpacity?: number;
    stroke?: PrimitiveColorRole;
    strokeWidthScale?: number;
    strokeDasharray?: string;
}

export interface VectorPathPrimitive extends BaseVectorPrimitive {
    kind: "path";
    d: string;
    strokeLinecap?: "round" | "butt" | "square";
    strokeLinejoin?: "round" | "miter" | "bevel";
}

export interface VectorRectPrimitive extends BaseVectorPrimitive {
    kind: "rect";
    x: number;
    y: number;
    width: number;
    height: number;
    rx?: number;
    ry?: number;
}

export interface VectorCirclePrimitive extends BaseVectorPrimitive {
    kind: "circle";
    cx: number;
    cy: number;
    r: number;
}

export interface VectorEllipsePrimitive extends BaseVectorPrimitive {
    kind: "ellipse";
    cx: number;
    cy: number;
    rx: number;
    ry: number;
}

export interface VectorPolygonPrimitive extends BaseVectorPrimitive {
    kind: "polygon";
    points: readonly [number, number][];
}

export interface VectorPolylinePrimitive extends BaseVectorPrimitive {
    kind: "polyline";
    points: readonly [number, number][];
    strokeLinecap?: "round" | "butt" | "square";
    strokeLinejoin?: "round" | "miter" | "bevel";
}

export interface VectorLinePrimitive extends BaseVectorPrimitive {
    kind: "line";
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    strokeLinecap?: "round" | "butt" | "square";
}

export type VectorPrimitive =
    | VectorPathPrimitive
    | VectorRectPrimitive
    | VectorCirclePrimitive
    | VectorEllipsePrimitive
    | VectorPolygonPrimitive
    | VectorPolylinePrimitive
    | VectorLinePrimitive;

export type PortDirection = "top" | "right" | "bottom" | "left";

export interface ShapePortSpec {
    id: string;
    /** Normalized x in [0, 1] */
    nx: number;
    /** Normalized y in [0, 1] */
    ny: number;
    dir: PortDirection;
}

export interface ShapeGeometryOptions {
    cornerRadius?: number;
}

export interface ShapeDefinition {
    id: ShapeId;
    name: string;
    category: ShapeCategory;
    keywords: string[];
    description: string;
    defaultSize: { width: number; height: number };
    defaultLabel: string;
    defaultAccent?: string;
    defaultFill?: string;
    defaultStroke?: string;
    aspectRatioLocked?: boolean;
    ports: ShapePortSpec[];
    buildGeometry: (
        width: number,
        height: number,
        options?: ShapeGeometryOptions
    ) => VectorPrimitive[];
    getTextBounds?: (width: number, height: number) => Rect;
}

export const CARDINAL_PORTS: ShapePortSpec[] = [
    { id: "top", nx: 0.5, ny: 0, dir: "top" },
    { id: "right", nx: 1, ny: 0.5, dir: "right" },
    { id: "bottom", nx: 0.5, ny: 1, dir: "bottom" },
    { id: "left", nx: 0, ny: 0.5, dir: "left" },
];

export const EIGHT_PORTS: ShapePortSpec[] = [
    ...CARDINAL_PORTS,
    { id: "top-left", nx: 0.25, ny: 0, dir: "top" },
    { id: "top-right", nx: 0.75, ny: 0, dir: "top" },
    { id: "bottom-left", nx: 0.25, ny: 1, dir: "bottom" },
    { id: "bottom-right", nx: 0.75, ny: 1, dir: "bottom" },
];

export const SHAPE_CATEGORY_META: Record<
    ShapeCategory,
    { label: string; shortLabel: string; color: string }
> = {
    general: { label: "General Shapes", shortLabel: "General", color: "#1856FF" },
    flowchart: { label: "Flowchart & Process", shortLabel: "Flowchart", color: "#0EA5E9" },
    frontend: { label: "Frontend & App Layer", shortLabel: "Frontend", color: "#EC4899" },
    backend: { label: "Backend & API Layer", shortLabel: "Backend", color: "#7C3AED" },
    database: { label: "Database & Storage", shortLabel: "Database", color: "#07CA6B" },
    infrastructure: { label: "Infrastructure & Network", shortLabel: "Infra", color: "#F59E0B" },
    devops: { label: "DevOps & Deployment", shortLabel: "DevOps", color: "#2D9CDB" },
};
