import { getJsonType } from "./jsonParser";
import { formatJsonPath } from "./jsonPath";
import type { JsonArray, JsonObject, JsonValue, PathSegment } from "./types";

export interface SchemaValidationError {
  path: string;
  keyword: string;
  message: string;
}

export interface SchemaValidationResult {
  valid: boolean;
  errors: SchemaValidationError[];
}

function isPlainObject(v: unknown): v is JsonObject {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function deepEquals(a: JsonValue, b: JsonValue): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, idx) => deepEquals(item, b[idx]!));
  }
  if (!Array.isArray(a) && !Array.isArray(b) && typeof a === "object") {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every(
      (k) =>
        Object.prototype.hasOwnProperty.call(b, k) &&
        deepEquals((a as JsonObject)[k]!, (b as JsonObject)[k]!),
    );
  }
  return false;
}

function matchesSchemaType(value: JsonValue, expected: string): boolean {
  const actual = getJsonType(value);
  if (expected === "integer") {
    return typeof value === "number" && Number.isInteger(value);
  }
  return actual === expected;
}

function matchesFormat(value: string, format: string): boolean {
  switch (format) {
    case "email":
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    case "uuid":
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        value,
      );
    case "uri":
    case "url":
      try {
        new URL(value);
        return true;
      } catch {
        return false;
      }
    case "date":
      return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
    case "date-time":
      return (
        /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/i.test(
          value,
        ) && !Number.isNaN(Date.parse(value))
      );
    case "ipv4":
      return /^(25[0-5]|2[0-4]\d|[01]?\d\d?)(\.(25[0-5]|2[0-4]\d|[01]?\d\d?)){3}$/.test(
        value,
      );
    default:
      return true;
  }
}

function resolveJsonPointerRef(rootSchema: JsonObject, ref: string): JsonValue | null {
  if (!ref.startsWith("#/")) return null;
  const parts = ref
    .slice(2)
    .split("/")
    .map((p) => p.replace(/~1/g, "/").replace(/~0/g, "~"));
  let cur: JsonValue = rootSchema;
  for (const part of parts) {
    if (!isPlainObject(cur) || !Object.prototype.hasOwnProperty.call(cur, part)) {
      return null;
    }
    cur = cur[part]!;
  }
  return cur;
}

