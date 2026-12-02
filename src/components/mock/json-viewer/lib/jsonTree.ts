import { getJsonType } from "./jsonParser";
import {
  appendJsonPath,
  formatJsonPath,
  parseJsonPathSegments,
} from "./jsonPath";
import type {
  JsonArray,
  JsonObject,
  JsonValue,
  PathSegment,
  SearchMatch,
  SearchOptions,
  SortOrder,
  TreeRow,
} from "./types";

const PREVIEW_MAX_CHARS = 72;
const COLLAPSED_SUMMARY_ITEMS = 3;

function getSortedEntries(
  obj: JsonObject,
  sortOrder: SortOrder,
): Array<[string, JsonValue]> {
  const entries = Object.entries(obj);
  if (sortOrder === "asc") {
    entries.sort(([a], [b]) => a.localeCompare(b));
  } else if (sortOrder === "desc") {
    entries.sort(([a], [b]) => b.localeCompare(a));
  }
  return entries;
}

export function summarizeValue(value: JsonValue): string {
  if (value === null) return "null";
  if (typeof value === "boolean") return String(value);
  if (typeof value === "number") return String(value);
  if (typeof value === "string") {
    const singleLine = value
      .replace(/\r/g, "\\r")
      .replace(/\n/g, "\\n")
      .replace(/\t/g, "\\t");
    if (singleLine.length <= PREVIEW_MAX_CHARS) return `"${singleLine}"`;
    return `"${singleLine.slice(0, PREVIEW_MAX_CHARS)}…"`;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const parts: string[] = [];
    const limit = Math.min(value.length, COLLAPSED_SUMMARY_ITEMS);
    for (let i = 0; i < limit; i++) {
      const item = value[i]!;
      if (item === null) parts.push("null");
      else if (Array.isArray(item)) parts.push(`[${item.length}]`);
      else if (typeof item === "object") parts.push(`{${Object.keys(item).length}}`);
      else if (typeof item === "string") {
        const short = item.length > 18 ? `${item.slice(0, 18)}…` : item;
        parts.push(`"${short}"`);
      } else parts.push(String(item));
    }
    if (value.length > limit) parts.push(`+${value.length - limit} more`);
    return `[ ${parts.join(", ")} ]`;
  }

  const keys = Object.keys(value);
  if (keys.length === 0) return "{}";
  const parts: string[] = [];
  const limit = Math.min(keys.length, COLLAPSED_SUMMARY_ITEMS);
  for (let i = 0; i < limit; i++) {
    const k = keys[i]!;
    const v = (value as JsonObject)[k]!;
    let valSummary: string;
    if (v === null) valSummary = "null";
    else if (Array.isArray(v)) valSummary = `[${v.length}]`;
    else if (typeof v === "object") valSummary = `{${Object.keys(v).length}}`;
    else if (typeof v === "string") {
      valSummary = `"${v.length > 14 ? `${v.slice(0, 14)}…` : v}"`;
    } else valSummary = String(v);
    parts.push(`${k}: ${valSummary}`);
  }
  if (keys.length > limit) parts.push(`+${keys.length - limit} more`);
  return `{ ${parts.join(", ")} }`;
}

/**
 * High-speed iterative flat projection of visible tree rows given `expandedPaths`.
 * Uses O(1) incremental path construction and defers preview formatting to visible DOM rows.
 */
