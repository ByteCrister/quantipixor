import type { OcrParsedResult } from "@/types/ocr-space.types";

export interface BoundingBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface WordItem {
  text: string;
  bbox: BoundingBox;
  confidence: number;
}

export interface LineItem {
  text: string;
  bbox: BoundingBox;
  words: WordItem[];
  baselineY: number;
  fontSize: number;
}

export interface ParagraphItem {
  text: string;
  bbox: BoundingBox;
  lines: LineItem[];
}

export interface BlockItem {
  paragraphs: ParagraphItem[];
  bbox: BoundingBox;
  blockType: string;
}

export interface PageLayout {
  width: number;
  height: number;
  blocks: BlockItem[];
  confidence?: number;
}

export interface LayoutReconstructionStats {
  headings: number;
  paragraphs: number;
  listItems: number;
  tables: number;
  multiColumnPages: number;
}

export interface ReconstructedResult {
  html: string;
  plainText: string;
  stats: LayoutReconstructionStats;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1]! + sorted[mid]!) / 2;
  }
  return sorted[mid]!;
}

function estimatePageMedianFontSize(page: PageLayout): number {
  const sizes: number[] = [];
  for (const block of page.blocks) {
    for (const para of block.paragraphs) {
      for (const line of para.lines) {
        if (line.fontSize > 4 && line.fontSize < 220) {
          sizes.push(line.fontSize);
        }
      }
    }
  }
  return sizes.length > 0 ? median(sizes) : 14;
}

/**
 * Orders blocks cleanly when a page uses 2+ columns, instead of interleaving
 * lines horizontally across column gutters.
 */
function orderBlocksByReadingFlow(
  blocks: BlockItem[],
  pageWidth: number,
): { ordered: BlockItem[]; isMultiColumn: boolean } {
  if (blocks.length < 2 || pageWidth <= 0) {
    return {
      ordered: [...blocks].sort((a, b) => a.bbox.y0 - b.bbox.y0),
      isMultiColumn: false,
    };
  }

  const midX = pageWidth / 2;
  const leftBlocks = blocks.filter((b) => b.bbox.x1 <= midX + pageWidth * 0.04);
  const rightBlocks = blocks.filter((b) => b.bbox.x0 >= midX - pageWidth * 0.04);
  const spanningBlocks = blocks.filter(
    (b) => !leftBlocks.includes(b) && !rightBlocks.includes(b),
  );

  if (leftBlocks.length >= 1 && rightBlocks.length >= 1) {
    const topLeft = Math.min(...leftBlocks.map((b) => b.bbox.y0));
    const botLeft = Math.max(...leftBlocks.map((b) => b.bbox.y1));
    const topRight = Math.min(...rightBlocks.map((b) => b.bbox.y0));
    const botRight = Math.max(...rightBlocks.map((b) => b.bbox.y1));

    const yOverlap = Math.min(botLeft, botRight) - Math.max(topLeft, topRight);
    if (yOverlap > 20) {
      // Spanning headers/banners come first, then left column top-to-bottom, then right column
      const topSpanning = spanningBlocks
        .filter((b) => b.bbox.y1 <= Math.min(topLeft, topRight) + 20)
        .sort((a, b) => a.bbox.y0 - b.bbox.y0);
      const bottomSpanning = spanningBlocks
        .filter((b) => !topSpanning.includes(b))
        .sort((a, b) => a.bbox.y0 - b.bbox.y0);

      return {
        ordered: [
          ...topSpanning,
          ...leftBlocks.sort((a, b) => a.bbox.y0 - b.bbox.y0),
          ...rightBlocks.sort((a, b) => a.bbox.y0 - b.bbox.y0),
          ...bottomSpanning,
        ],
        isMultiColumn: true,
      };
    }
  }

  return {
    ordered: [...blocks].sort((a, b) => {
      const yDiff = a.bbox.y0 - b.bbox.y0;
      if (Math.abs(yDiff) > 12) return yDiff;
      return a.bbox.x0 - b.bbox.x0;
    }),
    isMultiColumn: false,
  };
}

/**
 * Splits a visual line into table cells when large horizontal whitespace gaps
 * exist between consecutive words.
 */
