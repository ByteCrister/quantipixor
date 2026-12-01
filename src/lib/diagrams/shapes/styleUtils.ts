import type { DiagramImageAsset, ImageNode, NodeStyle } from "../visualTypes";
import type { PrimitiveColorRole } from "./types";

export function resolveColorRole(
    role: PrimitiveColorRole | undefined,
    style: NodeStyle,
    fallback: string
): { color: string; opacity?: number } {
    const accent = style.accentColor ?? "#1856ff";
    switch (role) {
        case "none":
            return { color: "none" };
        case "fill":
            return { color: style.fill, opacity: style.fillOpacity };
        case "stroke":
            return {
                color: style.strokeStyle === "none" ? "none" : style.stroke,
            };
        case "accent":
            return { color: accent };
        case "accent-soft":
            return { color: accent, opacity: 0.14 };
        case "contrast":
            return { color: "#ffffff" };
        case "subtle":
            return { color: "#94a3b8", opacity: 0.35 };
        default:
            return { color: fallback };
    }
}

export function getStrokeDasharray(
    strokeStyle: NodeStyle["strokeStyle"] | "solid" | "dashed" | "dotted",
    strokeWidth: number,
    primitiveDash?: string
): string | undefined {
    if (primitiveDash) return primitiveDash;
    if (strokeStyle === "dashed") {
        const d = Math.max(5, strokeWidth * 3);
        return `${d} ${d * 0.75}`;
    }
    if (strokeStyle === "dotted") {
        const d = Math.max(1.5, strokeWidth);
        return `${d} ${d * 2.2}`;
    }
    return undefined;
}

export function computeImageRenderLayout(
    node: ImageNode,
    asset: DiagramImageAsset
): { x: number; y: number; width: number; height: number } {
    const crop = node.crop ?? { x: 0, y: 0, width: 1, height: 1 };
    const cw = Math.max(0.05, crop.width);
    const ch = Math.max(0.05, crop.height);
    const effW = asset.naturalWidth * cw;
    const effH = asset.naturalHeight * ch;
    const imgRatio = effW / Math.max(1, effH);
    const nodeRatio = node.width / Math.max(1, node.height);

    let boxX = 0;
    let boxY = 0;
    let boxW = node.width;
    let boxH = node.height;

    if (node.fit === "contain") {
        if (imgRatio > nodeRatio) {
            boxW = node.width;
            boxH = node.width / imgRatio;
            boxY = (node.height - boxH) / 2;
        } else {
            boxH = node.height;
            boxW = node.height * imgRatio;
            boxX = (node.width - boxW) / 2;
        }
    } else if (node.fit === "cover") {
        if (imgRatio > nodeRatio) {
            boxH = node.height;
            boxW = node.height * imgRatio;
            boxX = (node.width - boxW) / 2;
        } else {
            boxW = node.width;
            boxH = node.width / imgRatio;
            boxY = (node.height - boxH) / 2;
        }
    }

    const fullW = boxW / cw;
    const fullH = boxH / ch;
    return {
        x: boxX - crop.x * fullW,
        y: boxY - crop.y * fullH,
        width: fullW,
        height: fullH,
    };
}