export function buildVisibleTreeRows(
  rootValue: JsonValue,
  expandedPaths: ReadonlySet<string>,
  sortOrder: SortOrder,
  duplicatePathSet?: ReadonlySet<string>,
  baseSegments: PathSegment[] = [],
): TreeRow[] {
  const rows: TreeRow[] = [];
  const basePath = formatJsonPath(baseSegments);
  const hasDups = Boolean(duplicatePathSet && duplicatePathSet.size > 0);

  interface StackFrame {
    value: JsonValue;
    path: string;
    key: string | null;
    arrayIndex: number | null;
    depth: number;
    parentPath: string | null;
  }

  const stack: StackFrame[] = [
    {
      value: rootValue,
      path: basePath,
      key: null,
      arrayIndex: null,
      depth: 0,
      parentPath: null,
    },
  ];

  while (stack.length > 0) {
    const frame = stack.pop()!;
    const { value, path, key, arrayIndex, depth, parentPath } = frame;
    const type = getJsonType(value);

    let childCount = 0;
    if (type === "array") {
      childCount = (value as JsonArray).length;
    } else if (type === "object") {
      childCount = Object.keys(value as JsonObject).length;
    }

    const isEmpty = childCount === 0;
    const hasChildren = (type === "array" || type === "object") && !isEmpty;
    const isExpanded = hasChildren && expandedPaths.has(path);

    rows.push({
      path,
      key,
      arrayIndex,
      depth,
      type,
      value,
      childCount,
      isEmpty,
      hasChildren,
      isExpanded,
      isDuplicateKey: hasDups ? duplicatePathSet!.has(path) : false,
      parentPath,
    });

    if (!isExpanded) continue;

    if (type === "array") {
      const arr = value as JsonArray;
      for (let i = arr.length - 1; i >= 0; i--) {
        stack.push({
          value: arr[i]!,
          path: `${path}[${i}]`,
          key: null,
          arrayIndex: i,
          depth: depth + 1,
          parentPath: path,
        });
      }
    } else if (type === "object") {
      const entries = getSortedEntries(value as JsonObject, sortOrder);
      for (let i = entries.length - 1; i >= 0; i--) {
        const [k, v] = entries[i]!;
        stack.push({
          value: v,
          path: appendJsonPath(path, k),
          key: k,
          arrayIndex: null,
          depth: depth + 1,
          parentPath: path,
        });
      }
    }
  }

  return rows;
}

/**
 * Smart initial expansion: opens root `$` and expands up to `maxInitialExpanded`
 * containers across depth 1..2 so small/medium JSON opens nicely while huge arrays
 * stay instantaneous (~2-10ms).
 */
export function collectInitialExpandPaths(
  rootValue: JsonValue,
  baseSegments: PathSegment[] = [],
  maxInitialExpanded = 150,
): Set<string> {
  const paths = new Set<string>();
  const basePath = formatJsonPath(baseSegments);
  if (rootValue === null || typeof rootValue !== "object") return paths;

  const rootCount = Array.isArray(rootValue)
    ? rootValue.length
    : Object.keys(rootValue).length;
  if (rootCount === 0) return paths;

  paths.add(basePath);
  if (rootCount > maxInitialExpanded) {
    // Huge root container: expand root itself, keep its thousands of items collapsed initially
    return paths;
  }

  if (Array.isArray(rootValue)) {
    for (let i = 0; i < rootValue.length && paths.size < maxInitialExpanded; i++) {
      const child = rootValue[i]!;
      if (child !== null && typeof child === "object") {
        const len = Array.isArray(child) ? child.length : Object.keys(child).length;
        if (len > 0) paths.add(`${basePath}[${i}]`);
      }
    }
  } else {
    for (const [k, v] of Object.entries(rootValue)) {
      if (paths.size >= maxInitialExpanded) break;
      if (v !== null && typeof v === "object") {
        const len = Array.isArray(v) ? v.length : Object.keys(v).length;
        if (len > 0) paths.add(appendJsonPath(basePath, k));
      }
    }
  }

  return paths;
}

/**
 * Collects all container paths up to `maxDepth` (0 = none, 1 = root only, 2 = root + children).
 */
export function collectExpandPathsToDepth(
  rootValue: JsonValue,
  maxDepth: number,
  maxNodes = 60000,
  baseSegments: PathSegment[] = [],
): { paths: Set<string>; truncated: boolean } {
  const paths = new Set<string>();
  let visited = 0;
  let truncated = false;
  const basePath = formatJsonPath(baseSegments);

  const stack: Array<{
    value: JsonValue;
    path: string;
    depth: number;
  }> = [{ value: rootValue, path: basePath, depth: 0 }];

  while (stack.length > 0) {
    const { value, path, depth } = stack.pop()!;
    if (value === null || typeof value !== "object") continue;

    const isArr = Array.isArray(value);
    const count = isArr ? value.length : Object.keys(value).length;
    if (count === 0) continue;

    if (depth < maxDepth) {
      paths.add(path);
      visited++;
      if (visited >= maxNodes) {
        truncated = true;
        break;
      }

      if (isArr) {
        for (let i = value.length - 1; i >= 0; i--) {
          const child = value[i]!;
          if (child !== null && typeof child === "object") {
            stack.push({
              value: child,
              path: `${path}[${i}]`,
              depth: depth + 1,
            });
          }
        }
      } else {
        const entries = Object.entries(value as JsonObject);
        for (let i = entries.length - 1; i >= 0; i--) {
          const [k, v] = entries[i]!;
          if (v !== null && typeof v === "object") {
            stack.push({
              value: v,
              path: appendJsonPath(path, k),
              depth: depth + 1,
            });
          }
        }
      }
    }
  }

  return { paths, truncated };
}