function splitLineIntoTableCells(line: LineItem, minGap: number): string[] {
  if (line.words.length === 0) {
    const tabCols = line.text
      .split(/\t+|\s{3,}/)
      .map((s) => s.trim())
      .filter(Boolean);
    return tabCols;
  }

  const cells: string[] = [];
  let current = [line.words[0]!.text];

  for (let i = 1; i < line.words.length; i++) {
    const prev = line.words[i - 1]!;
    const curr = line.words[i]!;
    const gap = curr.bbox.x0 - prev.bbox.x1;
    if (gap >= minGap) {
      cells.push(current.join(" ").trim());
      current = [curr.text];
    } else {
      current.push(curr.text);
    }
  }
  cells.push(current.join(" ").trim());
  return cells.filter((c) => c.length > 0);
}

function detectTableRows(
  lines: LineItem[],
  medianFont: number,
): string[][] | null {
  if (lines.length < 2) return null;
  const minGap = Math.max(medianFont * 1.85, 22);
  const splitRows = lines.map((line) => splitLineIntoTableCells(line, minGap));
  const multiCellRows = splitRows.filter((cells) => cells.length >= 2);

  if (multiCellRows.length < Math.max(2, Math.ceil(lines.length * 0.6))) {
    return null;
  }

  const maxCols = Math.max(...multiCellRows.map((r) => r.length));
  if (maxCols < 2 || maxCols > 8) return null;

  return splitRows.map((row) => {
    const padded = [...row];
    while (padded.length < maxCols) padded.push("");
    return padded.slice(0, maxCols);
  });
}

const BULLET_REGEX = /^([\u2022\u25CF\u25AA\u25AB\u25E6\-\*\+])\s+(.+)$/;
const NUMBERED_REGEX = /^((?:\d+[\.\)]|[a-zA-Z][\.\)]|\(\d+\)))\s+(.+)$/;

function detectHeadingLevel(
  para: ParagraphItem,
  medianFont: number,
): 2 | 3 | 4 | null {
  const cleanText = para.text.replace(/\s+/g, " ").trim();
  if (!cleanText || cleanText.length > 140) return null;
  if (BULLET_REGEX.test(cleanText) || NUMBERED_REGEX.test(cleanText)) {
    return null;
  }

  const lineFont =
    para.lines.length > 0
      ? median(para.lines.map((l) => l.fontSize).filter((s) => s > 0))
      : medianFont;
  const ratio = medianFont > 0 ? lineFont / medianFont : 1;
  const isSingleShortLine = para.lines.length <= 2 && cleanText.length <= 80;
  const looksLikeTitleCaseOrCaps =
    cleanText.length >= 3 &&
    !/[.;!?]$/.test(cleanText) &&
    cleanText === cleanText.toUpperCase() &&
    /[A-Z]/.test(cleanText);

  if (ratio >= 1.5) return 2;
  if (ratio >= 1.24 && isSingleShortLine) return 3;
  if ((ratio >= 1.12 || looksLikeTitleCaseOrCaps) && isSingleShortLine) {
    return 4;
  }
  return null;
}

function classifyListLines(
  lines: string[],
): { ordered: boolean; items: string[] } | null {
  if (lines.length === 0) return null;
  const cleanLines = lines.map((l) => l.trim()).filter(Boolean);
  if (cleanLines.length === 0) return null;

  let bulletCount = 0;
  let numberedCount = 0;
  for (const line of cleanLines) {
    if (BULLET_REGEX.test(line)) bulletCount++;
    else if (NUMBERED_REGEX.test(line)) numberedCount++;
  }

  if (bulletCount === cleanLines.length) {
    return {
      ordered: false,
      items: cleanLines.map((l) => l.replace(BULLET_REGEX, "$2")),
    };
  }
  if (numberedCount === cleanLines.length) {
    return {
      ordered: true,
      items: cleanLines.map((l) => l.replace(NUMBERED_REGEX, "$2")),
    };
  }
  return null;
}

