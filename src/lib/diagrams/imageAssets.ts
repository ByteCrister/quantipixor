import {
    canvasSurfaceToBlob,
    createCanvasSurface,
    decodeImageDrawable,
    hasAlphaChannel,
    releaseCanvasSurface,
} from "@/utils/image/shared/canvasHelpers";
import { createDiagramId } from "./id";
import type { DiagramImageAsset } from "./visualTypes";

const MAX_ASSET_DIMENSION = 2048;
const MAX_PASSTHROUGH_BYTES = 1_500_000;

function blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === "string") {
                resolve(reader.result);
            } else {
                reject(new Error("Failed to read image data URL"));
            }
        };
        reader.onerror = () => reject(reader.error ?? new Error("Failed to read image"));
        reader.readAsDataURL(blob);
    });
}

function fastStringHash(input: string): string {
    let hash = 0x811c9dc5;
    const step = Math.max(1, Math.floor(input.length / 4096));
    for (let i = 0; i < input.length; i += step) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return `${input.length.toString(36)}_${(hash >>> 0).toString(36)}`;
}

export async function ingestImageFileAsAsset(
    file: File,
    existingAssets: Record<string, DiagramImageAsset>
): Promise<DiagramImageAsset> {
    if (!file.type.startsWith("image/")) {
        throw new Error(`Unsupported file type: ${file.type || file.name}`);
    }

    // Preserve SVG directly as vector data URL
    if (file.type === "image/svg+xml") {
        const dataUrl = await blobToDataUrl(file);
        const hash = fastStringHash(dataUrl);
        for (const existing of Object.values(existingAssets)) {
            if (existing.hash === hash) return existing;
        }
        const decoded = await decodeImageDrawable(file);
        try {
            return {
                id: createDiagramId("asset"),
                name: file.name,
                mimeType: "image/svg+xml",
                dataUrl,
                naturalWidth: Math.max(1, decoded.width || 320),
                naturalHeight: Math.max(1, decoded.height || 240),
                byteSize: file.size,
                hash,
            };
        } finally {
            decoded.close();
        }
    }

    const decoded = await decodeImageDrawable(file);
    try {
        const natW = Math.max(1, decoded.width);
        const natH = Math.max(1, decoded.height);
        const needsResize =
            natW > MAX_ASSET_DIMENSION ||
            natH > MAX_ASSET_DIMENSION ||
            file.size > MAX_PASSTHROUGH_BYTES;

        if (!needsResize && (file.type === "image/png" || file.type === "image/jpeg" || file.type === "image/webp")) {
            const dataUrl = await blobToDataUrl(file);
            const hash = fastStringHash(dataUrl);
            for (const existing of Object.values(existingAssets)) {
                if (existing.hash === hash) return existing;
            }
            return {
                id: createDiagramId("asset"),
                name: file.name,
                mimeType: file.type,
                dataUrl,
                naturalWidth: natW,
                naturalHeight: natH,
                byteSize: file.size,
                hash,
            };
        }

        const scale = Math.min(1, MAX_ASSET_DIMENSION / Math.max(natW, natH));
        const targetW = Math.max(1, Math.round(natW * scale));
        const targetH = Math.max(1, Math.round(natH * scale));
        const { canvas, ctx } = createCanvasSurface(targetW, targetH, {
            willReadFrequently: true,
        });

        try {
            ctx.drawImage(decoded.drawable, 0, 0, targetW, targetH);
            const transparent = hasAlphaChannel(ctx, targetW, targetH);
            const mimeType = transparent ? "image/png" : "image/jpeg";
            const outBlob = await canvasSurfaceToBlob(canvas, mimeType, transparent ? undefined : 0.88);
            const dataUrl = await blobToDataUrl(outBlob);
            const hash = fastStringHash(dataUrl);
            for (const existing of Object.values(existingAssets)) {
                if (existing.hash === hash) return existing;
            }
            return {
                id: createDiagramId("asset"),
                name: file.name,
                mimeType,
                dataUrl,
                naturalWidth: targetW,
                naturalHeight: targetH,
                byteSize: outBlob.size,
                hash,
            };
        } finally {
            releaseCanvasSurface(canvas);
        }
    } finally {
        decoded.close();
    }
}
