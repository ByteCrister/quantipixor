import { deflate } from "pako";
import type {
    DiagramExportOptions,
    DiagramImageAsset,
    NodeStyle,
    PdfPagePreset,
    Point,
    VisualDiagramDocument,
} from "../visualTypes";
import type { VectorPrimitive } from "../shapes/types";
import { buildShapePrimitives, getShapeTextBounds } from "../shapes/registry";
import { layoutWrappedText } from "../geometry/textLayout";
import { routeConnector } from "../geometry/connectors";
import { buildArrowheadShape } from "../geometry/arrowheads";
import { computeImageRenderLayout, resolveColorRole } from "../shapes/styleUtils";
import { computeDocumentContentBounds, resolveExportBackground } from "./svgExporter";
import { rasterizeSvgToBlob } from "./rasterExporter";
import { loadImageElement } from "@/utils/image/shared/loadImageElement";
import { releaseCanvasSurface } from "@/utils/image/shared/canvasHelpers";

const PT_PER_PX = 72 / 96; // 0.75

const PAGE_SIZES_PT: Record<Exclude<PdfPagePreset, "fit">, [number, number]> = {
    "a4-portrait": [595.28, 841.89],
    "a4-landscape": [841.89, 595.28],
    "letter-portrait": [612, 792],
    "letter-landscape": [792, 612],
};

function fmt(n: number): string {
    return Number.isFinite(n) ? n.toFixed(3).replace(/\.?0+$/, "") : "0";
}

function parseColorRgb(color: string): { r: number; g: number; b: number; a: number } | null {
    const c = color.trim().toLowerCase();
    if (!c || c === "none" || c === "transparent") return null;

    if (c.startsWith("#")) {
        const hex = c.slice(1);
        if (hex.length === 3 || hex.length === 4) {
            const r = parseInt(hex[0] + hex[0], 16) / 255;
            const g = parseInt(hex[1] + hex[1], 16) / 255;
            const b = parseInt(hex[2] + hex[2], 16) / 255;
            const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
            return { r, g, b, a };
        }
        if (hex.length === 6 || hex.length === 8) {
            const r = parseInt(hex.slice(0, 2), 16) / 255;
            const g = parseInt(hex.slice(2, 4), 16) / 255;
            const b = parseInt(hex.slice(4, 6), 16) / 255;
            const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
            return { r, g, b, a };
        }
    }

    const rgbMatch = c.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
    if (rgbMatch) {
        return {
            r: Math.min(1, parseFloat(rgbMatch[1]) / 255),
            g: Math.min(1, parseFloat(rgbMatch[2]) / 255),
            b: Math.min(1, parseFloat(rgbMatch[3]) / 255),
            a: rgbMatch[4] !== undefined ? Math.min(1, parseFloat(rgbMatch[4])) : 1,
        };
    }

    return { r: 0.1, g: 0.1, b: 0.15, a: 1 };
}

function escapePdfString(str: string): string {
    let out = "";
    for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        const ch = code <= 255 ? str[i] : "?";
        if (ch === "\\" || ch === "(" || ch === ")") {
            out += "\\" + ch;
        } else {
            out += ch;
        }
    }
    return out;
}

function pickPdfFontKey(fontFamily: string, fontWeight: number, fontStyle: string): string {
    const f = fontFamily.toLowerCase();
    const bold = fontWeight >= 600;
    const italic = fontStyle === "italic";
    if (f.includes("mono") || f.includes("courier") || f.includes("jetbrains")) {
        return bold ? "/F_CB" : "/F_C";
    }
    if (f.includes("serif") || f.includes("georgia") || f.includes("times")) {
        return bold ? "/F_TB" : "/F_T";
    }
    if (bold && italic) return "/F_HBI";
    if (bold) return "/F_HB";
    if (italic) return "/F_HI";
    return "/F_H";
}