function renderParagraph(
  para: ParagraphItem,
  medianFont: number,
  stats: LayoutReconstructionStats,
): { html: string; text: string } {
  const lines = para.lines.map((l) => l.text.trim()).filter(Boolean);
  const rawText = (lines.length > 0 ? lines.join("\n") : para.text).trim();
  if (!rawText) return { html: "", text: "" };

  // 1. Table check
  const tableRows = detectTableRows(para.lines, medianFont);
  if (tableRows) {
    stats.tables += 1;
    const [headRow, ...bodyRows] = tableRows;
    const theadHtml = headRow
      ? `<thead><tr>${headRow
          .map(
            (c) =>
              `<th style="border: 1px solid rgba(148,163,184,0.35); padding: 6px 10px; text-align: left; font-weight: 600;">${escapeHtml(c)}</th>`,
          )
          .join("")}</tr></thead>`
      : "";
    const tbodyHtml =
      bodyRows.length > 0
        ? `<tbody>${bodyRows
            .map(
              (row) =>
                `<tr>${row
                  .map(
                    (c) =>
                      `<td style="border: 1px solid rgba(148,163,184,0.3); padding: 6px 10px;">${escapeHtml(c)}</td>`,
                  )
                  .join("")}</tr>`,
            )
            .join("")}</tbody>`
        : "";
    return {
      html: `<table style="border-collapse: collapse; width: 100%; margin: 0.75em 0; font-size: 0.95em;">${theadHtml}${tbodyHtml}</table>`,
      text: tableRows.map((r) => r.join("\t")).join("\n"),
    };
  }

  // 2. List check
  const list = classifyListLines(lines);
  if (list) {
    stats.listItems += list.items.length;
    const tag = list.ordered ? "ol" : "ul";
    const itemsHtml = list.items
      .map((item) => `<li style="margin: 0.25em 0;">${escapeHtml(item)}</li>`)
      .join("");
    return {
      html: `<${tag} style="margin: 0.5em 0 0.75em 1.4em;">${itemsHtml}</${tag}>`,
      text: lines.join("\n"),
    };
  }

  // 3. Heading check (uses H2-H4 so main page keeps a single semantic H1)
  const headingLevel = detectHeadingLevel(para, medianFont);
  if (headingLevel) {
    stats.headings += 1;
    const cleanHeading = rawText.replace(/\n+/g, " ").trim();
    const styles: Record<2 | 3 | 4, string> = {
      2: "font-size: 1.35em; font-weight: 700; margin: 1em 0 0.45em; line-height: 1.3;",
      3: "font-size: 1.15em; font-weight: 600; margin: 0.85em 0 0.35em; line-height: 1.35;",
      4: "font-size: 1.02em; font-weight: 600; margin: 0.7em 0 0.3em; line-height: 1.4;",
    };
    return {
      html: `<h${headingLevel} style="${styles[headingLevel]}">${escapeHtml(cleanHeading)}</h${headingLevel}>`,
      text: cleanHeading,
    };
  }

  // 4. Standard paragraph preserving explicit short line breaks vs wrapped prose
  stats.paragraphs += 1;
  const maxWidth = Math.max(
    1,
    ...para.lines.map((l) => Math.max(1, l.bbox.x1 - l.bbox.x0)),
  );
  const parts: string[] = [];
  for (let i = 0; i < para.lines.length; i++) {
    const line = para.lines[i]!;
    const clean = escapeHtml(line.text.trim());
    if (!clean) continue;
    const lineWidth = line.bbox.x1 - line.bbox.x0;
    const isShortLine = lineWidth > 0 && lineWidth < maxWidth * 0.72;
    if (i > 0) {
      parts.push(isShortLine || /[:;]$/.test(para.lines[i - 1]!.text.trim()) ? "<br>" : " ");
    }
    parts.push(clean);
  }

  const bodyHtml = parts.join("") || escapeHtml(rawText).replace(/\n/g, "<br>");
  const marginBottom = lines.length === 1 ? "0.45em" : "0.75em";
  return {
    html: `<p style="margin: 0 0 ${marginBottom} 0; line-height: 1.65;">${bodyHtml}</p>`,
    text: rawText,
  };
}

/**
 * Reconstructs clean semantic HTML + plain text from bounding-box OCR pages.
 */
