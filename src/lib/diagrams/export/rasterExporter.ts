import {
    canvasToBlob,
    releaseCanvasSurface,
} from "@/utils/image/shared/canvasHelpers";
import { loadImageElement } from "@/utils/image/shared/loadImageElement";
import { parseSvgDimensions } from "../svgSanitize";

const MAX_EXPORT_PIXEL_DIM = 8192;

function normalizeSvgRootDimensions(svgString: string, width: number, height: number, viewBox: string): string {
    if (typeof DOMParser === "undefined") {
        return svgString.replace(/<svg([^>]*)>/i, (_m, attrs: string) => {
            const cleaned = attrs
                .replace(/\s(width|height)\s*=\s*["'][^"']*["']/gi, "")
                .trim();
            return `<svg ${cleaned} width="${width}" height="${height}" viewBox="${viewBox}">`;
        });
    }
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgString, "image/svg+xml");
    const svgEl = doc.querySelector("svg");
    if (!svgEl) return svgString;
    svgEl.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    svgEl.setAttribute("width", String(width));
    svgEl.setAttribute("height", String(height));
    if (!svgEl.getAttribute("viewBox")) {
        svgEl.setAttribute("viewBox", viewBox);
    }
    return new XMLSerializer().serializeToString(svgEl);
}

export async function rasterizeSvgToBlob(params: {
    svgString: string;
    format: "png" | "jpg" | "webp";
    scale?: number;
    backgroundColor?: string | null;
    jpegQuality?: number;
}): Promise<{ blob: Blob; width: number; height: number }> {
    const {
        svgString,
        format,
        scale = 2,
        backgroundColor = format === "jpg" ? "#ffffff" : null,
        jpegQuality = 0.92,
    } = params;

    const dims = parseSvgDimensions(svgString);
    const maxScale = Math.min(
        scale,
        MAX_EXPORT_PIXEL_DIM / Math.max(1, dims.width),
        MAX_EXPORT_PIXEL_DIM / Math.max(1, dims.height)
    );
    const targetW = Math.max(1, Math.round(dims.width * maxScale));
    const targetH = Math.max(1, Math.round(dims.height * maxScale));
    const viewBox = `${dims.minX} ${dims.minY} ${dims.width} ${dims.height}`;
    const preparedSvg = normalizeSvgRootDimensions(svgString, targetW, targetH, viewBox);

    const svgBlob = new Blob([preparedSvg], { type: "image/svg+xml;charset=utf-8" });
    const svgUrl = URL.createObjectURL(svgBlob);

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;

    try {
        const img = await loadImageElement(svgUrl);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Failed to acquire 2D canvas context");

        if (backgroundColor) {
            ctx.fillStyle = backgroundColor;
            ctx.fillRect(0, 0, targetW, targetH);
        } else if (format === "jpg") {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, targetW, targetH);
        }

        ctx.drawImage(img, 0, 0, targetW, targetH);

        const mime =
            format === "png" ? "image/png" : format === "jpg" ? "image/jpeg" : "image/webp";
        const quality = format === "png" ? undefined : jpegQuality;
        const blob = await canvasToBlob(canvas, mime, quality);
        return { blob, width: targetW, height: targetH };
    } finally {
        URL.revokeObjectURL(svgUrl);
        releaseCanvasSurface(canvas);
    }
}
