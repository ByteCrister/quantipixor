import { getJsonType } from "./jsonParser";
import { formatJsonPath } from "./jsonPath";
import type {
  DiffKind,
  DiffNode,
  DiffSummary,
  JsonArray,
  JsonObject,
  JsonValue,
  PathSegment,
} from "./types";

function compareRecursive(
  left: JsonValue | undefined,
  right: JsonValue | undefined,
  hasLeft: boolean,
  hasRight: boolean,
  key: string,
  segments: PathSegment[],
  depth: number,
  summary: DiffSummary,
): DiffNode {
  const path = formatJsonPath(segments);

  if (!hasLeft && hasRight) {
    summary.added++;
    summary.totalChanges++;
    return {
      id: path,
      path,
      key,
      depth,
      kind: "added",
      newValue: right,
      newType: right !== undefined ? getJsonType(right) : undefined,
    };
  }

  if (hasLeft && !hasRight) {
    summary.removed++;
    summary.totalChanges++;
    return {
      id: path,
      path,
      key,
      depth,
      kind: "removed",
      oldValue: left,
      oldType: left !== undefined ? getJsonType(left) : undefined,
    };
  }

  const leftVal = left as JsonValue;
  const rightVal = right as JsonValue;
  const oldType = getJsonType(leftVal);
  const newType = getJsonType(rightVal);

  if (oldType !== newType) {
    summary.typeChanged++;
    summary.totalChanges++;
    return {
      id: path,
      path,
      key,
      depth,
      kind: "type_changed",
      oldValue: leftVal,
      newValue: rightVal,
      oldType,
      newType,
    };
  }

  if (depth >= 256) {
    const equal = JSON.stringify(leftVal) === JSON.stringify(rightVal);
    if (equal) {
      summary.unchanged++;
      return {
        id: path,
        path,
        key,
        depth,
        kind: "unchanged",
        oldValue: leftVal,
        newValue: rightVal,
        oldType,
        newType,
      };
    }
    summary.modified++;
    summary.totalChanges++;
    return {
      id: path,
      path,
      key,
      depth,
      kind: "modified",
      oldValue: leftVal,
      newValue: rightVal,
      oldType,
      newType,
    };
  }

  if (oldType === "object") {
    const leftObj = leftVal as JsonObject;
    const rightObj = rightVal as JsonObject;
    const allKeys = Array.from(
      new Set([...Object.keys(leftObj), ...Object.keys(rightObj)]),
    );
    const children: DiffNode[] = [];
    let anyChildChanged = false;

    for (const childKey of allKeys) {
      const lHas = Object.prototype.hasOwnProperty.call(leftObj, childKey);
      const rHas = Object.prototype.hasOwnProperty.call(rightObj, childKey);
      const childNode = compareRecursive(
        leftObj[childKey],
        rightObj[childKey],
        lHas,
        rHas,
        childKey,
        [...segments, childKey],
        depth + 1,
        summary,
      );
      if (childNode.kind !== "unchanged") {
        anyChildChanged = true;
      }
      children.push(childNode);
    }

    const kind: DiffKind = anyChildChanged ? "modified" : "unchanged";
    if (allKeys.length === 0) {
      summary.unchanged++;
    }
    return {
      id: path,
      path,
      key,
      depth,
      kind,
      oldValue: leftVal,
      newValue: rightVal,
      oldType,
      newType,
      children,
    };
  }

  if (oldType === "array") {
    const leftArr = leftVal as JsonArray;
    const rightArr = rightVal as JsonArray;
    const maxLen = Math.max(leftArr.length, rightArr.length);
    const children: DiffNode[] = [];
    let anyChildChanged = false;

    for (let i = 0; i < maxLen; i++) {
      const lHas = i < leftArr.length;
      const rHas = i < rightArr.length;
      const childNode = compareRecursive(
        leftArr[i],
        rightArr[i],
        lHas,
        rHas,
        `[${i}]`,
        [...segments, i],
        depth + 1,
        summary,
      );
      if (childNode.kind !== "unchanged") {
        anyChildChanged = true;
      }
      children.push(childNode);
    }

    const kind: DiffKind = anyChildChanged ? "modified" : "unchanged";
    if (maxLen === 0) {
      summary.unchanged++;
    }
    return {
      id: path,
      path,
      key,
      depth,
      kind,
      oldValue: leftVal,
      newValue: rightVal,
      oldType,
      newType,
      children,
    };
  }

  // Primitives
  if (Object.is(leftVal, rightVal)) {
    summary.unchanged++;
    return {
      id: path,
      path,
      key,
      depth,
      kind: "unchanged",
      oldValue: leftVal,
      newValue: rightVal,
      oldType,
      newType,
    };
  }

  summary.modified++;
  summary.totalChanges++;
  return {
    id: path,
    path,
    key,
    depth,
    kind: "modified",
    oldValue: leftVal,
    newValue: rightVal,
    oldType,
    newType,
  };
}

export function diffJsonValues(
  left: JsonValue,
  right: JsonValue,
): { root: DiffNode; summary: DiffSummary } {
  const summary: DiffSummary = {
    added: 0,
    removed: 0,
    modified: 0,
    typeChanged: 0,
    unchanged: 0,
    totalChanges: 0,
  };

  const root = compareRecursive(
    left,
    right,
    true,
    true,
    "$",
    [],
    0,
    summary,
  );

  return { root, summary };
}

export function formatDiffReport(root: DiffNode, summary: DiffSummary): string {
  const lines: string[] = [
    `JSON Structural Diff Summary: +${summary.added} added, -${summary.removed} removed, ~${summary.modified} modified, !${summary.typeChanged} type changed`,
    "------------------------------------------------------------",
  ];

  const walk = (node: DiffNode) => {
    if (node.children && node.children.length > 0) {
      for (const child of node.children) walk(child);
      return;
    }
    if (node.kind === "unchanged") return;
    if (node.kind === "added") {
      lines.push(`+ ${node.path}: ${JSON.stringify(node.newValue)}`);
    } else if (node.kind === "removed") {
      lines.push(`- ${node.path}: ${JSON.stringify(node.oldValue)}`);
    } else if (node.kind === "type_changed") {
      lines.push(
        `! ${node.path}: (${node.oldType}) ${JSON.stringify(node.oldValue)} -> (${node.newType}) ${JSON.stringify(node.newValue)}`,
      );
    } else if (node.kind === "modified") {
      lines.push(
        `~ ${node.path}: ${JSON.stringify(node.oldValue)} -> ${JSON.stringify(node.newValue)}`,
      );
    }
  };

  walk(root);
  return lines.join("\n");
}
