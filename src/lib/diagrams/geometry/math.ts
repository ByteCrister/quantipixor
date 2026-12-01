import { CARDINAL_PORTS, type PortDirection } from "../shapes/types";
import { getShapeDefinition } from "../shapes/registry";
import type { DiagramNode, Point, Rect } from "../visualTypes";

export interface WorldPort {
    id: string;
    x: number;
    y: number;
    dir: PortDirection;
    nx: number;
    ny: number;
    /** Outward normal angle in degrees */
    angleDeg: number;
}

export interface AlignmentGuide {
    axis: "x" | "y";
    pos: number;
    from: number;
    to: number;
}

export function clamp(val: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, val));
}

export function distanceBetween(a: Point, b: Point): number {
    return Math.hypot(b.x - a.x, b.y - a.y);
}

export function snapToGridValue(value: number, gridSize: number): number {
    if (gridSize <= 1) return Math.round(value);
    return Math.round(value / gridSize) * gridSize;
}

export function getNodeCenter(node: Pick<DiagramNode, "x" | "y" | "width" | "height">): Point {
    return {
        x: node.x + node.width / 2,
        y: node.y + node.height / 2,
    };
}

export function rotatePoint(point: Point, origin: Point, angleDeg: number): Point {
    if (!angleDeg) return point;
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    return {
        x: origin.x + dx * cos - dy * sin,
        y: origin.y + dx * sin + dy * cos,
    };
}

export function unrotatePoint(point: Point, origin: Point, angleDeg: number): Point {
    return rotatePoint(point, origin, -angleDeg);
}

