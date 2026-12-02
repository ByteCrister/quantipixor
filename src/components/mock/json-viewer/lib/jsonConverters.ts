import type { JsonObject, JsonValue } from "./types";

export type CsvDelimiter = "," | ";" | "\t";

export interface CsvExportResult {
  csv: string;
  rowCount: number;
  columnCount: number;
}

function escapeCsvCell(raw: string, delimiter: CsvDelimiter): string {
  const mustQuote =
    raw.includes('"') ||
    raw.includes("\n") ||
    raw.includes("\r") ||
    raw.includes(delimiter);
  if (!mustQuote) return raw;
  return `"${raw.replace(/"/g, '""')}"`;
}

function flattenObject(
  obj: JsonObject,
  maxDepth = 16,
): Record<string, string> {
  const out: Record<string, string> = {};
  const stack: Array<{ prefix: string; value: JsonObject; depth: number }> = [
    { prefix: "", value: obj, depth: 0 },
  ];

  while (stack.length > 0) {
    const { prefix, value, depth } = stack.pop()!;
    for (const [key, child] of Object.entries(value)) {
      const col = prefix ? `${prefix}.${key}` : key;
      if (child === null) {
        out[col] = "";
      } else if (Array.isArray(child)) {
        out[col] = JSON.stringify(child);
      } else if (typeof child === "object") {
        const nestedKeys = Object.keys(child);
        if (nestedKeys.length === 0) {
          out[col] = "{}";
        } else if (depth >= maxDepth) {
          out[col] = JSON.stringify(child);
        } else {
          stack.push({ prefix: col, value: child as JsonObject, depth: depth + 1 });
        }
      } else {
        out[col] = String(child);
      }
    }
  }
  return out;
}

/**
 * Converts JSON values (arrays of objects, single objects, or primitives) into RFC 4180 CSV.
 */
export function jsonToCsv(
  data: JsonValue,
  delimiter: CsvDelimiter = ",",
): CsvExportResult {
  const records: Array<Record<string, string>> = [];

  if (Array.isArray(data)) {
    if (data.length === 0) {
      return { csv: "", rowCount: 0, columnCount: 0 };
    }
    for (const item of data) {
      if (item !== null && typeof item === "object" && !Array.isArray(item)) {
        records.push(flattenObject(item as JsonObject));
      } else if (Array.isArray(item)) {
        const row: Record<string, string> = {};
        item.forEach((cell, idx) => {
          row[`col_${idx}`] =
            cell === null
              ? ""
              : typeof cell === "object"
                ? JSON.stringify(cell)
                : String(cell);
        });
        records.push(row);
      } else {
        records.push({ value: item === null ? "" : String(item) });
      }
    }
  } else if (data !== null && typeof data === "object") {
    records.push(flattenObject(data as JsonObject));
  } else {
    records.push({ value: data === null ? "" : String(data) });
  }

  const columnSet = new Set<string>();
  for (const rec of records) {
    for (const key of Object.keys(rec)) {
      columnSet.add(key);
    }
  }
  const columns = Array.from(columnSet);
  if (columns.length === 0) {
    return { csv: "", rowCount: records.length, columnCount: 0 };
  }

  const lines: string[] = [
    columns.map((c) => escapeCsvCell(c, delimiter)).join(delimiter),
  ];

  for (const rec of records) {
    lines.push(
      columns.map((c) => escapeCsvCell(rec[c] ?? "", delimiter)).join(delimiter),
    );
  }

  return {
    csv: lines.join("\r\n"),
    rowCount: records.length,
    columnCount: columns.length,
  };
}

function escapeXmlText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function sanitizeXmlTag(name: string): string {
  let clean = name.replace(/[^A-Za-z0-9_.-]/g, "_");
  if (!clean || !/^[A-Za-z_]/.test(clean)) {
    clean = `n_${clean}`;
  }
  return clean;
}

/**
 * Converts any JSON document into well-formed, indented XML.
 */
export function jsonToXml(
  data: JsonValue,
  rootName = "root",
  indentUnit = "  ",
): string {
  const safeRoot = sanitizeXmlTag(rootName || "root");
  const lines: string[] = ['<?xml version="1.0" encoding="UTF-8"?>'];

  type XmlTask =
    | { kind: "open"; tag: string; value: JsonValue; depth: number }
    | { kind: "close"; tag: string; depth: number };

  const stack: XmlTask[] = [{ kind: "open", tag: safeRoot, value: data, depth: 0 }];

  while (stack.length > 0) {
    const task = stack.pop()!;
    const pad = indentUnit.repeat(task.depth);

    if (task.kind === "close") {
      lines.push(`${pad}</${task.tag}>`);
      continue;
    }

    const { tag, value, depth } = task;

    if (value === null) {
      lines.push(`${pad}<${tag} nil="true" />`);
      continue;
    }

    if (typeof value !== "object") {
      lines.push(`${pad}<${tag}>${escapeXmlText(String(value))}</${tag}>`);
      continue;
    }

    if (Array.isArray(value)) {
      if (value.length === 0) {
        lines.push(`${pad}<${tag} />`);
        continue;
      }
      lines.push(`${pad}<${tag}>`);
      stack.push({ kind: "close", tag, depth });
      for (let i = value.length - 1; i >= 0; i--) {
        stack.push({
          kind: "open",
          tag: "item",
          value: value[i]!,
          depth: depth + 1,
        });
      }
      continue;
    }

    const entries = Object.entries(value as JsonObject);
    if (entries.length === 0) {
      lines.push(`${pad}<${tag} />`);
      continue;
    }

    lines.push(`${pad}<${tag}>`);
    stack.push({ kind: "close", tag, depth });
    for (let i = entries.length - 1; i >= 0; i--) {
      const [k, v] = entries[i]!;
      stack.push({
        kind: "open",
        tag: sanitizeXmlTag(k),
        value: v,
        depth: depth + 1,
      });
    }
  }

  return lines.join("\n");
}
