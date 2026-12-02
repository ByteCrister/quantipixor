import type { ConnectorEndpoint, DiagramConnector, DiagramNode, Point, Rect } from "../visualTypes";
import type { PortDirection } from "../shapes/types";
import { getNodeCenter, getNodePortsWorld, type WorldPort } from "./math";

export interface ResolvedEndpoint {
    point: Point;
    dir: PortDirection;
    nx: number;
    ny: number;
}

export interface RoutedConnector {
    start: ResolvedEndpoint;
    end: ResolvedEndpoint;
    points: Point[];
    cubicBezier?: [Point, Point, Point, Point];
    pathData: string;
    labelPoint: Point;
    startAngleDeg: number;
    endAngleDeg: number;
    bounds: Rect;
}

function defaultDirFromDelta(dx: number, dy: number): PortDirection {
    if (Math.abs(dx) >= Math.abs(dy)) {
        return dx >= 0 ? "right" : "left";
    }
    return dy >= 0 ? "bottom" : "top";
}

function dirVector(dir: PortDirection): Point {
    switch (dir) {
        case "right":
            return { x: 1, y: 0 };
        case "left":
            return { x: -1, y: 0 };
        case "bottom":
            return { x: 0, y: 1 };
        case "top":
            return { x: 0, y: -1 };
    }
}

function pickBestPortToward(ports: WorldPort[], toward: Point): WorldPort {
    let best = ports[0];
    let bestScore = Infinity;
    for (const p of ports) {
        const dist = Math.hypot(toward.x - p.x, toward.y - p.y);
        if (dist < bestScore) {
            bestScore = dist;
            best = p;
        }
    }
    return best;
}

function resolveEndpoint(
    endpoint: ConnectorEndpoint,
    otherReferencePoint: Point,
    nodes: Record<string, DiagramNode>
): ResolvedEndpoint {
    const node = endpoint.nodeId ? nodes[endpoint.nodeId] : undefined;
    if (node) {
        const ports = getNodePortsWorld(node);
        const explicit = endpoint.portId
            ? ports.find((p) => p.id === endpoint.portId)
            : undefined;
        const chosen = explicit ?? pickBestPortToward(ports, otherReferencePoint);
        return {
            point: { x: chosen.x, y: chosen.y },
            dir: chosen.dir,
            nx: chosen.nx,
            ny: chosen.ny,
        };
    }

    const dx = otherReferencePoint.x - endpoint.x;
    const dy = otherReferencePoint.y - endpoint.y;
    const len = Math.hypot(dx, dy) || 1;
    return {
        point: { x: endpoint.x, y: endpoint.y },
        dir: defaultDirFromDelta(dx, dy),
        nx: dx / len,
        ny: dy / len,
    };
}