export function getNodeAABB(node: Pick<DiagramNode, "x" | "y" | "width" | "height" | "rotation">): Rect {
    if (!node.rotation) {
        return { x: node.x, y: node.y, width: node.width, height: node.height };
    }
    const center = getNodeCenter(node);
    const corners = [
        rotatePoint({ x: node.x, y: node.y }, center, node.rotation),
        rotatePoint({ x: node.x + node.width, y: node.y }, center, node.rotation),
        rotatePoint({ x: node.x + node.width, y: node.y + node.height }, center, node.rotation),
        rotatePoint({ x: node.x, y: node.y + node.height }, center, node.rotation),
    ];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const c of corners) {
        if (c.x < minX) minX = c.x;
        if (c.y < minY) minY = c.y;
        if (c.x > maxX) maxX = c.x;
        if (c.y > maxY) maxY = c.y;
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function getSelectionAABB(nodes: DiagramNode[]): Rect | null {
    if (nodes.length === 0) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of nodes) {
        const b = getNodeAABB(n);
        if (b.x < minX) minX = b.x;
        if (b.y < minY) minY = b.y;
        if (b.x + b.width > maxX) maxX = b.x + b.width;
        if (b.y + b.height > maxY) maxY = b.y + b.height;
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
    return (
        a.x <= b.x + b.width &&
        a.x + a.width >= b.x &&
        a.y <= b.y + b.height &&
        a.y + a.height >= b.y
    );
}

export function hitTestNode(node: DiagramNode, worldPt: Point, padding = 0): boolean {
    const center = getNodeCenter(node);
    const local = unrotatePoint(worldPt, center, node.rotation);
    return (
        local.x >= node.x - padding &&
        local.x <= node.x + node.width + padding &&
        local.y >= node.y - padding &&
        local.y <= node.y + node.height + padding
    );
}

function dirToBaseAngle(dir: PortDirection): number {
    switch (dir) {
        case "right":
            return 0;
        case "bottom":
            return 90;
        case "left":
            return 180;
        case "top":
            return -90;
    }
}

function angleToNearestDir(angleDeg: number): PortDirection {
    const norm = ((angleDeg % 360) + 360) % 360;
    if (norm >= 315 || norm < 45) return "right";
    if (norm >= 45 && norm < 135) return "bottom";
    if (norm >= 135 && norm < 225) return "left";
    return "top";
}

export function getNodePortsWorld(node: DiagramNode): WorldPort[] {
    const portSpecs =
        node.kind === "shape" ? getShapeDefinition(node.shapeType).ports : CARDINAL_PORTS;
    const center = getNodeCenter(node);

    return portSpecs.map((spec) => {
        const raw = {
            x: node.x + spec.nx * node.width,
            y: node.y + spec.ny * node.height,
        };
        const world = rotatePoint(raw, center, node.rotation);
        const angleDeg = dirToBaseAngle(spec.dir) + (node.rotation ?? 0);
        const dir = node.rotation ? angleToNearestDir(angleDeg) : spec.dir;
        const rad = (angleDeg * Math.PI) / 180;
        return {
            id: spec.id,
            x: world.x,
            y: world.y,
            dir,
            nx: Math.cos(rad),
            ny: Math.sin(rad),
            angleDeg,
        };
    });
}

export function findNearestPortOnNodes(
    nodes: DiagramNode[],
    worldPt: Point,
    maxDist = 18
): { nodeId: string; port: WorldPort } | null {
    let best: { nodeId: string; port: WorldPort; dist: number } | null = null;
    for (let i = nodes.length - 1; i >= 0; i--) {
        const node = nodes[i];
        if (node.hidden) continue;
        const ports = getNodePortsWorld(node);
        for (const port of ports) {
            const dist = Math.hypot(port.x - worldPt.x, port.y - worldPt.y);
            if (dist <= maxDist && (!best || dist < best.dist)) {
                best = { nodeId: node.id, port, dist };
            }
        }
    }
    return best ? { nodeId: best.nodeId, port: best.port } : null;
}

export function computeAlignmentGuides(
    movingRect: Rect,
    staticNodes: DiagramNode[],
    threshold = 6
): { dx: number; dy: number; guides: AlignmentGuide[] } {
    const mLeft = movingRect.x;
    const mRight = movingRect.x + movingRect.width;
    const mCenterX = movingRect.x + movingRect.width / 2;
    const mTop = movingRect.y;
    const mBottom = movingRect.y + movingRect.height;
    const mCenterY = movingRect.y + movingRect.height / 2;

    let bestDx = 0;
    let bestXDist = threshold + 1;
    let bestXPos = 0;
    let bestXTargetBounds: Rect | null = null;

    let bestDy = 0;
    let bestYDist = threshold + 1;
    let bestYPos = 0;
    let bestYTargetBounds: Rect | null = null;

    const mXAnchors = [mLeft, mCenterX, mRight];
    const mYAnchors = [mTop, mCenterY, mBottom];

    for (const node of staticNodes) {
        if (node.hidden) continue;
        const r = getNodeAABB(node);
        const sXAnchors = [r.x, r.x + r.width / 2, r.x + r.width];
        const sYAnchors = [r.y, r.y + r.height / 2, r.y + r.height];

        for (const mx of mXAnchors) {
            for (const sx of sXAnchors) {
                const dist = Math.abs(sx - mx);
                if (dist < bestXDist) {
                    bestXDist = dist;
                    bestDx = sx - mx;
                    bestXPos = sx;
                    bestXTargetBounds = r;
                }
            }
        }

        for (const my of mYAnchors) {
            for (const sy of sYAnchors) {
                const dist = Math.abs(sy - my);
                if (dist < bestYDist) {
                    bestYDist = dist;
                    bestDy = sy - my;
                    bestYPos = sy;
                    bestYTargetBounds = r;
                }
            }
        }
    }

    const guides: AlignmentGuide[] = [];
    if (bestXDist <= threshold && bestXTargetBounds) {
        const minY = Math.min(mTop, bestXTargetBounds.y) - 16;
        const maxY = Math.max(mBottom, bestXTargetBounds.y + bestXTargetBounds.height) + 16;
        guides.push({ axis: "x", pos: bestXPos, from: minY, to: maxY });
    } else {
        bestDx = 0;
    }

    if (bestYDist <= threshold && bestYTargetBounds) {
        const minX = Math.min(mLeft, bestYTargetBounds.x) - 16;
        const maxX = Math.max(mRight, bestYTargetBounds.x + bestYTargetBounds.width) + 16;
        guides.push({ axis: "y", pos: bestYPos, from: minX, to: maxX });
    } else {
        bestDy = 0;
    }

    return { dx: bestDx, dy: bestDy, guides };
}