/** Converts an SVG path `d` string into PDF path operators in the current local coordinate frame */
function svgPathToPdfOps(d: string): string[] {
    const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g);
    if (!tokens) return [];

    const ops: string[] = [];
    let i = 0;
    let cmd = "";
    let cx = 0;
    let cy = 0;
    let sx = 0;
    let sy = 0;
    let lastCtrlX = 0;
    let lastCtrlY = 0;

    const num = () => parseFloat(tokens[i++] ?? "0");
    const isNum = () => i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i]);

    const addArcCubic = (
        x1: number,
        y1: number,
        rxIn: number,
        ryIn: number,
        xAxisRot: number,
        largeArc: number,
        sweep: number,
        x2: number,
        y2: number
    ) => {
        if (x1 === x2 && y1 === y2) return;
        let rx = Math.abs(rxIn);
        let ry = Math.abs(ryIn);
        if (rx === 0 || ry === 0) {
            ops.push(`${fmt(x2)} ${fmt(y2)} l`);
            return;
        }
        const phi = (xAxisRot * Math.PI) / 180;
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);
        const dx2 = (x1 - x2) / 2;
        const dy2 = (y1 - y2) / 2;
        const x1p = cosP * dx2 + sinP * dy2;
        const y1p = -sinP * dx2 + cosP * dy2;

        const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
        if (lambda > 1) {
            const s = Math.sqrt(lambda);
            rx *= s;
            ry *= s;
        }

        const rx2 = rx * rx;
        const ry2 = ry * ry;
        const numSq = Math.max(0, rx2 * ry2 - rx2 * y1p * y1p - ry2 * x1p * x1p);
        const denSq = rx2 * y1p * y1p + ry2 * x1p * x1p || 1e-9;
        const sign = largeArc === sweep ? -1 : 1;
        const factor = sign * Math.sqrt(numSq / denSq);
        const cxp = factor * ((rx * y1p) / ry);
        const cyp = factor * (-(ry * x1p) / rx);

        const ux = (x1p - cxp) / rx;
        const uy = (y1p - cyp) / ry;
        const vx = (-x1p - cxp) / rx;
        const vy = (-y1p - cyp) / ry;

        const angleBetween = (ax: number, ay: number, bx: number, by: number) => {
            const dot = ax * bx + ay * by;
            const len = Math.hypot(ax, ay) * Math.hypot(bx, by) || 1;
            const val = Math.max(-1, Math.min(1, dot / len));
            const ang = Math.acos(val);
            return ax * by - ay * bx < 0 ? -ang : ang;
        };

        const theta1 = angleBetween(1, 0, ux, uy);
        let dTheta = angleBetween(ux, uy, vx, vy);
        if (sweep === 0 && dTheta > 0) dTheta -= Math.PI * 2;
        if (sweep === 1 && dTheta < 0) dTheta += Math.PI * 2;

        const segments = Math.max(1, Math.ceil(Math.abs(dTheta) / (Math.PI / 2)));
        const delta = dTheta / segments;
        const k = (4 / 3) * Math.tan(delta / 4);

        const cCenterX = cosP * cxp - sinP * cyp + (x1 + x2) / 2;
        const cCenterY = sinP * cxp + cosP * cyp + (y1 + y2) / 2;

        const mapPt = (px: number, py: number): Point => ({
            x: cosP * (rx * px) - sinP * (ry * py) + cCenterX,
            y: sinP * (rx * px) + cosP * (ry * py) + cCenterY,
        });

        for (let s = 0; s < segments; s++) {
            const t1 = theta1 + s * delta;
            const t2 = t1 + delta;
            const cos1 = Math.cos(t1);
            const sin1 = Math.sin(t1);
            const cos2 = Math.cos(t2);
            const sin2 = Math.sin(t2);

            const p1 = mapPt(cos1 - k * sin1, sin1 + k * cos1);
            const p2 = mapPt(cos2 + k * sin2, sin2 - k * cos2);
            const p3 = mapPt(cos2, sin2);
            ops.push(`${fmt(p1.x)} ${fmt(p1.y)} ${fmt(p2.x)} ${fmt(p2.y)} ${fmt(p3.x)} ${fmt(p3.y)} c`);
        }
    };

    while (i < tokens.length) {
        if (/^[a-zA-Z]$/.test(tokens[i])) {
            cmd = tokens[i++];
        }
        switch (cmd) {
            case "M":
            case "m": {
                const rel = cmd === "m";
                const nx = num() + (rel ? cx : 0);
                const ny = num() + (rel ? cy : 0);
                cx = sx = nx;
                cy = sy = ny;
                ops.push(`${fmt(cx)} ${fmt(cy)} m`);
                cmd = rel ? "l" : "L";
                while (isNum()) {
                    const lx = num() + (rel ? cx : 0);
                    const ly = num() + (rel ? cy : 0);
                    cx = lx;
                    cy = ly;
                    ops.push(`${fmt(cx)} ${fmt(cy)} l`);
                }
                break;
            }
            case "L":
            case "l": {
                const rel = cmd === "l";
                while (isNum()) {
                    cx = num() + (rel ? cx : 0);
                    cy = num() + (rel ? cy : 0);
                    ops.push(`${fmt(cx)} ${fmt(cy)} l`);
                }
                break;
            }
            case "H":
            case "h": {
                const rel = cmd === "h";
                while (isNum()) {
                    cx = num() + (rel ? cx : 0);
                    ops.push(`${fmt(cx)} ${fmt(cy)} l`);
                }
                break;
            }
            case "V":
            case "v": {
                const rel = cmd === "v";
                while (isNum()) {
                    cy = num() + (rel ? cy : 0);
                    ops.push(`${fmt(cx)} ${fmt(cy)} l`);
                }
                break;
            }
            case "C":
            case "c": {
                const rel = cmd === "c";
                while (isNum()) {
                    const x1 = num() + (rel ? cx : 0);
                    const y1 = num() + (rel ? cy : 0);
                    const x2 = num() + (rel ? cx : 0);
                    const y2 = num() + (rel ? cy : 0);
                    const x3 = num() + (rel ? cx : 0);
                    const y3 = num() + (rel ? cy : 0);
                    ops.push(`${fmt(x1)} ${fmt(y1)} ${fmt(x2)} ${fmt(y2)} ${fmt(x3)} ${fmt(y3)} c`);
                    lastCtrlX = x2;
                    lastCtrlY = y2;
                    cx = x3;
                    cy = y3;
                }
                break;
            }
            case "Q":
            case "q": {
                const rel = cmd === "q";
                while (isNum()) {
                    const qx = num() + (rel ? cx : 0);
                    const qy = num() + (rel ? cy : 0);
                    const ex = num() + (rel ? cx : 0);
                    const ey = num() + (rel ? cy : 0);
                    const c1x = cx + (2 / 3) * (qx - cx);
                    const c1y = cy + (2 / 3) * (qy - cy);
                    const c2x = ex + (2 / 3) * (qx - ex);
                    const c2y = ey + (2 / 3) * (qy - ey);
                    ops.push(`${fmt(c1x)} ${fmt(c1y)} ${fmt(c2x)} ${fmt(c2y)} ${fmt(ex)} ${fmt(ey)} c`);
                    lastCtrlX = qx;
                    lastCtrlY = qy;
                    cx = ex;
                    cy = ey;
                }
                break;
            }
            case "S":
            case "s": {
                const rel = cmd === "s";
                while (isNum()) {
                    const x1 = 2 * cx - lastCtrlX;
                    const y1 = 2 * cy - lastCtrlY;
                    const x2 = num() + (rel ? cx : 0);
                    const y2 = num() + (rel ? cy : 0);
                    const x3 = num() + (rel ? cx : 0);
                    const y3 = num() + (rel ? cy : 0);
                    ops.push(`${fmt(x1)} ${fmt(y1)} ${fmt(x2)} ${fmt(y2)} ${fmt(x3)} ${fmt(y3)} c`);
                    lastCtrlX = x2;
                    lastCtrlY = y2;
                    cx = x3;
                    cy = y3;
                }
                break;
            }
            case "A":
            case "a": {
                const rel = cmd === "a";
                while (isNum()) {
                    const rx = num();
                    const ry = num();
                    const rot = num();
                    const large = num();
                    const sweep = num();
                    const ex = num() + (rel ? cx : 0);
                    const ey = num() + (rel ? cy : 0);
                    addArcCubic(cx, cy, rx, ry, rot, large, sweep, ex, ey);
                    cx = ex;
                    cy = ey;
                }
                break;
            }
            case "Z":
            case "z":
                ops.push("h");
                cx = sx;
                cy = sy;
                break;
            default:
                i++;
                break;
        }
    }
    return ops;
}

