import type { DiagramExportOptions, Rect, VisualDiagramDocument } from "../visualTypes";
import { getNodeAABB } from "../geometry/math";
import { routeConnector } from "../geometry/connectors";
import { buildArrowheadShape } from "../geometry/arrowheads";
import { buildShapePrimitives, getShapeTextBounds } from "../shapes/registry";
import { layoutWrappedText } from "../geometry/textLayout";
import {
    computeImageRenderLayout,
    getStrokeDasharray,
    resolveColorRole,
} from "../shapes/styleUtils";
import type { VectorPrimitive } from "../shapes/types";

function escapeXml(str: string): string {
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export function resolveExportBackground(
    doc: VisualDiagramDocument,
    bgOption: DiagramExportOptions["background"]
): string | null {
    if (bgOption === "transparent") return null;
    if (bgOption === "white") return "#ffffff";
    if (bgOption === "dark") return "#0f172a";
    if (bgOption === "document") {
        return doc.canvas.transparentBackground ? null : doc.canvas.backgroundColor || "#ffffff";
    }
    return bgOption || "#ffffff";
}

export function computeDocumentContentBounds(
    doc: VisualDiagramDocument,
    padding = 32
): Rect {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const id of doc.nodeOrder) {
        const n = doc.nodes[id];
        if (!n || n.hidden) continue;
        const b = getNodeAABB(n);
        const padStroke = (n.style.strokeWidth ?? 0) / 2 + (n.style.shadow ? 6 : 0);
        minX = Math.min(minX, b.x - padStroke);
        minY = Math.min(minY, b.y - padStroke);
        maxX = Math.max(maxX, b.x + b.width + padStroke);
        maxY = Math.max(maxY, b.y + b.height + padStroke);
    }

    for (const cid of doc.connectorOrder) {
        const c = doc.connectors[cid];
        if (!c) continue;
        const routed = routeConnector(c, doc.nodes);
        const padConn = c.style.strokeWidth * 3 + 8;
        minX = Math.min(minX, routed.bounds.x - padConn);
        minY = Math.min(minY, routed.bounds.y - padConn);
        maxX = Math.max(maxX, routed.bounds.x + routed.bounds.width + padConn);
        maxY = Math.max(maxY, routed.bounds.y + routed.bounds.height + padConn);
        if (c.label && c.label.content.trim()) {
            const lw = Math.max(32, c.label.content.length * c.label.fontSize * 0.62 + 16);
            const lh = c.label.fontSize + 10;
            minX = Math.min(minX, routed.labelPoint.x - lw / 2 - 4);
            minY = Math.min(minY, routed.labelPoint.y - lh / 2 - 4);
            maxX = Math.max(maxX, routed.labelPoint.x + lw / 2 + 4);
            maxY = Math.max(maxY, routed.labelPoint.y + lh / 2 + 4);
        }
    }

    if (!Number.isFinite(minX)) {
        return { x: 0, y: 0, width: 480, height: 320 };
    }

    return {
        x: Math.floor(minX - padding),
        y: Math.floor(minY - padding),
        width: Math.max(64, Math.ceil(maxX - minX + padding * 2)),
        height: Math.max(64, Math.ceil(maxY - minY + padding * 2)),
    };
}