function buildOrthogonalPoints(
    start: ResolvedEndpoint,
    end: ResolvedEndpoint,
    waypoints: Point[]
): Point[] {
    if (waypoints.length > 0) {
        // Connect start -> waypoints -> end using horizontal/vertical L-steps
        const chain = [start.point, ...waypoints, end.point];
        const out: Point[] = [chain[0]];
        for (let i = 0; i < chain.length - 1; i++) {
            const a = chain[i];
            const b = chain[i + 1];
            if (Math.abs(a.x - b.x) > 0.5 && Math.abs(a.y - b.y) > 0.5) {
                if (i === 0 && (start.dir === "top" || start.dir === "bottom")) {
                    out.push({ x: a.x, y: b.y });
                } else {
                    out.push({ x: b.x, y: a.y });
                }
            }
            out.push(b);
        }
        return simplifyOrthogonal(out);
    }

    const stub = 24;
    const sv = dirVector(start.dir);
    const ev = dirVector(end.dir);
    const sExit: Point = {
        x: start.point.x + sv.x * stub,
        y: start.point.y + sv.y * stub,
    };
    const eEntry: Point = {
        x: end.point.x + ev.x * stub,
        y: end.point.y + ev.y * stub,
    };

    const sHoriz = start.dir === "left" || start.dir === "right";
    const eHoriz = end.dir === "left" || end.dir === "right";
    const pts: Point[] = [start.point, sExit];

    if (sHoriz && eHoriz) {
        const sameDirectionForward =
            (start.dir === "right" && end.dir === "left" && sExit.x <= eEntry.x) ||
            (start.dir === "left" && end.dir === "right" && sExit.x >= eEntry.x);
        if (sameDirectionForward) {
            const midX = (sExit.x + eEntry.x) / 2;
            pts.push({ x: midX, y: sExit.y }, { x: midX, y: eEntry.y });
        } else {
            const midY = (sExit.y + eEntry.y) / 2;
            pts.push(
                { x: sExit.x, y: midY },
                { x: eEntry.x, y: midY }
            );
        }
    } else if (!sHoriz && !eHoriz) {
        const sameDirectionForward =
            (start.dir === "bottom" && end.dir === "top" && sExit.y <= eEntry.y) ||
            (start.dir === "top" && end.dir === "bottom" && sExit.y >= eEntry.y);
        if (sameDirectionForward) {
            const midY = (sExit.y + eEntry.y) / 2;
            pts.push({ x: sExit.x, y: midY }, { x: eEntry.x, y: midY });
        } else {
            const midX = (sExit.x + eEntry.x) / 2;
            pts.push(
                { x: midX, y: sExit.y },
                { x: midX, y: eEntry.y }
            );
        }
    } else if (sHoriz && !eHoriz) {
        // Horizontal out -> vertical in
        const cornerA: Point = { x: eEntry.x, y: sExit.y };
        const goesBackward =
            (start.dir === "right" && cornerA.x < sExit.x) ||
            (start.dir === "left" && cornerA.x > sExit.x);
        if (goesBackward) {
            const midY = (sExit.y + eEntry.y) / 2;
            pts.push({ x: sExit.x, y: midY }, { x: eEntry.x, y: midY });
        } else {
            pts.push(cornerA);
        }
    } else {
        // Vertical out -> horizontal in
        const cornerB: Point = { x: sExit.x, y: eEntry.y };
        const goesBackward =
            (start.dir === "bottom" && cornerB.y < sExit.y) ||
            (start.dir === "top" && cornerB.y > sExit.y);
        if (goesBackward) {
            const midX = (sExit.x + eEntry.x) / 2;
            pts.push({ x: midX, y: sExit.y }, { x: midX, y: eEntry.y });
        } else {
            pts.push(cornerB);
        }
    }

    pts.push(eEntry, end.point);
    return simplifyOrthogonal(pts);
}

function simplifyOrthogonal(points: Point[]): Point[] {
    if (points.length <= 2) return points;
    const deduped: Point[] = [points[0]];
    for (let i = 1; i < points.length; i++) {
        const prev = deduped[deduped.length - 1];
        const curr = points[i];
        if (Math.hypot(curr.x - prev.x, curr.y - prev.y) > 0.5) {
            deduped.push(curr);
        }
    }
    if (deduped.length <= 2) return deduped;
    const out: Point[] = [deduped[0]];
    for (let i = 1; i < deduped.length - 1; i++) {
        const a = out[out.length - 1];
        const b = deduped[i];
        const c = deduped[i + 1];
        const collinearX = Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5;
        const collinearY = Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5;
        if (!collinearX && !collinearY) {
            out.push(b);
        }
    }
    out.push(deduped[deduped.length - 1]);
    return out;
}

function evalCubicPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
    const u = 1 - t;
    const tt = t * t;
    const uu = u * u;
    const uuu = uu * u;
    const ttt = tt * t;
    return {
        x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
        y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
    };
}

function polylinePointAt(points: Point[], t: number): Point {
    if (points.length === 0) return { x: 0, y: 0 };
    if (points.length === 1) return points[0];
    const segLengths: number[] = [];
    let total = 0;
    for (let i = 0; i < points.length - 1; i++) {
        const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
        segLengths.push(len);
        total += len;
    }
    if (total === 0) return points[0];
    let target = Math.max(0, Math.min(1, t)) * total;
    for (let i = 0; i < segLengths.length; i++) {
        const len = segLengths[i];
        if (target <= len || i === segLengths.length - 1) {
            const ratio = len > 0 ? target / len : 0;
            return {
                x: points[i].x + (points[i + 1].x - points[i].x) * ratio,
                y: points[i].y + (points[i + 1].y - points[i].y) * ratio,
            };
        }
        target -= len;
    }
    return points[points.length - 1];
}

function computePointsBounds(points: Point[]): Rect {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
    }
    return {
        x: minX,
        y: minY,
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY),
    };
}

export function isConnectorHidden(
    connector: DiagramConnector,
    nodes: Record<string, DiagramNode>
): boolean {
    if (connector.source.nodeId && nodes[connector.source.nodeId]?.hidden) {
        return true;
    }
    if (connector.target.nodeId && nodes[connector.target.nodeId]?.hidden) {
        return true;
    }
    return false;
}

function segmentAngleDeg(from: Point, to: Point, fallbackDir: Point): number {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (Math.hypot(dx, dy) < 0.01) {
        return (Math.atan2(fallbackDir.y, fallbackDir.x) * 180) / Math.PI;
    }
    return (Math.atan2(dy, dx) * 180) / Math.PI;
}

