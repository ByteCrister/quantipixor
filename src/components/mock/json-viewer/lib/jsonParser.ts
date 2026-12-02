import { appendJsonPath } from "./jsonPath";
import type {
  DuplicateKeyWarning,
  IndentOption,
  JsonArray,
  JsonNodeType,
  JsonObject,
  JsonStatistics,
  JsonSyntaxErrorInfo,
  JsonValue,
  ParsedDocumentState,
  SortOrder,
} from "./types";

const MAX_DUPLICATE_SCAN_CHARS = 4 * 1024 * 1024; // 4 MB safety guard for char-by-char duplicate key tracking

export function getJsonType(value: JsonValue): JsonNodeType {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  switch (typeof value) {
    case "string":
      return "string";
    case "number":
      return "number";
    case "boolean":
      return "boolean";
    default:
      return "object";
  }
}

export function getIndentUnit(indent: IndentOption): string {
  if (indent === "4") return "    ";
  if (indent === "tab") return "\t";
  return "  ";
}

/**
 * Converts a 0-based string character offset into 1-based line, 1-based column,
 * and a single-line snippet for error display.
 */
export function offsetToLineColumn(
  raw: string,
  offset: number,
): { line: number; column: number; snippet: string; pointerColumn: number } {
  const clamped = Math.max(0, Math.min(offset, raw.length));
  let line = 1;
  let lineStart = 0;

  for (let i = 0; i < clamped; i++) {
    const ch = raw.charCodeAt(i);
    if (ch === 10) {
      line++;
      lineStart = i + 1;
    } else if (ch === 13) {
      if (raw.charCodeAt(i + 1) === 10) i++;
      line++;
      lineStart = i + 1;
    }
  }

  let lineEnd = raw.length;
  for (let i = lineStart; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    if (ch === 10 || ch === 13) {
      lineEnd = i;
      break;
    }
  }

  const column = clamped - lineStart + 1;
  const fullLine = raw.slice(lineStart, lineEnd);
  const maxSnippetWidth = 96;

  if (fullLine.length <= maxSnippetWidth) {
    return {
      line,
      column,
      snippet: fullLine,
      pointerColumn: Math.max(1, column),
    };
  }

  const half = Math.floor(maxSnippetWidth / 2);
  const start = Math.max(0, column - 1 - half);
  const end = Math.min(fullLine.length, start + maxSnippetWidth);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < fullLine.length ? "…" : "";
  return {
    line,
    column,
    snippet: `${prefix}${fullLine.slice(start, end)}${suffix}`,
    pointerColumn: column - start + prefix.length,
  };
}

function countLines(raw: string): number {
  if (!raw.length) return 0;
  let lines = 1;
  for (let i = 0; i < raw.length; i++) {
    if (raw.charCodeAt(i) === 10) lines++;
  }
  return lines;
}

function getUtf8ByteLength(raw: string): number {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(raw).byteLength;
  }
  return raw.length;
}

/**
 * Deterministic single-pass iterative JSON diagnostic scanner.
 * Finds exact error offset across all JS engines (V8, SpiderMonkey, JavaScriptCore)
 * and extracts line/column + contextual error message.
 */
