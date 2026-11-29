import {
  reconstructDocument,
  reconstructPlainTextDocument,
  type BlockItem,
  type LayoutReconstructionStats,
  type LineItem,
  type PageLayout,
  type ParagraphItem,
  type WordItem,
} from "./layout-reconstructor";
import { preprocessImageForOcr } from "./preprocessImage";
import { sanitizeOcrHtml } from "./sanitizeOcrHtml";
import type Tesseract from "tesseract.js";

export interface LocalOcrOptions {
  langs: string[];
  enhanceScan?: boolean;
  autoDeskew?: boolean;
  signal?: AbortSignal;
  onProgress?: (progressPercent: number, statusLabel: string) => void;
}

export interface LocalOcrResult {
  html: string;
  plainText: string;
  confidence: number;
  skewAngleDeg: number;
  stats: LayoutReconstructionStats;
  processingTimeMs: number;
}

let cachedWorker: Tesseract.Worker | null = null;
let cachedLangKey = "";
let activeProgressCallback: ((progressPercent: number, statusLabel: string) => void) | undefined;

function mapStatusLabel(status: string): string {
  switch (status) {
    case "loading tesseract core":
      return "Loading OCR WASM runtime...";
    case "initializing tesseract":
      return "Initializing OCR engine...";
    case "loading language traineddata":
      return "Downloading language training data...";
    case "initializing api":
      return "Configuring text recognizer...";
    case "recognizing text":
      return "Recognizing layout & text...";
    default:
      return status
        ? status.charAt(0).toUpperCase() + status.slice(1)
        : "Processing...";
  }
}

async function getOrCreateWorker(langKey: string): Promise<Tesseract.Worker> {
  const { createWorker, PSM } = await import("tesseract.js");

  if (cachedWorker && cachedLangKey === langKey) {
    return cachedWorker;
  }

  if (cachedWorker) {
    await cachedWorker.reinitialize(langKey);
    cachedLangKey = langKey;
    return cachedWorker;
  }

  const worker = await createWorker(langKey, 1, {
    logger: (message) => {
      if (!activeProgressCallback) return;
      const pct = Math.max(
        18,
        Math.min(92, Math.round(18 + message.progress * 74)),
      );
      activeProgressCallback(pct, mapStatusLabel(message.status));
    },
  });

  await worker.setParameters({
    tessedit_pageseg_mode: PSM.AUTO_OSD,
    preserve_interword_spaces: "1",
  });

  cachedWorker = worker;
  cachedLangKey = langKey;
  return worker;
}

export async function resetOcrWorker(): Promise<void> {
  if (cachedWorker) {
    const workerToClose = cachedWorker;
    cachedWorker = null;
    cachedLangKey = "";
    try {
      await workerToClose.terminate();
    } catch {
      // Ignore worker termination errors
    }
  }
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("OCR operation cancelled", "AbortError");
  }
}

function mapTesseractBlocks(
  blocks: Tesseract.Block[] | null,
  pageWidth: number,
  pageHeight: number,
  confidence: number,
): PageLayout | null {
  if (!blocks || blocks.length === 0) return null;

  const mappedBlocks: BlockItem[] = [];

  for (const block of blocks) {
    const mappedParagraphs: ParagraphItem[] = [];

    for (const para of block.paragraphs ?? []) {
      const mappedLines: LineItem[] = [];

      for (const line of para.lines ?? []) {
        const mappedWords: WordItem[] = (line.words ?? [])
          .filter((w) => w.text.trim().length > 0)
          .map((w) => ({
            text: w.text,
            confidence: w.confidence,
            bbox: { ...w.bbox },
          }));

        const lineText = line.text?.trim() ?? "";
        if (!lineText && mappedWords.length === 0) continue;

        const bboxHeight = Math.max(8, line.bbox.y1 - line.bbox.y0);
        const fontSize =
          line.rowAttributes?.rowHeight && line.rowAttributes.rowHeight > 4
            ? line.rowAttributes.rowHeight
            : bboxHeight;

        mappedLines.push({
          text: lineText,
          words: mappedWords,
          bbox: { ...line.bbox },
          baselineY: line.baseline?.y0 ?? line.bbox.y1,
          fontSize,
        });
      }

      if (mappedLines.length > 0 || para.text?.trim()) {
        mappedParagraphs.push({
          text: para.text?.trim() ?? "",
          bbox: { ...para.bbox },
          lines: mappedLines,
        });
      }
    }

    if (mappedParagraphs.length > 0) {
      mappedBlocks.push({
        blockType: block.blocktype || "TEXT",
        bbox: { ...block.bbox },
        paragraphs: mappedParagraphs,
      });
    }
  }

  if (mappedBlocks.length === 0) return null;

  return {
    width: pageWidth,
    height: pageHeight,
    confidence,
    blocks: mappedBlocks,
  };
}

/**
 * Runs local browser-side OCR using Tesseract.js v7 with adaptive scan
 * normalization, deskewing, and bounding-box layout reconstruction.
 */
export async function extractTextLocally(
  imageFile: File,
  options: LocalOcrOptions,
): Promise<LocalOcrResult> {
  const startedAt = performance.now();
  const {
    langs,
    enhanceScan = true,
    autoDeskew = true,
    signal,
    onProgress,
  } = options;

  throwIfAborted(signal);

  const sanitizedLangs = langs
    .map((l) => l.trim().toLowerCase())
    .filter((l) => /^[a-z]{3}$/.test(l));
  const langKey =
    sanitizedLangs.length > 0 ? sanitizedLangs.join("+") : "eng";

  onProgress?.(6, enhanceScan ? "Enhancing scan contrast & skew..." : "Decoding image...");

  const preprocessed = await preprocessImageForOcr(imageFile, {
    enhanceScan,
    autoDeskew,
  });

  throwIfAborted(signal);

  onProgress?.(16, "Preparing local OCR engine...");
  activeProgressCallback = onProgress;

  const abortListener = () => {
    void resetOcrWorker();
  };
  signal?.addEventListener("abort", abortListener, { once: true });

  try {
    const worker = await getOrCreateWorker(langKey);
    throwIfAborted(signal);

    // Tesseract.js v7 requires `{ blocks: true }` in the output flags to return structured blocks
    const result = await worker.recognize(
      preprocessed.blob,
      { rotateAuto: true },
      { blocks: true, text: true },
    );

    throwIfAborted(signal);
    onProgress?.(94, "Reconstructing document layout...");

    const pageLayout = mapTesseractBlocks(
      result.data.blocks,
      preprocessed.width,
      preprocessed.height,
      result.data.confidence,
    );

    const reconstructed = pageLayout
      ? reconstructDocument([pageLayout])
      : reconstructPlainTextDocument(result.data.text ?? "");

    const cleanHtml = sanitizeOcrHtml(reconstructed.html);
    onProgress?.(100, "Completed");

    return {
      html: cleanHtml,
      plainText: reconstructed.plainText || (result.data.text ?? "").trim(),
      confidence: Math.round(result.data.confidence || 0),
      skewAngleDeg: preprocessed.skewAngleDeg,
      stats: reconstructed.stats,
      processingTimeMs: Math.round(performance.now() - startedAt),
    };
  } finally {
    activeProgressCallback = undefined;
    signal?.removeEventListener("abort", abortListener);
  }
}