function serializePrimitive(p: VectorPrimitive, nodeStyle: VisualDiagramDocument["nodes"][string]["style"]): string {
    const baseStrokeW = nodeStyle.strokeStyle === "none" ? 0 : nodeStyle.strokeWidth;
    const fillRes = resolveColorRole(p.fill ?? "none", nodeStyle, "none");
    const strokeRes = resolveColorRole(p.stroke ?? "none", nodeStyle, "none");
    const sw = strokeRes.color === "none" ? 0 : Math.max(0.75, baseStrokeW * (p.strokeWidthScale ?? 1));
    const dash =
        strokeRes.color === "none"
            ? undefined
            : getStrokeDasharray(nodeStyle.strokeStyle, sw, p.strokeDasharray);

    const fillOpacity = p.fillOpacity ?? fillRes.opacity;
    const attrs: string[] = [`fill="${escapeXml(fillRes.color)}"`];
    if (fillOpacity !== undefined && fillOpacity < 1) {
        attrs.push(`fill-opacity="${fillOpacity}"`);
    }
    attrs.push(`stroke="${escapeXml(strokeRes.color)}"`);
    if (sw > 0) attrs.push(`stroke-width="${sw}"`);
    if (dash) attrs.push(`stroke-dasharray="${escapeXml(dash)}"`);
    if (strokeRes.opacity !== undefined && strokeRes.opacity < 1) {
        attrs.push(`stroke-opacity="${strokeRes.opacity}"`);
    }

    const attrStr = attrs.join(" ");
    switch (p.kind) {
        case "rect":
            return `<rect x="${p.x}" y="${p.y}" width="${p.width}" height="${p.height}"${p.rx !== undefined ? ` rx="${p.rx}"` : ""}${p.ry !== undefined ? ` ry="${p.ry}"` : ""} ${attrStr} />`;
        case "circle":
            return `<circle cx="${p.cx}" cy="${p.cy}" r="${p.r}" ${attrStr} />`;
        case "ellipse":
            return `<ellipse cx="${p.cx}" cy="${p.cy}" rx="${p.rx}" ry="${p.ry}" ${attrStr} />`;
        case "polygon":
            return `<polygon points="${p.points.map(([x, y]) => `${x},${y}`).join(" ")}" stroke-linejoin="round" ${attrStr} />`;
        case "polyline":
            return `<polyline points="${p.points.map(([x, y]) => `${x},${y}`).join(" ")}" stroke-linecap="${p.strokeLinecap ?? "round"}" stroke-linejoin="${p.strokeLinejoin ?? "round"}" ${attrStr} />`;
        case "line":
            return `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="${escapeXml(strokeRes.color)}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${escapeXml(dash)}"` : ""} stroke-linecap="${p.strokeLinecap ?? "round"}"${strokeRes.opacity !== undefined && strokeRes.opacity < 1 ? ` stroke-opacity="${strokeRes.opacity}"` : ""} />`;
        case "path":
            return `<path d="${escapeXml(p.d)}" stroke-linecap="${p.strokeLinecap ?? "round"}" stroke-linejoin="${p.strokeLinejoin ?? "round"}" ${attrStr} />`;
    }
}

export function exportVisualDocumentToSvg(
    doc: VisualDiagramDocument,
    options: Pick<DiagramExportOptions, "background" | "padding">
): string {
    const bounds = computeDocumentContentBounds(doc, options.padding);
    const bgColor = resolveExportBackground(doc, options.background);

    const defs: string[] = [
        `<filter id="qpx-node-shadow" x="-15%" y="-15%" width="130%" height="135%">
      <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.08" />
    </filter>`,
    ];

    const bodyParts: string[] = [];
    if (bgColor) {
        bodyParts.push(
            `<rect x="${bounds.x}" y="${bounds.y}" width="${bounds.width}" height="${bounds.height}" fill="${escapeXml(bgColor)}" />`
        );
    }

    for (const id of doc.nodeOrder) {
        const node = doc.nodes[id];
        if (!node || node.hidden) continue;
        const cx = node.width / 2;
        const cy = node.height / 2;
        const transform = node.rotation
            ? `translate(${node.x}, ${node.y}) rotate(${node.rotation}, ${cx}, ${cy})`
            : `translate(${node.x}, ${node.y})`;

        const nodeParts: string[] = [];

        if (node.kind === "shape") {
            const primitives = buildShapePrimitives(node.shapeType, node.width, node.height, {
                cornerRadius: node.style.cornerRadius,
            });
            const primSvg = primitives.map((p) => serializePrimitive(p, node.style)).join("");
            nodeParts.push(
                node.style.shadow ? `<g filter="url(#qpx-node-shadow)">${primSvg}</g>` : primSvg
            );
        } else if (node.kind === "text") {
            const fill =
                node.style.fillOpacity > 0 && node.style.fill !== "transparent"
                    ? node.style.fill
                    : "none";
            const stroke =
                node.style.strokeStyle !== "none" && node.style.strokeWidth > 0
                    ? node.style.stroke
                    : "none";
            const dash =
                stroke !== "none"
                    ? getStrokeDasharray(node.style.strokeStyle, node.style.strokeWidth)
                    : undefined;
            nodeParts.push(
                `<rect x="0" y="0" width="${node.width}" height="${node.height}" rx="${node.style.cornerRadius ?? 6}" fill="${escapeXml(fill)}"${node.style.fillOpacity < 1 ? ` fill-opacity="${node.style.fillOpacity}"` : ""} stroke="${escapeXml(stroke)}" stroke-width="${node.style.strokeWidth}"${dash ? ` stroke-dasharray="${escapeXml(dash)}"` : ""} />`
            );
        } else if (node.kind === "image") {
            const asset = doc.assets[node.assetId];
            const clipId = `clip_exp_${escapeXml(node.id)}`;
            defs.push(
                `<clipPath id="${clipId}"><rect x="0" y="0" width="${node.width}" height="${node.height}" rx="${node.borderRadius}" ry="${node.borderRadius}" /></clipPath>`
            );
            if (asset) {
                const imgRect = computeImageRenderLayout(node, asset);
                nodeParts.push(
                    `<image href="${escapeXml(asset.dataUrl)}" xlink:href="${escapeXml(asset.dataUrl)}" x="${imgRect.x}" y="${imgRect.y}" width="${imgRect.width}" height="${imgRect.height}" preserveAspectRatio="none" clip-path="url(#${clipId})" />`
                );
            }
            if (node.style.strokeStyle !== "none" && node.style.strokeWidth > 0) {
                const dash = getStrokeDasharray(node.style.strokeStyle, node.style.strokeWidth);
                nodeParts.push(
                    `<rect x="0" y="0" width="${node.width}" height="${node.height}" rx="${node.borderRadius}" ry="${node.borderRadius}" fill="none" stroke="${escapeXml(node.style.stroke)}" stroke-width="${node.style.strokeWidth}"${dash ? ` stroke-dasharray="${escapeXml(dash)}"` : ""} />`
                );
            }
        }

        if (node.text && node.text.content) {
            const textBounds =
                node.kind === "shape"
                    ? getShapeTextBounds(node.shapeType, node.width, node.height)
                    : { x: 0, y: 0, width: node.width, height: node.height };
            const pad = Math.min(
                node.text.padding ?? 8,
                Math.max(3, Math.floor(textBounds.width * 0.1))
            );
            const layout = layoutWrappedText({
                content: node.text.content,
                maxWidth: Math.max(16, textBounds.width - pad * 2),
                fontSize: node.text.fontSize,
                fontFamily: node.text.fontFamily,
                fontWeight: node.text.fontWeight,
                fontStyle: node.text.fontStyle,
                lineHeight: node.text.lineHeight,
            });
            if (layout.lines.length > 0) {
                let textAnchor = "middle";
                let textX = textBounds.x + textBounds.width / 2;
                if (node.text.align === "left") {
                    textAnchor = "start";
                    textX = textBounds.x + pad;
                } else if (node.text.align === "right") {
                    textAnchor = "end";
                    textX = textBounds.x + textBounds.width - pad;
                }

                let textStartY =
                    textBounds.y +
                    (textBounds.height - layout.totalHeight) / 2 +
                    node.text.fontSize * 0.88;
                if (node.text.verticalAlign === "top") {
                    textStartY = textBounds.y + pad + node.text.fontSize * 0.88;
                } else if (node.text.verticalAlign === "bottom") {
                    textStartY =
                        textBounds.y +
                        textBounds.height -
                        pad -
                        layout.totalHeight +
                        node.text.fontSize * 0.88;
                }

                if (node.text.backgroundColor && node.text.backgroundColor !== "transparent") {
                    const bgX =
                        textAnchor === "middle"
                            ? textX - layout.maxLineWidth / 2 - 4
                            : textAnchor === "end"
                              ? textX - layout.maxLineWidth - 4
                              : textX - 4;
                    nodeParts.push(
                        `<rect x="${Math.max(textBounds.x, bgX)}" y="${textStartY - node.text.fontSize * 0.88 - 2}" width="${layout.maxLineWidth + 8}" height="${layout.totalHeight + 4}" rx="4" fill="${escapeXml(node.text.backgroundColor)}" />`
                    );
                }

                const tspans = layout.lines
                    .map(
                        (line, idx) =>
                            `<tspan x="${textX}" dy="${idx === 0 ? 0 : layout.lineHeightPx}">${escapeXml(line || " ")}</tspan>`
                    )
                    .join("");
                nodeParts.push(
                    `<text x="${textX}" y="${textStartY}" fill="${escapeXml(node.text.color)}" font-family="${escapeXml(node.text.fontFamily)}" font-size="${node.text.fontSize}" font-weight="${node.text.fontWeight}" font-style="${node.text.fontStyle}" text-anchor="${textAnchor}">${tspans}</text>`
                );
            }
        }

        bodyParts.push(
            `<g transform="${transform}"${node.opacity < 1 ? ` opacity="${node.opacity}"` : ""}>${nodeParts.join("")}</g>`
        );
    }

    for (const cid of doc.connectorOrder) {
        const conn = doc.connectors[cid];
        if (!conn) continue;
        const routed = routeConnector(conn, doc.nodes);
        const sw = conn.style.strokeWidth;
        const stroke = conn.style.stroke;
        const dash = getStrokeDasharray(conn.style.strokeStyle, sw);

        const parts: string[] = [
            `<path d="${escapeXml(routed.pathData)}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${escapeXml(dash)}"` : ""} stroke-linecap="round" stroke-linejoin="round" />`,
        ];

        const markers = [
            buildArrowheadShape(routed.start.point, routed.startAngleDeg + 180, conn.startMarker, sw),
            buildArrowheadShape(routed.end.point, routed.endAngleDeg, conn.endMarker, sw),
        ];

        for (const shape of markers) {
            if (!shape) continue;
            if (shape.kind === "polygon" && shape.points) {
                parts.push(
                    `<polygon points="${shape.points.map((p) => `${p.x},${p.y}`).join(" ")}" fill="${shape.filled ? escapeXml(stroke) : "#ffffff"}" stroke="${escapeXml(stroke)}" stroke-width="${Math.max(1.2, sw * 0.8)}" stroke-linejoin="round" />`
                );
            } else if (shape.kind === "polyline" && shape.points) {
                parts.push(
                    `<polyline points="${shape.points.map((p) => `${p.x},${p.y}`).join(" ")}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="${Math.max(1.5, sw)}" stroke-linecap="round" stroke-linejoin="round" />`
                );
            } else if (shape.kind === "circle" && shape.center && shape.radius) {
                parts.push(
                    `<circle cx="${shape.center.x}" cy="${shape.center.y}" r="${shape.radius}" fill="${escapeXml(stroke)}" />`
                );
            } else if (shape.kind === "line" && shape.points && shape.points.length >= 2) {
                parts.push(
                    `<line x1="${shape.points[0].x}" y1="${shape.points[0].y}" x2="${shape.points[1].x}" y2="${shape.points[1].y}" stroke="${escapeXml(stroke)}" stroke-width="${Math.max(1.5, sw)}" stroke-linecap="round" />`
                );
            }
        }

        if (conn.label && conn.label.content.trim()) {
            const label = conn.label;
            const lw = Math.max(32, label.content.length * label.fontSize * 0.62 + 16);
            const lh = label.fontSize + 10;
            parts.push(
                `<g transform="translate(${routed.labelPoint.x}, ${routed.labelPoint.y})"><rect x="${-lw / 2}" y="${-lh / 2}" width="${lw}" height="${lh}" rx="5" fill="${escapeXml(label.backgroundColor || "#ffffff")}" stroke="#cbd5e1" stroke-width="1" /><text x="0" y="${label.fontSize * 0.35}" text-anchor="middle" font-family="${escapeXml(label.fontFamily)}" font-size="${label.fontSize}" font-weight="${label.fontWeight}" fill="${escapeXml(label.color)}">${escapeXml(label.content)}</text></g>`
            );
        }

        bodyParts.push(
            `<g${conn.style.opacity < 1 ? ` opacity="${conn.style.opacity}"` : ""}>${parts.join("")}</g>`
        );
    }

    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}" width="${bounds.width}" height="${bounds.height}">\n<defs>${defs.join("")}</defs>\n${bodyParts.join("\n")}\n</svg>`;
}