/**
 * Collects expandable paths within a specific subtree starting at `rootSegments`.
 */
export function collectSubtreeExpandPaths(
  subtreeValue: JsonValue,
  rootSegments: PathSegment[],
  expand: boolean,
  currentExpanded: ReadonlySet<string>,
  maxNodes = 25000,
): Set<string> {
  const next = new Set(currentExpanded);
  const basePath = formatJsonPath(rootSegments);
  const stack: Array<{ value: JsonValue; path: string }> = [
    { value: subtreeValue, path: basePath },
  ];
  let count = 0;

  while (stack.length > 0 && count < maxNodes) {
    const { value, path } = stack.pop()!;
    if (value === null || typeof value !== "object") continue;
    if (expand) next.add(path);
    else next.delete(path);
    count++;

    if (Array.isArray(value)) {
      for (let i = value.length - 1; i >= 0; i--) {
        const child = value[i]!;
        if (child !== null && typeof child === "object") {
          stack.push({ value: child, path: `${path}[${i}]` });
        }
      }
    } else {
      for (const [k, v] of Object.entries(value)) {
        if (v !== null && typeof v === "object") {
          stack.push({ value: v, path: appendJsonPath(path, k) });
        }
      }
    }
  }

  return next;
}

/**
 * Iterative search across keys and primitive values with regex/case/scope controls.
 * Defers path formatting until a node actually matches.
 */
export function searchJsonTree(
  rootValue: JsonValue,
  options: SearchOptions,
  sortOrder: SortOrder,
): { matches: SearchMatch[]; error: string | null } {
  const rawQuery = options.query.trim();
  if (!rawQuery) return { matches: [], error: null };

  let regex: RegExp | null = null;
  if (options.useRegex) {
    try {
      regex = new RegExp(rawQuery, options.matchCase ? "" : "i");
    } catch (err) {
      return {
        matches: [],
        error: err instanceof Error ? err.message : "Invalid regular expression",
      };
    }
  }

  const needle = options.matchCase ? rawQuery : rawQuery.toLowerCase();
  const matchesText = (candidate: string): boolean => {
    if (regex) return regex.test(candidate);
    return options.matchCase
      ? candidate.includes(needle)
      : candidate.toLowerCase().includes(needle);
  };

  const matches: SearchMatch[] = [];
  const checkKeys = options.scope !== "values";
  const checkValues = options.scope !== "keys";

  const stack: Array<{
    value: JsonValue;
    path: string;
    key: string | null;
  }> = [{ value: rootValue, path: "$", key: null }];

  while (stack.length > 0) {
    const { value, path, key } = stack.pop()!;

    const keyMatch = checkKeys && key !== null && matchesText(key);

    let valueMatch = false;
    if (checkValues) {
      if (value === null) {
        valueMatch = matchesText("null");
      } else if (typeof value === "string") {
        valueMatch = matchesText(value);
      } else if (typeof value !== "object") {
        valueMatch = matchesText(String(value));
      }
    }

    if (keyMatch || valueMatch) {
      matches.push({ path, keyMatch, valueMatch });
    }

    if (value !== null && typeof value === "object") {
      if (Array.isArray(value)) {
        for (let i = value.length - 1; i >= 0; i--) {
          stack.push({
            value: value[i]!,
            path: `${path}[${i}]`,
            key: null,
          });
        }
      } else {
        const entries = getSortedEntries(value as JsonObject, sortOrder);
        for (let i = entries.length - 1; i >= 0; i--) {
          const [k, v] = entries[i]!;
          stack.push({
            value: v,
            path: appendJsonPath(path, k),
            key: k,
          });
        }
      }
    }
  }

  return { matches, error: null };
}

/**
 * Resolves a node value by canonical JSONPath string or segments.
 */
export function getNodeByPath(
  rootValue: JsonValue,
  path: string,
): { value: JsonValue; segments: PathSegment[] } | null {
  const segments = parseJsonPathSegments(path);
  let current: JsonValue = rootValue;
  for (const seg of segments) {
    if (current === null || typeof current !== "object") return null;
    if (Array.isArray(current)) {
      if (typeof seg !== "number" || seg < 0 || seg >= current.length) {
        return null;
      }
      current = current[seg]!;
    } else {
      const key = String(seg);
      if (!Object.prototype.hasOwnProperty.call(current, key)) return null;
      current = (current as JsonObject)[key]!;
    }
  }
  return { value: current, segments };
}
