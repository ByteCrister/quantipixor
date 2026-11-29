import { sanitizeOcrHtml } from "./sanitizeOcrHtml";
import type * as DocxModule from "docx";

type DocxTypes = typeof DocxModule;
type DocxBlockElement = DocxModule.Paragraph | DocxModule.Table;

function buildTextRunsFromNode(
  node: Node,
  docx: DocxTypes,
  formatting: {
    bold?: boolean;
    italics?: boolean;
    underline?: boolean;
    code?: boolean;
  } = {},
): DocxModule.TextRun[] {
  const { TextRun } = docx;
  const runs: DocxModule.TextRun[] = [];

  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? "";
    if (text.length > 0) {
      runs.push(
        new TextRun({
          text,
          bold: formatting.bold,
          italics: formatting.italics,
          underline: formatting.underline ? {} : undefined,
          font: formatting.code ? "Consolas" : undefined,
        }),
      );
    }
    return runs;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return runs;

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === "br") {
    runs.push(new TextRun({ text: "", break: 1 }));
    return runs;
  }

  const nextFormat = {
    bold: formatting.bold || tag === "strong" || tag === "b",
    italics: formatting.italics || tag === "em" || tag === "i",
    underline: formatting.underline || tag === "u",
    code: formatting.code || tag === "code",
  };

  for (const child of Array.from(el.childNodes)) {
    runs.push(...buildTextRunsFromNode(child, docx, nextFormat));
  }
  return runs;
}

function buildTableFromElement(
  tableEl: HTMLTableElement,
  docx: DocxTypes,
): DocxModule.Table {
  const {
    Table,
    TableRow,
    TableCell,
    Paragraph,
    TextRun,
    WidthType,
    BorderStyle,
  } = docx;

  const htmlRows = Array.from(tableEl.querySelectorAll("tr"));
  const docxRows = htmlRows.map((tr) => {
    const cells = Array.from(tr.querySelectorAll("th, td"));
    const docxCells = cells.map((cell) => {
      const isHeader = cell.tagName.toLowerCase() === "th";
      const runs = buildTextRunsFromNode(cell, docx, { bold: isHeader });
      return new TableCell({
        children: [
          new Paragraph({
            children:
              runs.length > 0 ? runs : [new TextRun({ text: cell.textContent ?? "" })],
          }),
        ],
        borders: {
          top: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
          bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
          left: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
          right: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
        },
      });
    });
    return new TableRow({ children: docxCells });
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: docxRows,
  });
}

function walkElementChildren(
  container: Element,
  docx: DocxTypes,
  blocks: DocxBlockElement[],
): void {
  const { Paragraph, TextRun, HeadingLevel, BorderStyle } = docx;

  for (const el of Array.from(container.children)) {
    const tag = el.tagName.toLowerCase();

    if (tag === "div" || tag === "section" || tag === "article") {
      const isPage = el.classList.contains("ocr-page");
      if (isPage && blocks.length > 0) {
        blocks.push(new Paragraph({ pageBreakBefore: true, children: [] }));
      }
      walkElementChildren(el, docx, blocks);
      continue;
    }

    if (tag === "h1" || tag === "h2" || tag === "h3" || tag === "h4") {
      const levelMap: Record<string, (typeof HeadingLevel)[keyof typeof HeadingLevel]> = {
        h1: HeadingLevel.HEADING_1,
        h2: HeadingLevel.HEADING_2,
        h3: HeadingLevel.HEADING_3,
        h4: HeadingLevel.HEADING_4,
      };
      const text = (el.textContent ?? "").trim();
      if (text) {
        blocks.push(
          new Paragraph({
            heading: levelMap[tag],
            spacing: { before: 200, after: 100 },
            children: [new TextRun({ text, bold: true })],
          }),
        );
      }
      continue;
    }

    if (tag === "ul" || tag === "ol") {
      const isOrdered = tag === "ol";
      const items = Array.from(el.children).filter(
        (c) => c.tagName.toLowerCase() === "li",
      );
      items.forEach((li, index) => {
        const prefix = isOrdered ? `${index + 1}. ` : "• ";
        const runs = buildTextRunsFromNode(li, docx);
        blocks.push(
          new Paragraph({
            indent: { left: 360 },
            spacing: { after: 80 },
            children: [new TextRun({ text: prefix, bold: isOrdered }), ...runs],
          }),
        );
      });
      continue;
    }

    if (tag === "table") {
      blocks.push(buildTableFromElement(el as HTMLTableElement, docx));
      continue;
    }

    if (tag === "blockquote") {
      const runs = buildTextRunsFromNode(el, docx, { italics: true });
      blocks.push(
        new Paragraph({
          indent: { left: 420 },
          spacing: { before: 120, after: 120 },
          children: runs,
        }),
      );
      continue;
    }

    if (tag === "pre" || tag === "code") {
      const lines = (el.textContent ?? "").split(/\r?\n/);
      const codeRuns: DocxModule.TextRun[] = [];
      lines.forEach((line, i) => {
        if (i > 0) codeRuns.push(new TextRun({ text: "", break: 1 }));
        codeRuns.push(new TextRun({ text: line, font: "Consolas", size: 20 }));
      });
      blocks.push(
        new Paragraph({
          spacing: { before: 120, after: 120 },
          children: codeRuns,
        }),
      );
      continue;
    }

    if (tag === "hr") {
      blocks.push(
        new Paragraph({
          border: {
            bottom: { style: BorderStyle.SINGLE, size: 6, color: "CBD5E1" },
          },
          spacing: { before: 120, after: 120 },
          children: [],
        }),
      );
      continue;
    }

    // Default block (`p`, unknown wrapper with text)
    const runs = buildTextRunsFromNode(el, docx);
    if (runs.length > 0) {
      blocks.push(
        new Paragraph({
          spacing: { after: 140 },
          children: runs,
        }),
      );
    }
  }
}

/**
 * Generates a structured `.docx` Word document from extracted OCR HTML.
 * Dynamically imports `docx` so it never inflates initial route bundles.
 */
export async function generateDocxBlob(htmlContent: string): Promise<Blob> {
  const docx = await import("docx");
  const { Document, Packer, Paragraph, TextRun } = docx;

  const cleanHtml = sanitizeOcrHtml(htmlContent);
  const parser = new DOMParser();
  const parsed = parser.parseFromString(cleanHtml, "text/html");

  const blocks: DocxBlockElement[] = [];
  walkElementChildren(parsed.body, docx, blocks);

  if (blocks.length === 0) {
    const fallbackText = parsed.body.textContent?.trim() ?? "No extracted text.";
    blocks.push(
      new Paragraph({
        children: [new TextRun({ text: fallbackText })],
      }),
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: blocks,
      },
    ],
  });

  return Packer.toBlob(doc);
}