export function locateJsonSyntaxError(
  raw: string,
  nativeMessage?: string,
): JsonSyntaxErrorInfo {
  const len = raw.length;
  let pos = 0;

  const skipWs = () => {
    while (pos < len) {
      const c = raw.charCodeAt(pos);
      if (c === 32 || c === 9 || c === 10 || c === 13) {
        pos++;
      } else {
        break;
      }
    }
  };

  const makeErr = (offset: number, msg: string): JsonSyntaxErrorInfo => {
    const loc = offsetToLineColumn(raw, offset);
    return {
      message: msg,
      line: loc.line,
      column: loc.column,
      offset,
      snippet: loc.snippet,
      pointerColumn: loc.pointerColumn,
    };
  };

  const readString = (): string | null => {
    const start = pos;
    pos++; // skip opening "
    while (pos < len) {
      const c = raw.charCodeAt(pos);
      if (c === 34) {
        pos++;
        return raw.slice(start + 1, pos - 1);
      }
      if (c < 0x20) {
        throw makeErr(pos, "Unescaped control character in string");
      }
      if (c === 92) {
        pos++;
        if (pos >= len) {
          throw makeErr(start, "Unterminated escape sequence in string");
        }
        const esc = raw.charCodeAt(pos);
        if (
          esc === 34 ||
          esc === 92 ||
          esc === 47 ||
          esc === 98 ||
          esc === 102 ||
          esc === 110 ||
          esc === 114 ||
          esc === 116
        ) {
          pos++;
        } else if (esc === 117) {
          pos++;
          for (let k = 0; k < 4; k++) {
            if (pos >= len) {
              throw makeErr(pos, "Incomplete Unicode escape sequence");
            }
            const hex = raw.charCodeAt(pos);
            const isHex =
              (hex >= 48 && hex <= 57) ||
              (hex >= 65 && hex <= 70) ||
              (hex >= 97 && hex <= 102);
            if (!isHex) {
              throw makeErr(pos, "Invalid hexadecimal digit in Unicode escape");
            }
            pos++;
          }
        } else {
          throw makeErr(pos - 1, `Invalid escape sequence "\\${raw[pos]}"`);
        }
        continue;
      }
      pos++;
    }
    throw makeErr(start, "Unterminated string literal (missing closing quote)");
  };

  const readNumber = () => {
    const start = pos;
    if (raw.charCodeAt(pos) === 45) pos++;
    if (pos >= len) throw makeErr(start, "Unexpected end after minus sign");
    const first = raw.charCodeAt(pos);
    if (first === 48) {
      pos++;
      if (pos < len && raw.charCodeAt(pos) >= 48 && raw.charCodeAt(pos) <= 57) {
        throw makeErr(pos, "Leading zeros are not permitted in JSON numbers");
      }
    } else if (first >= 49 && first <= 57) {
      while (pos < len && raw.charCodeAt(pos) >= 48 && raw.charCodeAt(pos) <= 57) {
        pos++;
      }
    } else {
      throw makeErr(pos, "Invalid number literal");
    }

    if (pos < len && raw.charCodeAt(pos) === 46) {
      pos++;
      if (pos >= len || raw.charCodeAt(pos) < 48 || raw.charCodeAt(pos) > 57) {
        throw makeErr(pos, "Expected digit after decimal point in number");
      }
      while (pos < len && raw.charCodeAt(pos) >= 48 && raw.charCodeAt(pos) <= 57) {
        pos++;
      }
    }

    if (pos < len && (raw.charCodeAt(pos) === 101 || raw.charCodeAt(pos) === 69)) {
      pos++;
      if (pos < len && (raw.charCodeAt(pos) === 43 || raw.charCodeAt(pos) === 45)) {
        pos++;
      }
      if (pos >= len || raw.charCodeAt(pos) < 48 || raw.charCodeAt(pos) > 57) {
        throw makeErr(pos, "Expected exponent digits in number");
      }
      while (pos < len && raw.charCodeAt(pos) >= 48 && raw.charCodeAt(pos) <= 57) {
        pos++;
      }
    }
  };

  type Frame =
    | { kind: "object"; state: "key_or_close" | "key" | "colon" | "after_value" }
    | { kind: "array"; state: "value_or_close" | "value" | "after_value" };

  try {
    const stack: Frame[] = [];
    let expectingRootValue = true;

    while (true) {
      skipWs();

      if (expectingRootValue) {
        if (pos >= len) {
          throw makeErr(pos, "Unexpected end of JSON input");
        }
        const c = raw.charCodeAt(pos);
        if (c === 123) {
          // {
          pos++;
          stack.push({ kind: "object", state: "key_or_close" });
          expectingRootValue = false;
          continue;
        }
        if (c === 91) {
          // [
          pos++;
          stack.push({ kind: "array", state: "value_or_close" });
          expectingRootValue = false;
          continue;
        }
        if (c === 34) {
          readString();
          expectingRootValue = false;
        } else if (c === 45 || (c >= 48 && c <= 57)) {
          readNumber();
          expectingRootValue = false;
        } else if (raw.startsWith("true", pos)) {
          pos += 4;
          expectingRootValue = false;
        } else if (raw.startsWith("false", pos)) {
          pos += 5;
          expectingRootValue = false;
        } else if (raw.startsWith("null", pos)) {
          pos += 4;
          expectingRootValue = false;
        } else if (c === 47 && (raw[pos + 1] === "/" || raw[pos + 1] === "*")) {
          throw makeErr(pos, "Comments are not allowed in standard JSON");
        } else if (c === 39) {
          throw makeErr(pos, "Single quotes are invalid in JSON — use double quotes");
        } else {
          throw makeErr(pos, `Unexpected token "${raw[pos]}"`);
        }

        if (stack.length === 0) {
          break;
        }
        continue;
      }

      if (stack.length === 0) break;
      const top = stack[stack.length - 1]!;

      if (top.kind === "object") {
        if (top.state === "key_or_close" || top.state === "key") {
          if (pos >= len) {
            throw makeErr(pos, "Unexpected end of input inside object (expected '}')");
          }
          const c = raw.charCodeAt(pos);
          if (c === 125) {
            if (top.state === "key") {
              throw makeErr(pos, "Trailing comma in object is not allowed in JSON");
            }
            pos++;
            stack.pop();
            if (stack.length === 0) break;
            const parent = stack[stack.length - 1]!;
            parent.state = "after_value";
            continue;
          }
          if (c === 34) {
            readString();
            top.state = "colon";
            continue;
          }
          if (c === 39) {
            throw makeErr(pos, "Object keys must use double quotes, not single quotes");
          }
          throw makeErr(
            pos,
            `Expected double-quoted property name, found "${raw[pos]}"`,
          );
        }

        if (top.state === "colon") {
          if (pos >= len) {
            throw makeErr(pos, "Unexpected end of input (expected ':' after property key)");
          }
          if (raw.charCodeAt(pos) !== 58) {
            throw makeErr(pos, `Expected ':' after property key, found "${raw[pos]}"`);
          }
          pos++;
          top.state = "after_value";
          expectingRootValue = true;
          continue;
        }

        // after_value
        if (pos >= len) {
          throw makeErr(pos, "Unexpected end of input inside object (expected ',' or '}')");
        }
        const c = raw.charCodeAt(pos);
        if (c === 44) {
          pos++;
          top.state = "key";
          continue;
        }
        if (c === 125) {
          pos++;
          stack.pop();
          if (stack.length === 0) break;
          const parent = stack[stack.length - 1]!;
          parent.state = "after_value";
          continue;
        }
        throw makeErr(pos, `Expected ',' or '}' in object, found "${raw[pos]}"`);
      }

      // Array frame
      if (top.state === "value_or_close" || top.state === "value") {
        if (pos >= len) {
          throw makeErr(pos, "Unexpected end of input inside array (expected ']')");
        }
        const c = raw.charCodeAt(pos);
        if (c === 93) {
          if (top.state === "value") {
            throw makeErr(pos, "Trailing comma in array is not allowed in JSON");
          }
          pos++;
          stack.pop();
          if (stack.length === 0) break;
          const parent = stack[stack.length - 1]!;
          parent.state = "after_value";
          continue;
        }
        top.state = "after_value";
        expectingRootValue = true;
        continue;
      }

      // Array after_value
      if (pos >= len) {
        throw makeErr(pos, "Unexpected end of input inside array (expected ',' or ']')");
      }
      const c = raw.charCodeAt(pos);
      if (c === 44) {
        pos++;
        top.state = "value";
        continue;
      }
      if (c === 93) {
        pos++;
        stack.pop();
        if (stack.length === 0) break;
        const parent = stack[stack.length - 1]!;
        parent.state = "after_value";
        continue;
      }
      throw makeErr(pos, `Expected ',' or ']' in array, found "${raw[pos]}"`);
    }

    skipWs();
    if (pos < len) {
      throw makeErr(pos, `Unexpected trailing token "${raw[pos]}" after root value`);
    }
  } catch (err) {
    if (err && typeof err === "object" && "line" in err && "column" in err) {
      return err as JsonSyntaxErrorInfo;
    }
  }

  // Fallback: try parsing position number from native SyntaxError
  if (nativeMessage) {
    const posMatch = /position\s+(\d+)/i.exec(nativeMessage);
    if (posMatch) {
      const offset = Number(posMatch[1]);
      if (Number.isFinite(offset)) {
        return makeErr(offset, nativeMessage);
      }
    }
  }

  return makeErr(0, nativeMessage || "Invalid JSON syntax");
}

