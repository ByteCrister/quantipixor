import type { ArrowMarkerType, Point } from "../visualTypes";

export interface ArrowheadShape {
    kind: "polygon" | "polyline" | "circle" | "line";
    points?: Point[];
    center?: Point;
    radius?: number;
    filled?: boolean;
}

export function buildArrowheadShape(
    tip: Point,
    angleDeg: number,
    marker: ArrowMarkerType,
    strokeWidth: number
): ArrowheadShape | null {
    if (marker === "none") return null;
    const size = Math.max(8, strokeWidth * 3.8 + 4);
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    const tx = (lx: number, ly: number): Point => ({
        x: +(tip.x + lx * cos - ly * sin).toFixed(2),
        y: +(tip.y + lx * sin + ly * cos).toFixed(2),
    });

    switch (marker) {
        case "arrow":
            return {
                kind: "polygon",
                points: [tx(0, 0), tx(-size, -size * 0.44), tx(-size * 0.78, 0), tx(-size, size * 0.44)],
                filled: true,
            };
        case "arrow-open":
            return {
                kind: "polyline",
                points: [tx(-size * 0.9, -size * 0.45), tx(0, 0), tx(-size * 0.9, size * 0.45)],
                filled: false,
            };
        case "diamond":
        case "diamond-filled":
            return {
                kind: "polygon",
                points: [
                    tx(0, 0),
                    tx(-size * 0.6, -size * 0.38),
                    tx(-size * 1.2, 0),
                    tx(-size * 0.6, size * 0.38),
                ],
                filled: marker === "diamond-filled",
            };
        case "circle":
            return {
                kind: "circle",
                center: tx(-size * 0.38, 0),
                radius: +(size * 0.32).toFixed(2),
                filled: true,
            };
        case "bar":
            return {
                kind: "line",
                points: [tx(-2, -size * 0.46), tx(-2, size * 0.46)],
                filled: false,
            };
    }
}