function roundedRectPdfOps(x: number, y: number, w: number, h: number, rIn: number): string[] {
    const r = Math.min(rIn, w / 2, h / 2);
    if (r <= 0.5) {
        return [`${fmt(x)} ${fmt(y)} ${fmt(w)} ${fmt(h)} re`];
    }
    const k = 0.5522847498 * r;
    return [
        `${fmt(x + r)} ${fmt(y)} m`,
        `${fmt(x + w - r)} ${fmt(y)} l`,
        `${fmt(x + w - r + k)} ${fmt(y)} ${fmt(x + w)} ${fmt(y + r - k)} ${fmt(x + w)} ${fmt(y + r)} c`,
        `${fmt(x + w)} ${fmt(y + h - r)} l`,
        `${fmt(x + w)} ${fmt(y + h - r + k)} ${fmt(x + w - r + k)} ${fmt(y + h)} ${fmt(x + w - r)} ${fmt(y + h)} c`,
        `${fmt(x + r)} ${fmt(y + h)} l`,
        `${fmt(x + r - k)} ${fmt(y + h)} ${fmt(x)} ${fmt(y + h - r + k)} ${fmt(x)} ${fmt(y + h - r)} c`,
        `${fmt(x)} ${fmt(y + r)} l`,
        `${fmt(x)} ${fmt(y + r - k)} ${fmt(x + r - k)} ${fmt(y)} ${fmt(x + r)} ${fmt(y)} c`,
        "h",
    ];
}

function ellipsePdfOps(cx: number, cy: number, rx: number, ry: number): string[] {
    const kx = rx * 0.5522847498;
    const ky = ry * 0.5522847498;
    return [
        `${fmt(cx)} ${fmt(cy - ry)} m`,
        `${fmt(cx + kx)} ${fmt(cy - ry)} ${fmt(cx + rx)} ${fmt(cy - ky)} ${fmt(cx + rx)} ${fmt(cy)} c`,
        `${fmt(cx + rx)} ${fmt(cy + ky)} ${fmt(cx + kx)} ${fmt(cy + ry)} ${fmt(cx)} ${fmt(cy + ry)} c`,
        `${fmt(cx - kx)} ${fmt(cy + ry)} ${fmt(cx - rx)} ${fmt(cy + ky)} ${fmt(cx - rx)} ${fmt(cy)} c`,
        `${fmt(cx - rx)} ${fmt(cy - ky)} ${fmt(cx - kx)} ${fmt(cy - ry)} ${fmt(cx)} ${fmt(cy - ry)} c`,
        "h",
    ];
}

interface PdfImageEntry {
    name: string;
    width: number;
    height: number;
    rgbCompressed: Uint8Array;
    alphaCompressed: Uint8Array | null;
}

