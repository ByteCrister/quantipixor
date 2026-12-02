export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonArray;
export type JsonObject = { [key: string]: JsonValue };
export type JsonArray = JsonValue[];

export type JsonNodeType =
  | "object"
  | "array"
  | "string"
  | "number"
  | "boolean"
  | "null";

export type IndentOption = "2" | "4" | "tab";
export type SortOrder = "none" | "asc" | "desc";
export type OutputTab = "tree" | "formatted" | "cards" | "tools";
export type WorkbenchMode = "inspector" | "compare";

export interface JsonSyntaxErrorInfo {
  message: string;
  line: number;
  column: number;
  offset: number;
  snippet: string;
  pointerColumn: number;
}

export interface DuplicateKeyWarning {
  path: string;
  key: string;
  line: number;
  column: number;
}

export interface JsonStatistics {
  objects: number;
  arrays: number;
  properties: number;
  primitives: number;
  strings: number;
  numbers: number;
  booleans: number;
  nulls: number;
  totalValues: number;
  maxDepth: number;
  characters: number;
  lines: number;
  bytes: number;
  duplicateKeys: number;
}

export interface ParsedDocumentState {
  status: "empty" | "valid" | "error";
  data: JsonValue | undefined;
  error: JsonSyntaxErrorInfo | null;
  duplicateWarnings: DuplicateKeyWarning[];
  stats: JsonStatistics | null;
  parseTimeMs: number;
}

export type PathSegment = string | number;

export interface TreeRow {
  /** Canonical JSONPath e.g. `$`, `$.users[0].name`, `$['first-name']` */
  path: string;
  /** Key name for object children, null for root or array element */
  key: string | null;
  /** Array index for array children, null otherwise */
  arrayIndex: number | null;
  /** Nesting level (root = 0) */
  depth: number;
  type: JsonNodeType;
  value: JsonValue;
  /** Number of entries (objects/arrays) or 0 */
  childCount: number;
  isEmpty: boolean;
  hasChildren: boolean;
  isExpanded: boolean;
  isDuplicateKey: boolean;
  /** Parent container path for ArrowLeft parent jump */
  parentPath: string | null;
}

export type SearchScope = "all" | "keys" | "values";

export interface SearchOptions {
  query: string;
  matchCase: boolean;
  useRegex: boolean;
  scope: SearchScope;
}

export interface SearchMatch {
  path: string;
  keyMatch: boolean;
  valueMatch: boolean;
}

export type DiffKind =
  | "added"
  | "removed"
  | "modified"
  | "type_changed"
  | "unchanged";

export interface DiffNode {
  id: string;
  path: string;
  key: string;
  depth: number;
  kind: DiffKind;
  oldValue?: JsonValue;
  newValue?: JsonValue;
  oldType?: JsonNodeType;
  newType?: JsonNodeType;
  children?: DiffNode[];
}

export interface DiffSummary {
  added: number;
  removed: number;
  modified: number;
  typeChanged: number;
  unchanged: number;
  totalChanges: number;
}

export interface SamplePreset {
  id: string;
  label: string;
  description: string;
  json: string;
}