export function routeConnector(
    connector: DiagramConnector,
    nodes: Record<string, DiagramNode>
): RoutedConnector {
    const roughSourceRef = connector.source.nodeId && nodes[connector.source.nodeId]
        ? getNodeCenter(nodes[connector.source.nodeId])
        : { x: connector.source.x, y: connector.source.y };
    const roughTargetRef = connector.target.nodeId && nodes[connector.target.nodeId]
        ? getNodeCenter(nodes[connector.target.nodeId])
        : { x: connector.target.x, y: connector.target.y };

    const start = resolveEndpoint(connector.source, roughTargetRef, nodes);
    const end = resolveEndpoint(connector.target, roughSourceRef, nodes);
    const labelT = connector.label?.position ?? 0.5;

    if (connector.routeType === "curved") {
        const dist = Math.hypot(end.point.x - start.point.x, end.point.y - start.point.y);
        const handleLen = Math.max(36, dist * (connector.curvature ?? 0.45));
        const sv = connector.source.nodeId ? { x: start.nx, y: start.ny } : dirVector(start.dir);
        const ev = connector.target.nodeId ? { x: end.nx, y: end.ny } : dirVector(end.dir);
        const c1: Point = {
            x: start.point.x + sv.x * handleLen,
            y: start.point.y + sv.y * handleLen,
        };
        const c2: Point = {
            x: end.point.x + ev.x * handleLen,
            y: end.point.y + ev.y * handleLen,
        };
        const pathData = `M ${start.point.x.toFixed(1)} ${start.point.y.toFixed(1)} C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${end.point.x.toFixed(1)} ${end.point.y.toFixed(1)}`;
        const sampled: Point[] = [];
        for (let i = 0; i <= 16; i++) {
            sampled.push(evalCubicPoint(start.point, c1, c2, end.point, i / 16));
        }
        const nearEnd = evalCubicPoint(start.point, c1, c2, end.point, 0.96);
        const nearStart = evalCubicPoint(start.point, c1, c2, end.point, 0.04);
        return {
            start,
            end,
            points: sampled,
            cubicBezier: [start.point, c1, c2, end.point],
            pathData,
            labelPoint: evalCubicPoint(start.point, c1, c2, end.point, labelT),
            startAngleDeg: (Math.atan2(nearStart.y - start.point.y, nearStart.x - start.point.x) * 180) / Math.PI,
            endAngleDeg: (Math.atan2(end.point.y - nearEnd.y, end.point.x - nearEnd.x) * 180) / Math.PI,
            bounds: computePointsBounds(sampled),
        };
    }

    let points: Point[];
    if (connector.routeType === "straight") {
        points = [start.point, ...connector.waypoints, end.point];
    } else if (connector.routeType === "polyline") {
        points = [start.point, ...connector.waypoints, end.point];
    } else {
        points = buildOrthogonalPoints(start, end, connector.waypoints);
    }

    const pathData = points
        .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
        .join(" ");

    const p0 = points[0];
    const p1 = points[1] ?? p0;
    const pn = points[points.length - 1];
    const pnPrev = points[points.length - 2] ?? pn;

    const sv = connector.source.nodeId ? { x: start.nx, y: start.ny } : dirVector(start.dir);
    const ev = connector.target.nodeId ? { x: -end.nx, y: -end.ny } : dirVector(end.dir);

    return {
        start,
        end,
        points,
        pathData,
        labelPoint: polylinePointAt(points, labelT),
        startAngleDeg: segmentAngleDeg(p0, p1, sv),
        endAngleDeg: segmentAngleDeg(pnPrev, pn, ev),
        bounds: computePointsBounds(points),
    };
}

function pointToSegmentDistance(pt: Point, a: Point, b: Point): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(pt.x - a.x, pt.y - a.y);
    const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
    const projX = a.x + t * dx;
    const projY = a.y + t * dy;
    return Math.hypot(pt.x - projX, pt.y - projY);
}

export function hitTestConnector(routed: RoutedConnector, pt: Point, tolerance = 8): boolean {
    if (
        pt.x < routed.bounds.x - tolerance ||
        pt.x > routed.bounds.x + routed.bounds.width + tolerance ||
        pt.y < routed.bounds.y - tolerance ||
        pt.y > routed.bounds.y + routed.bounds.height + tolerance
    ) {
        return false;
    }
    for (let i = 0; i < routed.points.length - 1; i++) {
        if (pointToSegmentDistance(pt, routed.points[i], routed.points[i + 1]) <= tolerance) {
            return true;
        }
    }
    return false;
}
