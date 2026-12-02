import { formatJsonPath } from "./jsonPath";
import type { JsonObject, JsonValue, PathSegment } from "./types";

export interface JsonPathQueryMatch {
  path: string;
  value: JsonValue;
}

export interface JsonPathQueryResult {
  matches: JsonPathQueryMatch[];
  error: string | null;
}

type PathToken =
  | { kind: "root" }
  | { kind: "child"; key: string }
  | { kind: "wildcard" }
  | { kind: "recursive"; key: string | "*" }
  | { kind: "index"; index: number }
  | { kind: "slice"; start: number | null; end: number | null }
  | { kind: "union"; items: Array<string | number> };

function tokenizeJsonPath(expr: string): PathToken[] {
  const trimmed = expr.trim();
  if (!trimmed) throw new Error("Enter a JSONPath expression (e.g. $.users[*].name)");

  const tokens: PathToken[] = [];
  let i = 0;

  if (trimmed[0] === "$") {
    tokens.push({ kind: "root" });
    i = 1;
  } else {
    tokens.push({ kind: "root" });
  }

  while (i < trimmed.length) {
    if (trimmed.startsWith("..", i)) {
      i += 2;
      if (trimmed[i] === "*") {
        tokens.push({ kind: "recursive", key: "*" });
        i++;
      } else if (trimmed[i] === "[") {
        // support ..['key']
        const close = trimmed.indexOf("]", i);
        if (close === -1) throw new Error("Unclosed bracket after '..'");
        const inner = trimmed.slice(i + 1, close).trim().replace(/^['"]|['"]$/g, "");
        if (!inner) throw new Error("Empty key inside recursive bracket");
        tokens.push({ kind: "recursive", key: inner });
        i = close + 1;
      } else {
        const start = i;
        while (i < trimmed.length && trimmed[i] !== "." && trimmed[i] !== "[") {
          i++;
        }
        const key = trimmed.slice(start, i);
        if (!key) throw new Error("Expected property name after '..'");
        tokens.push({ kind: "recursive", key });
      }
      continue;
    }

    if (trimmed[i] === ".") {
      i++;
      if (trimmed[i] === "*") {
        tokens.push({ kind: "wildcard" });
        i++;
      } else {
        const start = i;
        while (i < trimmed.length && trimmed[i] !== "." && trimmed[i] !== "[") {
          i++;
        }
        const key = trimmed.slice(start, i);
        if (!key) throw new Error("Expected property name after '.'");
        tokens.push({ kind: "child", key });
      }
      continue;
    }

    if (trimmed[i] === "[") {
      const close = trimmed.indexOf("]", i + 1);
      if (close === -1) throw new Error("Unclosed '[' in JSONPath expression");
      const rawInner = trimmed.slice(i + 1, close).trim();
      i = close + 1;

      if (rawInner === "*") {
        tokens.push({ kind: "wildcard" });
        continue;
      }

      if (rawInner.includes(":")) {
        const parts = rawInner.split(":");
        if (parts.length > 2) throw new Error(`Unsupported slice syntax "[${rawInner}]"`);
        const start = parts[0]!.trim() === "" ? null : Number(parts[0]!.trim());
        const end = parts[1]!.trim() === "" ? null : Number(parts[1]!.trim());
        if (
          (start !== null && !Number.isInteger(start)) ||
          (end !== null && !Number.isInteger(end))
        ) {
          throw new Error(`Invalid slice indices "[${rawInner}]"`);
        }
        tokens.push({ kind: "slice", start, end });
        continue;
      }

      if (rawInner.includes(",") && !/^['"][^'"]*['"]$/.test(rawInner)) {
        const items = rawInner.split(",").map((part) => {
          const p = part.trim();
          if (
            (p.startsWith("'") && p.endsWith("'")) ||
            (p.startsWith('"') && p.endsWith('"'))
          ) {
            return p.slice(1, -1);
          }
          const num = Number(p);
          if (Number.isInteger(num) && p !== "") return num;
          return p;
        });
        tokens.push({ kind: "union", items });
        continue;
      }

      if (
        (rawInner.startsWith("'") && rawInner.endsWith("'")) ||
        (rawInner.startsWith('"') && rawInner.endsWith('"'))
      ) {
        tokens.push({ kind: "child", key: rawInner.slice(1, -1) });
        continue;
      }

      const idx = Number(rawInner);
      if (!Number.isInteger(idx)) {
        throw new Error(`Invalid bracket token "[${rawInner}]"`);
      }
      tokens.push({ kind: "index", index: idx });
      continue;
    }

    // Bare property at start e.g. `users[0].name`
    const start = i;
    while (i < trimmed.length && trimmed[i] !== "." && trimmed[i] !== "[") {
      i++;
    }
    const key = trimmed.slice(start, i);
    if (key) tokens.push({ kind: "child", key });
  }

  return tokens;
}

/**
 * Evaluates a JSONPath query against `root` supporting root `$`, dot/bracket children,
 * negative/positive indices, slices `[start:end]`, wildcards `*`, unions `[a,b]`,
 * and recursive descent `..prop`.
 */
export function evaluateJsonPath(
  root: JsonValue,
  expression: string,
  maxMatches = 5000,
): JsonPathQueryResult {
  let tokens: PathToken[];
  try {
    tokens = tokenizeJsonPath(expression);
  } catch (err) {
    return {
      matches: [],
      error: err instanceof Error ? err.message : "Invalid JSONPath expression",
    };
  }

  interface Candidate {
    value: JsonValue;
    segments: PathSegment[];
  }

  let current: Candidate[] = [{ value: root, segments: [] }];

  for (const token of tokens) {
    if (token.kind === "root") continue;
    const next: Candidate[] = [];

    for (const item of current) {
      if (next.length >= maxMatches) break;
      const { value, segments } = item;
      if (value === null || typeof value !== "object") continue;

      if (token.kind === "child") {
        if (!Array.isArray(value) && Object.prototype.hasOwnProperty.call(value, token.key)) {
          next.push({
            value: (value as JsonObject)[token.key]!,
            segments: [...segments, token.key],
          });
        }
      } else if (token.kind === "index") {
        if (Array.isArray(value)) {
          const resolved = token.index < 0 ? value.length + token.index : token.index;
          if (resolved >= 0 && resolved < value.length) {
            next.push({
              value: value[resolved]!,
              segments: [...segments, resolved],
            });
          }
        }
      } else if (token.kind === "slice") {
        if (Array.isArray(value)) {
          const len = value.length;
          const start =
            token.start === null
              ? 0
              : Math.max(0, token.start < 0 ? len + token.start : token.start);
          const end =
            token.end === null
              ? len
              : Math.min(len, token.end < 0 ? len + token.end : token.end);
          for (let k = start; k < end; k++) {
            next.push({ value: value[k]!, segments: [...segments, k] });
            if (next.length >= maxMatches) break;
          }
        }
      } else if (token.kind === "wildcard") {
        if (Array.isArray(value)) {
          for (let k = 0; k < value.length; k++) {
            next.push({ value: value[k]!, segments: [...segments, k] });
            if (next.length >= maxMatches) break;
          }
        } else {
          for (const [k, v] of Object.entries(value)) {
            next.push({ value: v, segments: [...segments, k] });
            if (next.length >= maxMatches) break;
          }
        }
      } else if (token.kind === "union") {
        for (const u of token.items) {
          if (typeof u === "number" && Array.isArray(value)) {
            const resolved = u < 0 ? value.length + u : u;
            if (resolved >= 0 && resolved < value.length) {
              next.push({ value: value[resolved]!, segments: [...segments, resolved] });
            }
          } else if (typeof u === "string" && !Array.isArray(value)) {
            if (Object.prototype.hasOwnProperty.call(value, u)) {
              next.push({
                value: (value as JsonObject)[u]!,
                segments: [...segments, u],
              });
            }
          }
          if (next.length >= maxMatches) break;
        }
      } else if (token.kind === "recursive") {
        // Iterative breadth/depth traversal of subtree
        const stack: Candidate[] = [{ value, segments }];
        while (stack.length > 0 && next.length < maxMatches) {
          const cur = stack.pop()!;
          const curVal = cur.value;
          if (curVal === null || typeof curVal !== "object") continue;

          if (Array.isArray(curVal)) {
            for (let k = curVal.length - 1; k >= 0; k--) {
              const child = curVal[k]!;
              if (token.key === "*") {
                next.push({ value: child, segments: [...cur.segments, k] });
              }
              if (child !== null && typeof child === "object") {
                stack.push({ value: child, segments: [...cur.segments, k] });
              }
            }
          } else {
            const entries = Object.entries(curVal as JsonObject);
            for (let k = entries.length - 1; k >= 0; k--) {
              const [prop, child] = entries[k]!;
              if (token.key === "*" || prop === token.key) {
                next.push({ value: child, segments: [...cur.segments, prop] });
              }
              if (child !== null && typeof child === "object") {
                stack.push({ value: child, segments: [...cur.segments, prop] });
              }
            }
          }
        }
      }
    }

    current = next;
  }

  return {
    matches: current.slice(0, maxMatches).map((c) => ({
      path: formatJsonPath(c.segments),
      value: c.value,
    })),
    error: null,
  };
}