/**
 * Iterative token scanner that detects duplicate keys within any JSON object,
 * reporting exact JSONPath, line, and column.
 */
export function findDuplicateKeys(raw: string): DuplicateKeyWarning[] {
  if (raw.length > MAX_DUPLICATE_SCAN_CHARS) return [];

  const warnings: DuplicateKeyWarning[] = [];
  const len = raw.length;
  let pos = 0;

  const skipWs = () => {
    while (pos < len) {
      const c = raw.charCodeAt(pos);
      if (c === 32 || c === 9 || c === 10 || c === 13) pos++;
      else break;
    }
  };

  const readJsonString = (): string => {
    const start = pos;
    pos++; // skip opening "
    let hasEscape = false;
    while (pos < len) {
      const c = raw.charCodeAt(pos);
      if (c === 34) {
        const slice = raw.slice(start, pos + 1);
        pos++;
        if (!hasEscape) return slice.slice(1, -1);
        try {
          return JSON.parse(slice) as string;
        } catch {
          return slice.slice(1, -1);
        }
      }
      if (c === 92) {
        hasEscape = true;
        pos += 2;
        continue;
      }
      pos++;
    }
    return raw.slice(start + 1);
  };

  type ScanFrame =
    | {
        kind: "object";
        keys: Set<string>;
        expect: "key_or_close" | "colon" | "value" | "comma_or_close";
        path: string;
      }
    | {
        kind: "array";
        index: number;
        expect: "value_or_close" | "comma_or_close";
        path: string;
      };

  const stack: ScanFrame[] = [];
  let pendingPath = "$";
  let expectValue = true;

  while (pos < len) {
    skipWs();
    if (pos >= len) break;

    if (expectValue) {
      const c = raw.charCodeAt(pos);
      if (c === 123) {
        pos++;
        stack.push({
          kind: "object",
          keys: new Set(),
          expect: "key_or_close",
          path: pendingPath,
        });
        expectValue = false;
        continue;
      }
      if (c === 91) {
        pos++;
        stack.push({
          kind: "array",
          index: 0,
          expect: "value_or_close",
          path: pendingPath,
        });
        expectValue = false;
        continue;
      }
      if (c === 34) {
        readJsonString();
      } else {
        while (pos < len) {
          const ch = raw.charCodeAt(pos);
          if (
            ch === 44 ||
            ch === 125 ||
            ch === 93 ||
            ch === 32 ||
            ch === 9 ||
            ch === 10 ||
            ch === 13
          ) {
            break;
          }
          pos++;
        }
      }
      expectValue = false;
      if (stack.length === 0) break;
      stack[stack.length - 1]!.expect = "comma_or_close";
      continue;
    }

    if (stack.length === 0) break;
    const top = stack[stack.length - 1]!;

    if (top.kind === "object") {
      if (top.expect === "key_or_close") {
        if (raw.charCodeAt(pos) === 125) {
          pos++;
          stack.pop();
          if (stack.length === 0) break;
          stack[stack.length - 1]!.expect = "comma_or_close";
          continue;
        }
        const keyOffset = pos;
        const key = readJsonString();
        const childPath = appendJsonPath(top.path, key);
        if (top.keys.has(key)) {
          const loc = offsetToLineColumn(raw, keyOffset);
          warnings.push({
            path: childPath,
            key,
            line: loc.line,
            column: loc.column,
          });
        } else {
          top.keys.add(key);
        }
        pendingPath = childPath;
        top.expect = "colon";
        continue;
      }

      if (top.expect === "colon") {
        if (raw.charCodeAt(pos) === 58) pos++;
        top.expect = "value";
        expectValue = true;
        continue;
      }

      // comma_or_close
      const c = raw.charCodeAt(pos);
      if (c === 44) {
        pos++;
        top.expect = "key_or_close";
        continue;
      }
      if (c === 125) {
        pos++;
        stack.pop();
        if (stack.length === 0) break;
        stack[stack.length - 1]!.expect = "comma_or_close";
        continue;
      }
      break;
    }

    // array frame
    if (top.expect === "value_or_close") {
      if (raw.charCodeAt(pos) === 93) {
        pos++;
        stack.pop();
        if (stack.length === 0) break;
        stack[stack.length - 1]!.expect = "comma_or_close";
        continue;
      }
      pendingPath = `${top.path}[${top.index}]`;
      top.index++;
      top.expect = "comma_or_close";
      expectValue = true;
      continue;
    }

    const c = raw.charCodeAt(pos);
    if (c === 44) {
      pos++;
      pendingPath = `${top.path}[${top.index}]`;
      top.index++;
      expectValue = true;
      continue;
    }
    if (c === 93) {
      pos++;
      stack.pop();
      if (stack.length === 0) break;
      stack[stack.length - 1]!.expect = "comma_or_close";
      continue;
    }
    break;
  }

  return warnings;
}