export function reconstructDocument(pages: PageLayout[]): ReconstructedResult {
  const stats: LayoutReconstructionStats = {
    headings: 0,
    paragraphs: 0,
    listItems: 0,
    tables: 0,
    multiColumnPages: 0,
  };

  if (pages.length === 0) {
    return { html: "", plainText: "", stats };
  }

  const pageHtmlChunks: string[] = [];
  const pageTextChunks: string[] = [];

  pages.forEach((page, pageIdx) => {
    const medianFont = estimatePageMedianFontSize(page);
    const { ordered, isMultiColumn } = orderBlocksByReadingFlow(
      page.blocks,
      page.width,
    );
    if (isMultiColumn) stats.multiColumnPages += 1;

    const blockHtmlParts: string[] = [];
    const blockTextParts: string[] = [];

    for (const block of ordered) {
      for (const para of block.paragraphs) {
        const rendered = renderParagraph(para, medianFont, stats);
        if (rendered.html) blockHtmlParts.push(rendered.html);
        if (rendered.text) blockTextParts.push(rendered.text);
      }
    }

    if (blockHtmlParts.length > 0) {
      const pagePrefix =
        pages.length > 1
          ? `<div style="font-size: 0.75em; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.6; margin: 0 0 0.75em 0;">Page ${pageIdx + 1}</div>`
          : "";
      pageHtmlChunks.push(
        `<div class="ocr-page" style="margin-bottom: 1.75em;">${pagePrefix}${blockHtmlParts.join("\n")}</div>`,
      );
      pageTextChunks.push(blockTextParts.join("\n\n"));
    }
  });

  const html = pageHtmlChunks.join(
    '<hr style="border: 0; border-top: 1px dashed rgba(148,163,184,0.35); margin: 1.5em 0;" />',
  );
  const plainText = pageTextChunks.join("\n\n---\n\n");

  return { html, plainText, stats };
}

/**
 * Fallback formatter for plain-text OCR engines when bounding-box layout is unavailable.
 */
export function reconstructPlainTextDocument(text: string): ReconstructedResult {
  const stats: LayoutReconstructionStats = {
    headings: 0,
    paragraphs: 0,
    listItems: 0,
    tables: 0,
    multiColumnPages: 0,
  };
  const trimmed = text.trim();
  if (!trimmed) {
    return { html: "<p>No text extracted.</p>", plainText: "", stats };
  }

  const blocks = trimmed.split(/\r?\n\s*\r?\n/);
  const htmlParts: string[] = [];

  for (const rawBlock of blocks) {
    const lines = rawBlock
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) continue;

    const list = classifyListLines(lines);
    if (list) {
      stats.listItems += list.items.length;
      const tag = list.ordered ? "ol" : "ul";
      htmlParts.push(
        `<${tag} style="margin: 0.5em 0 0.75em 1.4em;">${list.items
          .map((item) => `<li style="margin: 0.25em 0;">${escapeHtml(item)}</li>`)
          .join("")}</${tag}>`,
      );
      continue;
    }

    // Tab-separated or multi-space tabular block
    const tabRows = lines.map((l) =>
      l
        .split(/\t+|\s{3,}/)
        .map((c) => c.trim())
        .filter(Boolean),
    );
    const maxCols = Math.max(...tabRows.map((r) => r.length));
    if (
      lines.length >= 2 &&
      maxCols >= 2 &&
      maxCols <= 8 &&
      tabRows.filter((r) => r.length >= 2).length >= Math.ceil(lines.length * 0.6)
    ) {
      stats.tables += 1;
      const [head, ...body] = tabRows;
      htmlParts.push(
        `<table style="border-collapse: collapse; width: 100%; margin: 0.75em 0; font-size: 0.95em;"><thead><tr>${head!
          .map(
            (c) =>
              `<th style="border: 1px solid rgba(148,163,184,0.35); padding: 6px 10px; text-align: left; font-weight: 600;">${escapeHtml(c)}</th>`,
          )
          .join("")}</tr></thead><tbody>${body
          .map(
            (r) =>
              `<tr>${Array.from({ length: maxCols }, (_, i) => r[i] ?? "")
                .map(
                  (c) =>
                    `<td style="border: 1px solid rgba(148,163,184,0.3); padding: 6px 10px;">${escapeHtml(c)}</td>`,
                )
                .join("")}</tr>`,
          )
          .join("")}</tbody></table>`,
      );
      continue;
    }

    if (
      lines.length === 1 &&
      lines[0]!.trim().length <= 72 &&
      !/[.;!?]$/.test(lines[0]!.trim()) &&
      lines[0]!.trim() === lines[0]!.trim().toUpperCase() &&
      /[A-Z]/.test(lines[0]!.trim())
    ) {
      stats.headings += 1;
      htmlParts.push(
        `<h3 style="font-size: 1.15em; font-weight: 600; margin: 0.85em 0 0.35em; line-height: 1.35;">${escapeHtml(lines[0]!.trim())}</h3>`,
      );
      continue;
    }

    stats.paragraphs += 1;
    htmlParts.push(
      `<p style="margin: 0 0 0.7em 0; line-height: 1.65;">${lines
        .map((l) => escapeHtml(l.trim()))
        .join("<br>")}</p>`,
    );
  }

  return {
    html: htmlParts.join("\n"),
    plainText: trimmed,
    stats,
  };
}