async function encodeAssetForPdf(
    asset: DiagramImageAsset,
    name: string
): Promise<PdfImageEntry | null> {
    if (typeof document === "undefined") return null;
    const img = await loadImageElement(asset.dataUrl);
    const w = Math.max(1, img.naturalWidth || asset.naturalWidth);
    const h = Math.max(1, img.naturalHeight || asset.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    try {
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return null;
        ctx.drawImage(img, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);
        const rgb = new Uint8Array(w * h * 3);
        const alpha = new Uint8Array(w * h);
        let hasAlpha = false;
        for (let p = 0, r = 0; p < data.length; p += 4, r += 3) {
            rgb[r] = data[p];
            rgb[r + 1] = data[p + 1];
            rgb[r + 2] = data[p + 2];
            const a = data[p + 3];
            alpha[p >> 2] = a;
            if (a < 255) hasAlpha = true;
        }
        return {
            name,
            width: w,
            height: h,
            rgbCompressed: deflate(rgb),
            alphaCompressed: hasAlpha ? deflate(alpha) : null,
        };
    } finally {
        releaseCanvasSurface(canvas);
    }
}

class PdfBuilder {
    private objects: Uint8Array[] = [];
    private extStates = new Map<string, { ca: number; CA: number }>();

    registerAlpha(fillA: number, strokeA: number): string {
        const ca = Math.max(0, Math.min(1, +fillA.toFixed(2)));
        const CA = Math.max(0, Math.min(1, +strokeA.toFixed(2)));
        const key = `GS_${Math.round(ca * 100)}_${Math.round(CA * 100)}`;
        this.extStates.set(key, { ca, CA });
        return `/${key}`;
    }

    private addObj(content: string | Uint8Array): number {
        const bytes =
            typeof content === "string" ? new TextEncoder().encode(content) : content;
        this.objects.push(bytes);
        return this.objects.length; // 1-based PDF object number
    }

    buildDocument(params: {
        pageWidthPt: number;
        pageHeightPt: number;
        contentStream: string;
        images: PdfImageEntry[];
    }): Blob {
        const { pageWidthPt, pageHeightPt, contentStream, images } = params;
        const encoder = new TextEncoder();

        // Pre-allocate catalog (1), pages (2), page (3), content (4), fonts (5..10)
        // We build objects in exact order and fix references cleanly!
        const fontSpecs = [
            { key: "F_H", base: "Helvetica" },
            { key: "F_HB", base: "Helvetica-Bold" },
            { key: "F_HI", base: "Helvetica-Oblique" },
            { key: "F_HBI", base: "Helvetica-BoldOblique" },
            { key: "F_C", base: "Courier" },
            { key: "F_CB", base: "Courier-Bold" },
            { key: "F_T", base: "Times-Roman" },
            { key: "F_TB", base: "Times-Bold" },
        ];

        // Object 1: Catalog, Object 2: Pages, Object 3: Page (inserted after creating resources)
        this.objects = [];
        this.addObj("placeholder-catalog"); // 1
        this.addObj("placeholder-pages"); // 2
        this.addObj("placeholder-page"); // 3

        const streamBytes = deflate(encoder.encode(contentStream));
        const contentObjId = this.addStreamObj(
            `<< /Length ${streamBytes.length} /Filter /FlateDecode >>`,
            streamBytes
        );

        const fontEntries: string[] = [];
        for (const fs of fontSpecs) {
            const fid = this.addObj(
                `<< /Type /Font /Subtype /Type1 /BaseFont /${fs.base} /Encoding /WinAnsiEncoding >>`
            );
            fontEntries.push(`/${fs.key} ${fid} 0 R`);
        }

        const extGStateEntries: string[] = [];
        for (const [key, { ca, CA }] of this.extStates.entries()) {
            const gsid = this.addObj(`<< /Type /ExtGState /ca ${fmt(ca)} /CA ${fmt(CA)} >>`);
            extGStateEntries.push(`/${key} ${gsid} 0 R`);
        }

        const xObjectEntries: string[] = [];
        for (const img of images) {
            let smaskRef = "";
            if (img.alphaCompressed) {
                const smaskId = this.addStreamObj(
                    `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${img.alphaCompressed.length} >>`,
                    img.alphaCompressed
                );
                smaskRef = ` /SMask ${smaskId} 0 R`;
            }
            const imgId = this.addStreamObj(
                `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode${smaskRef} /Length ${img.rgbCompressed.length} >>`,
                img.rgbCompressed
            );
            xObjectEntries.push(`/${img.name} ${imgId} 0 R`);
        }

        const resourcesDict = `<< /Font << ${fontEntries.join(" ")} >>${extGStateEntries.length > 0 ? ` /ExtGState << ${extGStateEntries.join(" ")} >>` : ""}${xObjectEntries.length > 0 ? ` /XObject << ${xObjectEntries.join(" ")} >>` : ""} >>`;

        this.objects[0] = encoder.encode("<< /Type /Catalog /Pages 2 0 R >>");
        this.objects[1] = encoder.encode("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
        this.objects[2] = encoder.encode(
            `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(pageWidthPt)} ${fmt(pageHeightPt)}] /Resources ${resourcesDict} /Contents ${contentObjId} 0 R >>`
        );

        const chunks: Uint8Array[] = [encoder.encode("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n")];
        const offsets: number[] = [0];
        let offset = chunks[0].length;

        for (let idx = 0; idx < this.objects.length; idx++) {
            offsets.push(offset);
            const head = encoder.encode(`${idx + 1} 0 obj\n`);
            const body = this.objects[idx];
            const tail = encoder.encode("\nendobj\n");
            chunks.push(head, body, tail);
            offset += head.length + body.length + tail.length;
        }

        const xrefStart = offset;
        const xrefLines = [`xref\n0 ${this.objects.length + 1}\n0000000000 65535 f \n`];
        for (let idx = 1; idx < offsets.length; idx++) {
            xrefLines.push(`${String(offsets[idx]).padStart(10, "0")} 00000 n \n`);
        }
        xrefLines.push(
            `trailer\n<< /Size ${this.objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`
        );
        chunks.push(encoder.encode(xrefLines.join("")));

        return new Blob(chunks as unknown as BlobPart[], { type: "application/pdf" });
    }

    private addStreamObj(dict: string, data: Uint8Array): number {
        const encoder = new TextEncoder();
        const prefix = encoder.encode(`${dict}\nstream\n`);
        const suffix = encoder.encode("\nendstream");
        const combined = new Uint8Array(prefix.length + data.length + suffix.length);
        combined.set(prefix, 0);
        combined.set(data, prefix.length);
        combined.set(suffix, prefix.length + data.length);
        return this.addObj(combined);
    }
}

export async function exportVisualDocumentToPdf(
    doc: VisualDiagramDocument,
    options: Pick<DiagramExportOptions, "background" | "padding" | "pdfPageSize">
): Promise<Blob> {
    const bounds = computeDocumentContentBounds(doc, options.padding);
    const bgColor = resolveExportBackground(doc, options.background);
    const builder = new PdfBuilder();

    let pageW: number;
    let pageH: number;
    let scale = PT_PER_PX;
    let offsetX = -bounds.x * scale;
    let offsetY = -bounds.y * scale;

    if (options.pdfPageSize === "fit") {
        pageW = Math.max(72, bounds.width * PT_PER_PX);
        pageH = Math.max(72, bounds.height * PT_PER_PX);
    } else {
        [pageW, pageH] = PAGE_SIZES_PT[options.pdfPageSize];
        const margin = 24;
        const availW = pageW - margin * 2;
        const availH = pageH - margin * 2;
        scale = Math.min(availW / bounds.width, availH / bounds.height, PT_PER_PX * 2);
        offsetX = (pageW - bounds.width * scale) / 2 - bounds.x * scale;
        offsetY = (pageH - bounds.height * scale) / 2 - bounds.y * scale;
    }

    // Encode unique image assets once
    const imageAssetsMap = new Map<string, PdfImageEntry>();
    let imgIdx = 0;
    for (const id of doc.nodeOrder) {
        const node = doc.nodes[id];
        if (!node || node.hidden || node.kind !== "image") continue;
        if (!imageAssetsMap.has(node.assetId)) {
            const asset = doc.assets[node.assetId];
            if (asset) {
                const entry = await encodeAssetForPdf(asset, `Im${++imgIdx}`);
                if (entry) imageAssetsMap.set(node.assetId, entry);
            }
        }
    }

    const ops: string[] = [];

    if (bgColor) {
        const rgb = parseColorRgb(bgColor);
        if (rgb) {
            ops.push(`${fmt(rgb.r)} ${fmt(rgb.g)} ${fmt(rgb.b)} rg`);
            ops.push(`0 0 ${fmt(pageW)} ${fmt(pageH)} re f`);
        }
    }

    // Transform page to world coordinates with Y-down origin matching SVG:
    // x' = offsetX + scale * x, y' = pageH - offsetY - scale * y
    ops.push("q");
    ops.push(`${fmt(scale)} 0 0 ${fmt(-scale)} ${fmt(offsetX)} ${fmt(pageH - offsetY)} cm`);

    const paintPrimitive = (p: VectorPrimitive, nodeStyle: NodeStyle, nodeOpacity: number) => {
        const baseSw = nodeStyle.strokeStyle === "none" ? 0 : nodeStyle.strokeWidth;
        const fillRes = resolveColorRole(p.fill ?? "none", nodeStyle, "none");
        const strokeRes = resolveColorRole(p.stroke ?? "none", nodeStyle, "none");
        const fillRgb = parseColorRgb(fillRes.color);
        const strokeRgb = parseColorRgb(strokeRes.color);
        const sw = strokeRgb ? Math.max(0.75, baseSw * (p.strokeWidthScale ?? 1)) : 0;

        if (!fillRgb && !strokeRgb) return;

        const fillAlpha = (p.fillOpacity ?? fillRes.opacity ?? 1) * (fillRgb?.a ?? 1) * nodeOpacity;
        const strokeAlpha = (strokeRes.opacity ?? 1) * (strokeRgb?.a ?? 1) * nodeOpacity;
        const gsName = builder.registerAlpha(fillRgb ? fillAlpha : 1, strokeRgb ? strokeAlpha : 1);

        ops.push("q");
        ops.push(`${gsName} gs`);
        if (fillRgb) ops.push(`${fmt(fillRgb.r)} ${fmt(fillRgb.g)} ${fmt(fillRgb.b)} rg`);
        if (strokeRgb) {
            ops.push(`${fmt(strokeRgb.r)} ${fmt(strokeRgb.g)} ${fmt(strokeRgb.b)} RG`);
            ops.push(`${fmt(sw)} w`);
            ops.push("1 j 1 J");
            if (p.strokeDasharray) {
                ops.push(`[${p.strokeDasharray}] 0 d`);
            } else if (nodeStyle.strokeStyle === "dashed") {
                const d = Math.max(5, sw * 3);
                ops.push(`[${fmt(d)} ${fmt(d * 0.75)}] 0 d`);
            } else if (nodeStyle.strokeStyle === "dotted") {
                const d = Math.max(1.5, sw);
                ops.push(`[${fmt(d)} ${fmt(d * 2.2)}] 0 d`);
            }
        }

        switch (p.kind) {
            case "rect":
                ops.push(...roundedRectPdfOps(p.x, p.y, p.width, p.height, p.rx ?? 0));
                break;
            case "circle":
                ops.push(...ellipsePdfOps(p.cx, p.cy, p.r, p.r));
                break;
            case "ellipse":
                ops.push(...ellipsePdfOps(p.cx, p.cy, p.rx, p.ry));
                break;
            case "polygon":
                if (p.points.length > 0) {
                    ops.push(`${fmt(p.points[0][0])} ${fmt(p.points[0][1])} m`);
                    for (let k = 1; k < p.points.length; k++) {
                        ops.push(`${fmt(p.points[k][0])} ${fmt(p.points[k][1])} l`);
                    }
                    ops.push("h");
                }
                break;
            case "polyline":
                if (p.points.length > 0) {
                    ops.push(`${fmt(p.points[0][0])} ${fmt(p.points[0][1])} m`);
                    for (let k = 1; k < p.points.length; k++) {
                        ops.push(`${fmt(p.points[k][0])} ${fmt(p.points[k][1])} l`);
                    }
                }
                break;
            case "line":
                ops.push(`${fmt(p.x1)} ${fmt(p.y1)} m ${fmt(p.x2)} ${fmt(p.y2)} l`);
                break;
            case "path":
                ops.push(...svgPathToPdfOps(p.d));
                break;
        }

        const canFill = !!fillRgb && p.kind !== "line" && p.kind !== "polyline";
        const canStroke = !!strokeRgb && sw > 0;
        if (canFill && canStroke) ops.push("B");
        else if (canFill) ops.push("f");
        else if (canStroke) ops.push("S");
        else ops.push("n");
        ops.push("Q");
    };

    // Nodes
    for (const id of doc.nodeOrder) {
        const node = doc.nodes[id];
        if (!node || node.hidden) continue;

        ops.push("q");
        if (node.rotation) {
            const cx = node.x + node.width / 2;
            const cy = node.y + node.height / 2;
            const rad = (node.rotation * Math.PI) / 180;
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            ops.push(`1 0 0 1 ${fmt(cx)} ${fmt(cy)} cm`);
            ops.push(`${fmt(cos)} ${fmt(sin)} ${fmt(-sin)} ${fmt(cos)} 0 0 cm`);
            ops.push(`1 0 0 1 ${fmt(-node.width / 2)} ${fmt(-node.height / 2)} cm`);
        } else {
            ops.push(`1 0 0 1 ${fmt(node.x)} ${fmt(node.y)} cm`);
        }

        if (node.kind === "shape") {
            const primitives = buildShapePrimitives(node.shapeType, node.width, node.height, {
                cornerRadius: node.style.cornerRadius,
            });
            for (const p of primitives) {
                paintPrimitive(p, node.style, node.opacity);
            }
        } else if (node.kind === "text") {
            paintPrimitive(
                {
                    kind: "rect",
                    x: 0,
                    y: 0,
                    width: node.width,
                    height: node.height,
                    rx: node.style.cornerRadius ?? 6,
                    fill: node.style.fillOpacity > 0 && node.style.fill !== "transparent" ? "fill" : "none",
                    stroke: node.style.strokeStyle !== "none" && node.style.strokeWidth > 0 ? "stroke" : "none",
                },
                node.style,
                node.opacity
            );
        } else if (node.kind === "image") {
            const entry = imageAssetsMap.get(node.assetId);
            const asset = doc.assets[node.assetId];
            if (entry && asset) {
                const imgRect = computeImageRenderLayout(node, asset);
                const gsName = builder.registerAlpha(node.opacity, node.opacity);
                ops.push("q");
                ops.push(`${gsName} gs`);
                ops.push(...roundedRectPdfOps(0, 0, node.width, node.height, node.borderRadius));
                ops.push("W n");
                // PDF Do paints image into unit square [0,0..1,1] with bottom-left origin -> flip Y
                ops.push(
                    `${fmt(imgRect.width)} 0 0 ${fmt(-imgRect.height)} ${fmt(imgRect.x)} ${fmt(imgRect.y + imgRect.height)} cm`
                );
                ops.push(`/${entry.name} Do`);
                ops.push("Q");
            }
            if (node.style.strokeStyle !== "none" && node.style.strokeWidth > 0) {
                paintPrimitive(
                    {
                        kind: "rect",
                        x: 0,
                        y: 0,
                        width: node.width,
                        height: node.height,
                        rx: node.borderRadius,
                        fill: "none",
                        stroke: "stroke",
                    },
                    node.style,
                    node.opacity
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
            const textRgb = parseColorRgb(node.text.color);
            if (layout.lines.length > 0 && textRgb) {
                const fontKey = pickPdfFontKey(
                    node.text.fontFamily,
                    node.text.fontWeight,
                    node.text.fontStyle
                );
                let startY =
                    textBounds.y +
                    (textBounds.height - layout.totalHeight) / 2 +
                    node.text.fontSize * 0.88;
                if (node.text.verticalAlign === "top") {
                    startY = textBounds.y + pad + node.text.fontSize * 0.88;
                } else if (node.text.verticalAlign === "bottom") {
                    startY =
                        textBounds.y +
                        textBounds.height -
                        pad -
                        layout.totalHeight +
                        node.text.fontSize * 0.88;
                }

                const gsName = builder.registerAlpha(node.opacity * textRgb.a, 1);
                ops.push("q");
                ops.push(`${gsName} gs`);
                ops.push(`${fmt(textRgb.r)} ${fmt(textRgb.g)} ${fmt(textRgb.b)} rg`);
                for (let idx = 0; idx < layout.lines.length; idx++) {
                    const line = layout.lines[idx];
                    const lineW = layout.lines.length === 1
                        ? layout.maxLineWidth
                        : Math.min(textBounds.width - pad * 2, line.length * node.text.fontSize * 0.54);
                    let lx = textBounds.x + (textBounds.width - lineW) / 2;
                    if (node.text.align === "left") lx = textBounds.x + pad;
                    else if (node.text.align === "right") lx = textBounds.x + textBounds.width - pad - lineW;
                    const ly = startY + idx * layout.lineHeightPx;
                    ops.push("BT");
                    ops.push(`${fontKey} ${fmt(node.text.fontSize)} Tf`);
                    ops.push(`1 0 0 -1 ${fmt(lx)} ${fmt(ly)} Tm`);
                    ops.push(`(${escapePdfString(line)}) Tj`);
                    ops.push("ET");
                }
                ops.push("Q");
            }
        }

        ops.push("Q");
    }

    // Connectors
    for (const cid of doc.connectorOrder) {
        const conn = doc.connectors[cid];
        if (!conn) continue;
        const routed = routeConnector(conn, doc.nodes);
        const strokeRgb = parseColorRgb(conn.style.stroke);
        if (!strokeRgb) continue;
        const sw = conn.style.strokeWidth;
        const alpha = conn.style.opacity * strokeRgb.a;
        const gsName = builder.registerAlpha(alpha, alpha);

        ops.push("q");
        ops.push(`${gsName} gs`);
        ops.push(`${fmt(strokeRgb.r)} ${fmt(strokeRgb.g)} ${fmt(strokeRgb.b)} RG`);
        ops.push(`${fmt(strokeRgb.r)} ${fmt(strokeRgb.g)} ${fmt(strokeRgb.b)} rg`);
        ops.push(`${fmt(sw)} w 1 j 1 J`);
        if (conn.style.strokeStyle === "dashed") {
            const d = Math.max(5, sw * 3);
            ops.push(`[${fmt(d)} ${fmt(d * 0.75)}] 0 d`);
        } else if (conn.style.strokeStyle === "dotted") {
            const d = Math.max(1.5, sw);
            ops.push(`[${fmt(d)} ${fmt(d * 2.2)}] 0 d`);
        }

        if (routed.cubicBezier) {
            const [p0, p1, p2, p3] = routed.cubicBezier;
            ops.push(
                `${fmt(p0.x)} ${fmt(p0.y)} m ${fmt(p1.x)} ${fmt(p1.y)} ${fmt(p2.x)} ${fmt(p2.y)} ${fmt(p3.x)} ${fmt(p3.y)} c S`
            );
        } else if (routed.points.length >= 2) {
            ops.push(`${fmt(routed.points[0].x)} ${fmt(routed.points[0].y)} m`);
            for (let i = 1; i < routed.points.length; i++) {
                ops.push(`${fmt(routed.points[i].x)} ${fmt(routed.points[i].y)} l`);
            }
            ops.push("S");
        }

        ops.push("[] 0 d");
        const markers = [
            buildArrowheadShape(routed.start.point, routed.startAngleDeg + 180, conn.startMarker, sw),
            buildArrowheadShape(routed.end.point, routed.endAngleDeg, conn.endMarker, sw),
        ];
        for (const m of markers) {
            if (!m) continue;
            if (m.kind === "polygon" && m.points && m.points.length > 0) {
                if (!m.filled) ops.push("1 1 1 rg");
                ops.push(`${fmt(m.points[0].x)} ${fmt(m.points[0].y)} m`);
                for (let k = 1; k < m.points.length; k++) {
                    ops.push(`${fmt(m.points[k].x)} ${fmt(m.points[k].y)} l`);
                }
                ops.push("h B");
                if (!m.filled) ops.push(`${fmt(strokeRgb.r)} ${fmt(strokeRgb.g)} ${fmt(strokeRgb.b)} rg`);
            } else if (m.kind === "polyline" && m.points && m.points.length > 0) {
                ops.push(`${fmt(m.points[0].x)} ${fmt(m.points[0].y)} m`);
                for (let k = 1; k < m.points.length; k++) {
                    ops.push(`${fmt(m.points[k].x)} ${fmt(m.points[k].y)} l`);
                }
                ops.push("S");
            } else if (m.kind === "circle" && m.center && m.radius) {
                ops.push(...ellipsePdfOps(m.center.x, m.center.y, m.radius, m.radius));
                ops.push("f");
            } else if (m.kind === "line" && m.points && m.points.length >= 2) {
                ops.push(`${fmt(m.points[0].x)} ${fmt(m.points[0].y)} m ${fmt(m.points[1].x)} ${fmt(m.points[1].y)} l S`);
            }
        }

        if (conn.label && conn.label.content.trim()) {
            const label = conn.label;
            const lw = Math.max(32, label.content.length * label.fontSize * 0.62 + 16);
            const lh = label.fontSize + 10;
            const bgRgb = parseColorRgb(label.backgroundColor || "#ffffff") ?? { r: 1, g: 1, b: 1, a: 1 };
            const txtRgb = parseColorRgb(label.color) ?? { r: 0.2, g: 0.25, b: 0.35, a: 1 };
            ops.push(`${fmt(bgRgb.r)} ${fmt(bgRgb.g)} ${fmt(bgRgb.b)} rg 0.8 0.84 0.88 RG 1 w`);
            ops.push(...roundedRectPdfOps(routed.labelPoint.x - lw / 2, routed.labelPoint.y - lh / 2, lw, lh, 5));
            ops.push("B");
            ops.push(`${fmt(txtRgb.r)} ${fmt(txtRgb.g)} ${fmt(txtRgb.b)} rg`);
            ops.push("BT");
            ops.push(`${pickPdfFontKey(label.fontFamily, label.fontWeight, "normal")} ${fmt(label.fontSize)} Tf`);
            ops.push(
                `1 0 0 -1 ${fmt(routed.labelPoint.x - (label.content.length * label.fontSize * 0.52) / 2)} ${fmt(routed.labelPoint.y + label.fontSize * 0.35)} Tm`
            );
            ops.push(`(${escapePdfString(label.content)}) Tj`);
            ops.push("ET");
        }

        ops.push("Q");
    }

    ops.push("Q");

    return builder.buildDocument({
        pageWidthPt: pageW,
        pageHeightPt: pageH,
        contentStream: ops.join("\n"),
        images: Array.from(imageAssetsMap.values()),
    });
}

export async function exportSvgStringToPdf(params: {
    svgString: string;
    pdfPageSize: PdfPagePreset;
    backgroundColor: string;
}): Promise<Blob> {
    const { blob, width, height } = await rasterizeSvgToBlob({
        svgString: params.svgString,
        format: "png",
        scale: 2,
        backgroundColor: params.backgroundColor,
    });
    const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });

    const entry = await encodeAssetForPdf(
        {
            id: "svg-raster",
            name: "Diagram",
            mimeType: "image/png",
            dataUrl,
            naturalWidth: width,
            naturalHeight: height,
            byteSize: blob.size,
        },
        "Im1"
    );

    const builder = new PdfBuilder();
    let pageW: number;
    let pageH: number;
    if (params.pdfPageSize === "fit") {
        pageW = Math.max(72, width * 0.5 * PT_PER_PX);
        pageH = Math.max(72, height * 0.5 * PT_PER_PX);
    } else {
        [pageW, pageH] = PAGE_SIZES_PT[params.pdfPageSize];
    }

    const margin = params.pdfPageSize === "fit" ? 0 : 24;
    const availW = pageW - margin * 2;
    const availH = pageH - margin * 2;
    const s = Math.min(availW / width, availH / height);
    const drawW = width * s;
    const drawH = height * s;
    const drawX = (pageW - drawW) / 2;
    const drawY = (pageH - drawH) / 2;

    const bgRgb = parseColorRgb(params.backgroundColor);
    const ops: string[] = [];
    if (bgRgb) {
        ops.push(`${fmt(bgRgb.r)} ${fmt(bgRgb.g)} ${fmt(bgRgb.b)} rg 0 0 ${fmt(pageW)} ${fmt(pageH)} re f`);
    }
    if (entry) {
        ops.push(`q ${fmt(drawW)} 0 0 ${fmt(drawH)} ${fmt(drawX)} ${fmt(drawY)} cm /${entry.name} Do Q`);
    }

    return builder.buildDocument({
        pageWidthPt: pageW,
        pageHeightPt: pageH,
        contentStream: ops.join("\n"),
        images: entry ? [entry] : [],
    });
}
