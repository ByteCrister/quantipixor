import type { FontWeightValue } from "../visualTypes";

let measureCtx: CanvasRenderingContext2D | null = null;

function getMeasureContext(): CanvasRenderingContext2D | null {
    if (typeof document === "undefined") return null;
    if (!measureCtx) {
        const canvas = document.createElement("canvas");
        measureCtx = canvas.getContext("2d");
    }
    return measureCtx;
}

export function measureTextLineWidth(
    text: string,
    fontSize: number,
    fontFamily: string,
    fontWeight: FontWeightValue,
    fontStyle: "normal" | "italic" = "normal"
): number {
    const ctx = getMeasureContext();
    if (!ctx) {
        return text.length * fontSize * 0.56;
    }
    ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
    return ctx.measureText(text).width;
}

export function measureConnectorLabelSize(label: {
    content: string;
    fontSize: number;
    fontFamily: string;
    fontWeight: FontWeightValue;
}): { width: number; height: number } {
    const measured = measureTextLineWidth(
        label.content,
        label.fontSize,
        label.fontFamily,
        label.fontWeight,
        "normal"
    );
    return {
        width: Math.max(32, Math.ceil(measured + 18)),
        height: label.fontSize + 10,
    };
}

export interface TextLayoutResult {
    lines: string[];
    lineHeightPx: number;
    totalHeight: number;
    maxLineWidth: number;
}

export function layoutWrappedText(params: {
    content: string;
    maxWidth: number;
    fontSize: number;
    fontFamily: string;
    fontWeight: FontWeightValue;
    fontStyle?: "normal" | "italic";
    lineHeight?: number;
}): TextLayoutResult {
    const {
        content,
        maxWidth,
        fontSize,
        fontFamily,
        fontWeight,
        fontStyle = "normal",
        lineHeight = 1.3,
    } = params;

    const lineHeightPx = fontSize * lineHeight;
    if (!content) {
        return { lines: [], lineHeightPx, totalHeight: 0, maxLineWidth: 0 };
    }

    const safeMaxWidth = Math.max(16, maxWidth);
    const paragraphs = content.split("\n");
    const lines: string[] = [];
    let maxLineWidth = 0;

    const measure = (str: string) =>
        measureTextLineWidth(str, fontSize, fontFamily, fontWeight, fontStyle);

    for (const para of paragraphs) {
        if (!para) {
            lines.push("");
            continue;
        }
        const words = para.split(/\s+/);
        let current = "";

        for (const word of words) {
            if (!word) continue;
            const candidate = current ? `${current} ${word}` : word;
            if (measure(candidate) <= safeMaxWidth) {
                current = candidate;
            } else {
                if (current) {
                    lines.push(current);
                    maxLineWidth = Math.max(maxLineWidth, measure(current));
                    current = "";
                }
                if (measure(word) <= safeMaxWidth) {
                    current = word;
                } else {
                    // Break long word cleanly by characters
                    let chunk = "";
                    for (const ch of word) {
                        const nextChunk = chunk + ch;
                        if (measure(nextChunk) <= safeMaxWidth || chunk.length === 0) {
                            chunk = nextChunk;
                        } else {
                            lines.push(chunk);
                            maxLineWidth = Math.max(maxLineWidth, measure(chunk));
                            chunk = ch;
                        }
                    }
                    current = chunk;
                }
            }
        }
        if (current) {
            lines.push(current);
            maxLineWidth = Math.max(maxLineWidth, measure(current));
        }
    }

    return {
        lines,
        lineHeightPx,
        totalHeight: lines.length * lineHeightPx,
        maxLineWidth,
    };
}