/**
 * Converts OCR.Space `ParsedResults[0]` (including `TextOverlay.Lines` bounding boxes
 * when available) into structured HTML via `reconstructDocument`.
 */
export function ocrSpaceOverlayToResult(
  parsedResult: OcrParsedResult,
): ReconstructedResult {
  const overlayLines = parsedResult.TextOverlay?.Lines;
  if (!overlayLines || overlayLines.length === 0) {
    return reconstructPlainTextDocument(parsedResult.ParsedText ?? "");
  }

  const lineItems: LineItem[] = [];
  let maxWidth = 0;
  let maxHeight = 0;

  for (const rawLine of overlayLines) {
    const words: WordItem[] = (rawLine.Words ?? []).map((w) => {
      const x1 = w.Left + w.Width;
      const y1 = w.Top + w.Height;
      if (x1 > maxWidth) maxWidth = x1;
      if (y1 > maxHeight) maxHeight = y1;
      return {
        text: w.WordText,
        confidence: 90,
        bbox: { x0: w.Left, y0: w.Top, x1, y1 },
      };
    });

    const text =
      rawLine.LineText?.trim() || words.map((w) => w.text).join(" ").trim();
    if (!text) continue;

    const minX =
      words.length > 0 ? Math.min(...words.map((w) => w.bbox.x0)) : 0;
    const maxX =
      words.length > 0 ? Math.max(...words.map((w) => w.bbox.x1)) : 600;
    const top =
      rawLine.MinTop ??
      (words.length > 0 ? Math.min(...words.map((w) => w.bbox.y0)) : 0);
    const height =
      rawLine.MaxHeight && rawLine.MaxHeight > 0
        ? rawLine.MaxHeight
        : words.length > 0
          ? Math.max(...words.map((w) => w.bbox.y1 - w.bbox.y0))
          : 16;

    lineItems.push({
      text,
      words,
      bbox: { x0: minX, y0: top, x1: maxX, y1: top + height },
      baselineY: top + height,
      fontSize: height,
    });
  }

  if (lineItems.length === 0) {
    return reconstructPlainTextDocument(parsedResult.ParsedText ?? "");
  }

  const medianFont = median(lineItems.map((l) => l.fontSize)) || 14;
  lineItems.sort((a, b) => a.bbox.y0 - b.bbox.y0);

  // Group vertically adjacent lines with compatible font sizes into paragraphs
  const paragraphs: ParagraphItem[] = [];
  let currentLines: LineItem[] = [];

  for (const line of lineItems) {
    const prev = currentLines[currentLines.length - 1];
    if (!prev) {
      currentLines.push(line);
      continue;
    }

    const verticalGap = line.bbox.y0 - prev.bbox.y1;
    const fontRatio =
      Math.max(line.fontSize, prev.fontSize) /
      Math.max(1, Math.min(line.fontSize, prev.fontSize));
    const startsBullet = BULLET_REGEX.test(line.text) || NUMBERED_REGEX.test(line.text);
    const prevBullet = BULLET_REGEX.test(prev.text) || NUMBERED_REGEX.test(prev.text);

    if (
      verticalGap > medianFont * 1.15 ||
      fontRatio > 1.32 ||
      (startsBullet !== prevBullet)
    ) {
      paragraphs.push(buildParagraphFromLines(currentLines));
      currentLines = [line];
    } else {
      currentLines.push(line);
    }
  }
  if (currentLines.length > 0) {
    paragraphs.push(buildParagraphFromLines(currentLines));
  }

  const pageLayout: PageLayout = {
    width: Math.max(800, maxWidth),
    height: Math.max(1000, maxHeight),
    blocks: [
      {
        blockType: "TEXT",
        bbox: {
          x0: 0,
          y0: 0,
          x1: Math.max(800, maxWidth),
          y1: Math.max(1000, maxHeight),
        },
        paragraphs,
      },
    ],
  };

  return reconstructDocument([pageLayout]);
}

function buildParagraphFromLines(lines: LineItem[]): ParagraphItem {
  return {
    lines,
    text: lines.map((l) => l.text).join("\n"),
    bbox: {
      x0: Math.min(...lines.map((l) => l.bbox.x0)),
      y0: Math.min(...lines.map((l) => l.bbox.y0)),
      x1: Math.max(...lines.map((l) => l.bbox.x1)),
      y1: Math.max(...lines.map((l) => l.bbox.y1)),
    },
  };
}