function validateNode(
  value: JsonValue,
  schema: JsonValue,
  rootSchema: JsonObject,
  segments: PathSegment[],
  errors: SchemaValidationError[],
  depth = 0,
): void {
  if (depth > 64 || errors.length >= 200) return;
  const path = formatJsonPath(segments);

  if (typeof schema === "boolean") {
    if (!schema) {
      errors.push({
        path,
        keyword: "schema",
        message: "Value is disallowed by false schema",
      });
    }
    return;
  }

  if (!isPlainObject(schema)) return;

  if (typeof schema.$ref === "string") {
    const resolved = resolveJsonPointerRef(rootSchema, schema.$ref);
    if (resolved !== null) {
      validateNode(value, resolved, rootSchema, segments, errors, depth + 1);
    } else {
      errors.push({
        path,
        keyword: "$ref",
        message: `Unresolved local reference "${schema.$ref}"`,
      });
    }
  }

  if (schema.type !== undefined) {
    const allowed = Array.isArray(schema.type)
      ? (schema.type as string[])
      : [String(schema.type)];
    if (!allowed.some((t) => matchesSchemaType(value, t))) {
      errors.push({
        path,
        keyword: "type",
        message: `Expected type ${allowed.join(" | ")}, got ${getJsonType(value)}`,
      });
    }
  }

  if (Array.isArray(schema.enum)) {
    if (!schema.enum.some((opt) => deepEquals(value, opt))) {
      errors.push({
        path,
        keyword: "enum",
        message: `Value must be one of ${JSON.stringify(schema.enum)}`,
      });
    }
  }

  if (schema.const !== undefined && !deepEquals(value, schema.const)) {
    errors.push({
      path,
      keyword: "const",
      message: `Value must equal ${JSON.stringify(schema.const)}`,
    });
  }

  if (typeof value === "string") {
    if (typeof schema.minLength === "number" && value.length < schema.minLength) {
      errors.push({
        path,
        keyword: "minLength",
        message: `String length ${value.length} is shorter than minLength ${schema.minLength}`,
      });
    }
    if (typeof schema.maxLength === "number" && value.length > schema.maxLength) {
      errors.push({
        path,
        keyword: "maxLength",
        message: `String length ${value.length} exceeds maxLength ${schema.maxLength}`,
      });
    }
    if (typeof schema.pattern === "string") {
      try {
        const re = new RegExp(schema.pattern);
        if (!re.test(value)) {
          errors.push({
            path,
            keyword: "pattern",
            message: `String does not match pattern /${schema.pattern}/`,
          });
        }
      } catch {
        // ignore invalid regex pattern in schema
      }
    }
    if (typeof schema.format === "string" && !matchesFormat(value, schema.format)) {
      errors.push({
        path,
        keyword: "format",
        message: `String does not match format "${schema.format}"`,
      });
    }
  }

  if (typeof value === "number") {
    if (typeof schema.minimum === "number" && value < schema.minimum) {
      errors.push({
        path,
        keyword: "minimum",
        message: `Value ${value} is less than minimum ${schema.minimum}`,
      });
    }
    if (typeof schema.maximum === "number" && value > schema.maximum) {
      errors.push({
        path,
        keyword: "maximum",
        message: `Value ${value} exceeds maximum ${schema.maximum}`,
      });
    }
    if (
      typeof schema.exclusiveMinimum === "number" &&
      value <= schema.exclusiveMinimum
    ) {
      errors.push({
        path,
        keyword: "exclusiveMinimum",
        message: `Value ${value} must be > ${schema.exclusiveMinimum}`,
      });
    }
    if (
      typeof schema.exclusiveMaximum === "number" &&
      value >= schema.exclusiveMaximum
    ) {
      errors.push({
        path,
        keyword: "exclusiveMaximum",
        message: `Value ${value} must be < ${schema.exclusiveMaximum}`,
      });
    }
    if (
      typeof schema.multipleOf === "number" &&
      schema.multipleOf > 0 &&
      Math.abs(value % schema.multipleOf) > 1e-9
    ) {
      errors.push({
        path,
        keyword: "multipleOf",
        message: `Value ${value} is not a multiple of ${schema.multipleOf}`,
      });
    }
  }

  if (Array.isArray(value)) {
    if (typeof schema.minItems === "number" && value.length < schema.minItems) {
      errors.push({
        path,
        keyword: "minItems",
        message: `Array has ${value.length} items, expected at least ${schema.minItems}`,
      });
    }
    if (typeof schema.maxItems === "number" && value.length > schema.maxItems) {
      errors.push({
        path,
        keyword: "maxItems",
        message: `Array has ${value.length} items, expected at most ${schema.maxItems}`,
      });
    }
    if (schema.uniqueItems === true) {
      for (let i = 0; i < value.length; i++) {
        for (let j = i + 1; j < value.length; j++) {
          if (deepEquals(value[i]!, value[j]!)) {
            errors.push({
              path: formatJsonPath([...segments, j]),
              keyword: "uniqueItems",
              message: `Duplicate array item at index ${j} (matches index ${i})`,
            });
            break;
          }
        }
      }
    }
    if (schema.items !== undefined) {
      if (Array.isArray(schema.items)) {
        schema.items.forEach((itemSchema, idx) => {
          if (idx < value.length) {
            validateNode(
              value[idx]!,
              itemSchema,
              rootSchema,
              [...segments, idx],
              errors,
              depth + 1,
            );
          }
        });
      } else {
        for (let i = 0; i < value.length; i++) {
          validateNode(
            value[i]!,
            schema.items,
            rootSchema,
            [...segments, i],
            errors,
            depth + 1,
          );
          if (errors.length >= 200) break;
        }
      }
    }
  }

  if (isPlainObject(value)) {
    if (Array.isArray(schema.required)) {
      for (const reqKey of schema.required) {
        if (
          typeof reqKey === "string" &&
          !Object.prototype.hasOwnProperty.call(value, reqKey)
        ) {
          errors.push({
            path: formatJsonPath([...segments, reqKey]),
            keyword: "required",
            message: `Missing required property "${reqKey}"`,
          });
        }
      }
    }

    const props = isPlainObject(schema.properties) ? schema.properties : null;
    if (props) {
      for (const [k, propSchema] of Object.entries(props)) {
        if (Object.prototype.hasOwnProperty.call(value, k)) {
          validateNode(
            value[k]!,
            propSchema,
            rootSchema,
            [...segments, k],
            errors,
            depth + 1,
          );
        }
      }
    }

    if (schema.additionalProperties !== undefined) {
      const allowedProps = props ? new Set(Object.keys(props)) : new Set<string>();
      for (const [k, v] of Object.entries(value)) {
        if (allowedProps.has(k)) continue;
        if (schema.additionalProperties === false) {
          errors.push({
            path: formatJsonPath([...segments, k]),
            keyword: "additionalProperties",
            message: `Unexpected additional property "${k}"`,
          });
        } else if (isPlainObject(schema.additionalProperties)) {
          validateNode(
            v,
            schema.additionalProperties,
            rootSchema,
            [...segments, k],
            errors,
            depth + 1,
          );
        }
      }
    }
  }

  if (Array.isArray(schema.allOf)) {
    for (const sub of schema.allOf) {
      validateNode(value, sub, rootSchema, segments, errors, depth + 1);
    }
  }

  if (Array.isArray(schema.anyOf)) {
    const anyPassed = schema.anyOf.some((sub) => {
      const subErrors: SchemaValidationError[] = [];
      validateNode(value, sub, rootSchema, segments, subErrors, depth + 1);
      return subErrors.length === 0;
    });
    if (!anyPassed) {
      errors.push({
        path,
        keyword: "anyOf",
        message: "Value did not match any schema in anyOf",
      });
    }
  }

  if (Array.isArray(schema.oneOf)) {
    let passCount = 0;
    for (const sub of schema.oneOf) {
      const subErrors: SchemaValidationError[] = [];
      validateNode(value, sub, rootSchema, segments, subErrors, depth + 1);
      if (subErrors.length === 0) passCount++;
    }
    if (passCount !== 1) {
      errors.push({
        path,
        keyword: "oneOf",
        message: `Expected value to match exactly 1 schema in oneOf (matched ${passCount})`,
      });
    }
  }

  if (schema.not !== undefined) {
    const subErrors: SchemaValidationError[] = [];
    validateNode(value, schema.not, rootSchema, segments, subErrors, depth + 1);
    if (subErrors.length === 0) {
      errors.push({
        path,
        keyword: "not",
        message: "Value matched schema prohibited by 'not'",
      });
    }
  }
}

