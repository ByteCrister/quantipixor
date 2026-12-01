import { GENERAL_SHAPES } from "./generalShapes";
import { TECH_SHAPES } from "./techShapes";
import { SHAPE_CATEGORY_META, type ShapeDefinition, type ShapeGeometryOptions, type VectorPrimitive } from "./types";
import type { Rect, ShapeCategory, ShapeId } from "../visualTypes";

export { SHAPE_CATEGORY_META };
export type { ShapeDefinition, ShapeGeometryOptions, VectorPrimitive };

export const SHAPE_LIST: ShapeDefinition[] = [...GENERAL_SHAPES, ...TECH_SHAPES];

export const SHAPE_REGISTRY: Record<string, ShapeDefinition> = Object.fromEntries(
    SHAPE_LIST.map((def) => [def.id, def])
);

export const SHAPE_CATEGORIES_ORDER: ShapeCategory[] = [
    "general",
    "flowchart",
    "frontend",
    "backend",
    "database",
    "infrastructure",
    "devops",
];

export function getShapeDefinition(shapeId: ShapeId | string): ShapeDefinition {
    return SHAPE_REGISTRY[shapeId] ?? SHAPE_REGISTRY["rectangle"];
}

export function getShapeTextBounds(shapeId: ShapeId, width: number, height: number): Rect {
    const def = getShapeDefinition(shapeId);
    if (def.getTextBounds) return def.getTextBounds(width, height);
    return { x: 6, y: 6, width: Math.max(12, width - 12), height: Math.max(12, height - 12) };
}

export function buildShapePrimitives(
    shapeId: ShapeId,
    width: number,
    height: number,
    options?: ShapeGeometryOptions
): VectorPrimitive[] {
    const def = getShapeDefinition(shapeId);
    return def.buildGeometry(width, height, options);
}