/**
 * Iterative (non-recursive) statistics calculator for arbitrarily deep JSON.
 */
export function computeJsonStatistics(
  data: JsonValue,
  raw: string,
  duplicateKeys = 0,
): JsonStatistics {
  let objects = 0;
  let arrays = 0;
  let properties = 0;
  let strings = 0;
  let numbers = 0;
  let booleans = 0;
  let nulls = 0;
  let maxDepth = 0;

  const stack: Array<{ value: JsonValue; depth: number }> = [
    { value: data, depth: 0 },
  ];

  while (stack.length > 0) {
    const current = stack.pop()!;
    const { value, depth } = current;
    if (depth > maxDepth) maxDepth = depth;

    if (value === null) {
      nulls++;
    } else if (Array.isArray(value)) {
      arrays++;
      for (let i = value.length - 1; i >= 0; i--) {
        stack.push({ value: value[i]!, depth: depth + 1 });
      }
    } else if (typeof value === "object") {
      objects++;
      const keys = Object.keys(value);
      properties += keys.length;
      for (let i = keys.length - 1; i >= 0; i--) {
        const k = keys[i]!;
        stack.push({ value: (value as JsonObject)[k]!, depth: depth + 1 });
      }
    } else if (typeof value === "string") {
      strings++;
    } else if (typeof value === "number") {
      numbers++;
    } else if (typeof value === "boolean") {
      booleans++;
    }
  }

  const primitives = strings + numbers + booleans + nulls;
  return {
    objects,
    arrays,
    properties,
    primitives,
    strings,
    numbers,
    booleans,
    nulls,
    totalValues: objects + arrays + primitives,
    maxDepth,
    characters: raw.length,
    lines: countLines(raw),
    bytes: getUtf8ByteLength(raw),
    duplicateKeys,
  };
}