export function validateJsonAgainstSchema(
  data: JsonValue,
  schema: JsonValue,
): SchemaValidationResult {
  const errors: SchemaValidationError[] = [];
  const rootSchema: JsonObject = isPlainObject(schema) ? schema : {};
  validateNode(data, schema, rootSchema, [], errors, 0);
  return { valid: errors.length === 0, errors };
}

/**
 * Generates a starter JSON Schema Draft 2020-12 from a sample JSON payload.
 */
export function inferJsonSchema(data: JsonValue, depth = 0): JsonObject {
  const base: JsonObject =
    depth === 0
      ? { $schema: "https://json-schema.org/draft/2020-12/schema" }
      : {};

  if (data === null) return { ...base, type: "null" };
  if (typeof data === "boolean") return { ...base, type: "boolean" };
  if (typeof data === "number") {
    return { ...base, type: Number.isInteger(data) ? "integer" : "number" };
  }
  if (typeof data === "string") {
    const out: JsonObject = { ...base, type: "string" };
    if (matchesFormat(data, "email")) out.format = "email";
    else if (matchesFormat(data, "uuid")) out.format = "uuid";
    else if (matchesFormat(data, "date-time")) out.format = "date-time";
    else if (matchesFormat(data, "uri")) out.format = "uri";
    return out;
  }

  if (Array.isArray(data)) {
    const itemsSchema: JsonObject =
      data.length > 0 && depth < 12 ? inferJsonSchema(data[0]!, depth + 1) : {};
    return {
      ...base,
      type: "array",
      items: itemsSchema,
    };
  }

  const properties: JsonObject = {};
  const required: JsonArray = [];
  for (const [k, v] of Object.entries(data)) {
    required.push(k);
    properties[k] = depth < 12 ? inferJsonSchema(v, depth + 1) : {};
  }

  return {
    ...base,
    type: "object",
    properties,
    required,
    additionalProperties: false,
  };
}
