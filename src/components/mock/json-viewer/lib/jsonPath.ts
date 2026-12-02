import type { PathSegment } from "./types";

const SIMPLE_IDENTIFIER_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/**
 * O(1) incremental path builder avoiding repeated full-segment traversal.
 */
export function appendJsonPath(parentPath: string, segment: PathSegment): string {
  if (typeof segment === "number") {
    return `${parentPath}[${segment}]`;
  }
  if (SIMPLE_IDENTIFIER_RE.test(segment)) {
    return `${parentPath}.${segment}`;
  }
  const escaped = segment.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  return `${parentPath}['${escaped}']`;
}

/**
 * Formats segments into standard JSONPath notation (`$.users[0].name` or `$['first-name']`).
 */
export function formatJsonPath(segments: readonly PathSegment[]): string {
  if (segments.length === 0) return "$";
  let out = "$";
  for (const seg of segments) {
    if (typeof seg === "number") {
      out += `[${seg}]`;
    } else if (SIMPLE_IDENTIFIER_RE.test(seg)) {
      out += `.${seg}`;
    } else {
      const escaped = seg.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
      out += `['${escaped}']`;
    }
  }
  return out;
}

/**
 * Formats segments into JavaScript property access (`users[0].name` or `['first-name']`).
 */
export function formatJsPath(segments: readonly PathSegment[]): string {
  if (segments.length === 0) return "root";
  let out = "";
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    if (typeof seg === "number") {
      out += `[${seg}]`;
    } else if (SIMPLE_IDENTIFIER_RE.test(seg)) {
      out += i === 0 ? seg : `.${seg}`;
    } else {
      const escaped = seg.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
      out += `['${escaped}']`;
    }
  }
  return out;
}

/**
 * Formats segments into RFC 6901 JSON Pointer (`/users/0/name`).
 */
export function formatJsonPointer(segments: readonly PathSegment[]): string {
  if (segments.length === 0) return "";
  return (
    "/" +
    segments
      .map((seg) =>
        String(seg).replace(/~/g, "~0").replace(/\//g, "~1")
      )
      .join("/")
  );
}

/**
 * Parses a canonical JSONPath string back into segment keys/indices.
 */
export function parseJsonPathSegments(path: string): PathSegment[] {
  if (!path || path === "$") return [];
  const segments: PathSegment[] = [];
  let i = path.startsWith("$") ? 1 : 0;

  while (i < path.length) {
    const ch = path[i];
    if (ch === ".") {
      i++;
      const start = i;
      while (i < path.length && path[i] !== "." && path[i] !== "[") {
        i++;
      }
      if (i > start) {
        segments.push(path.slice(start, i));
      }
      continue;
    }

    if (ch === "[") {
      i++;
      if (path[i] === "'" || path[i] === '"') {
        const quote = path[i];
        i++;
        let key = "";
        while (i < path.length && path[i] !== quote) {
          if (path[i] === "\\" && i + 1 < path.length) {
            i++;
            key += path[i];
          } else {
            key += path[i];
          }
          i++;
        }
        i++; // skip closing quote
        if (path[i] === "]") i++;
        segments.push(key);
      } else {
        const close = path.indexOf("]", i);
        const token = close === -1 ? path.slice(i) : path.slice(i, close);
        const idx = Number(token);
        segments.push(Number.isInteger(idx) && token !== "" ? idx : token);
        i = close === -1 ? path.length : close + 1;
      }
      continue;
    }

    // Bare leading identifier (e.g. `users[0].name`)
    const start = i;
    while (i < path.length && path[i] !== "." && path[i] !== "[") {
      i++;
    }
    if (i > start) {
      segments.push(path.slice(start, i));
    }
  }

  return segments;
}

/**
 * Returns every ancestor canonical path from `$` up to the parent of `path`.
 */
export function getAncestorPaths(path: string): string[] {
  const segments = parseJsonPathSegments(path);
  const ancestors: string[] = [];
  if (segments.length === 0) return ancestors;
  ancestors.push("$");
  for (let i = 0; i < segments.length - 1; i++) {
    ancestors.push(formatJsonPath(segments.slice(0, i + 1)));
  }
  return ancestors;
}

/**
 * Breadcrumb segments for interactive path bar navigation.
 */
export interface BreadcrumbItem {
  label: string;
  path: string;
  segments: PathSegment[];
}

export function buildBreadcrumbs(segments: readonly PathSegment[]): BreadcrumbItem[] {
  const crumbs: BreadcrumbItem[] = [{ label: "$", path: "$", segments: [] }];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    const slice = segments.slice(0, i + 1);
    crumbs.push({
      label: typeof seg === "number" ? `[${seg}]` : seg,
      path: formatJsonPath(slice),
      segments: slice,
    });
  }
  return crumbs;
}