/**
 * Non-destructive key sorting across nested objects (iterative, stack-safe).
 */
export function sortJsonKeys(
  value: JsonValue,
  order: "asc" | "desc",
): JsonValue {
  if (value === null || typeof value !== "object") return value;

  const cloneRoot: JsonValue = Array.isArray(value)
    ? new Array<JsonValue>(value.length)
    : {};

  interface CloneTask {
    source: JsonObject | JsonArray;
    target: JsonObject | JsonArray;
  }

  const stack: CloneTask[] = [
    { source: value as JsonObject | JsonArray, target: cloneRoot as JsonObject | JsonArray },
  ];

  while (stack.length > 0) {
    const { source, target } = stack.pop()!;
    if (Array.isArray(source) && Array.isArray(target)) {
      for (let i = 0; i < source.length; i++) {
        const item = source[i]!;
        if (item !== null && typeof item === "object") {
          const childTarget: JsonObject | JsonArray = Array.isArray(item)
            ? new Array<JsonValue>(item.length)
            : {};
          target[i] = childTarget;
          stack.push({ source: item as JsonObject | JsonArray, target: childTarget });
        } else {
          target[i] = item;
        }
      }
    } else if (!Array.isArray(source) && !Array.isArray(target)) {
      const keys = Object.keys(source).sort((a, b) =>
        order === "asc" ? a.localeCompare(b) : b.localeCompare(a),
      );
      for (const key of keys) {
        const child = source[key]!;
        if (child !== null && typeof child === "object") {
          const childTarget: JsonObject | JsonArray = Array.isArray(child)
            ? new Array<JsonValue>(child.length)
            : {};
          target[key] = childTarget;
          stack.push({ source: child as JsonObject | JsonArray, target: childTarget });
        } else {
          target[key] = child;
        }
      }
    }
  }

  return cloneRoot;
}

export function formatJsonString(
  data: JsonValue,
  indent: IndentOption,
  sortOrder: SortOrder = "none",
): string {
  const prepared =
    sortOrder === "none" ? data : sortJsonKeys(data, sortOrder);
  return JSON.stringify(prepared, null, getIndentUnit(indent));
}

export function minifyJsonString(
  data: JsonValue,
  sortOrder: SortOrder = "none",
): string {
  const prepared =
    sortOrder === "none" ? data : sortJsonKeys(data, sortOrder);
  return JSON.stringify(prepared);
}

/**
 * Parses, validates, inspects duplicate keys, and computes statistics.
 */
export function parseAndInspectJson(raw: string): ParsedDocumentState {
  if (!raw.trim()) {
    return {
      status: "empty",
      data: undefined,
      error: null,
      duplicateWarnings: [],
      stats: null,
      parseTimeMs: 0,
    };
  }

  const start = performance.now();
  try {
    const data = JSON.parse(raw) as JsonValue;
    const duplicateWarnings = findDuplicateKeys(raw);
    const stats = computeJsonStatistics(data, raw, duplicateWarnings.length);
    const parseTimeMs = Math.max(0, performance.now() - start);
    return {
      status: "valid",
      data,
      error: null,
      duplicateWarnings,
      stats,
      parseTimeMs,
    };
  } catch (err) {
    const nativeMessage =
      err instanceof Error ? err.message : "Invalid JSON syntax";
    const error = locateJsonSyntaxError(raw, nativeMessage);
    const parseTimeMs = Math.max(0, performance.now() - start);
    return {
      status: "error",
      data: undefined,
      error,
      duplicateWarnings: [],
      stats: null,
      parseTimeMs,
    };
  }
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
