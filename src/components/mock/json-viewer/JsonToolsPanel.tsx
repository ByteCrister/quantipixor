"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  FileCode,
  SearchCode,
  ScanSearch,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { copyTextToClipboard, downloadTextFile } from "./lib/clipboard";
import { jsonToCsv, jsonToXml, type CsvDelimiter } from "./lib/jsonConverters";
import { getIndentUnit } from "./lib/jsonParser";
import { evaluateJsonPath } from "./lib/jsonPathQuery";
import {
  inferJsonSchema,
  validateJsonAgainstSchema,
} from "./lib/jsonSchemaValidator";
import type { IndentOption, JsonValue } from "./lib/types";
import { toast } from "@/store/toastStore";

type ToolSubTab = "jsonpath" | "convert" | "schema";

interface JsonToolsPanelProps {
  data: JsonValue;
  indent: IndentOption;
  fileName: string | null;
}

export default function JsonToolsPanel({
  data,
  indent,
  fileName,
}: JsonToolsPanelProps) {
  const [subTab, setSubTab] = useState<ToolSubTab>("jsonpath");

  // JSONPath Query state
  const [pathQuery, setPathQuery] = useState("$");

  // Converter state
  const [convertFormat, setConvertFormat] = useState<"csv" | "xml">("csv");
  const [csvDelimiter, setCsvDelimiter] = useState<CsvDelimiter>(",");
  const [xmlRoot, setXmlRoot] = useState("root");

  // Schema Validator state
  const [schemaText, setSchemaText] = useState("");
  const schemaFileRef = useRef<HTMLInputElement>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopy = async (id: string, text: string, label: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(id);
      toast({ variant: "success", message: `Copied ${label}.` });
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 1600);
    } else {
      toast({ variant: "error", message: "Could not copy to clipboard." });
    }
  };

  // Dynamic JSONPath suggestions based on user's JSON shape
  const suggestedQueries = useMemo(() => {
    const suggestions = ["$"];
    if (Array.isArray(data)) {
      suggestions.push("$[0]", "$[0:5]", "$[*]");
      if (data[0] && typeof data[0] === "object" && !Array.isArray(data[0])) {
        const firstKey = Object.keys(data[0])[0];
        if (firstKey) suggestions.push(`$[*].${firstKey}`);
      }
    } else if (data !== null && typeof data === "object") {
      const entries = Object.entries(data);
      for (const [k, v] of entries.slice(0, 3)) {
        suggestions.push(`$.${k}`);
        if (Array.isArray(v) && v.length > 0 && typeof v[0] === "object" && v[0] !== null) {
          const nestedKey = Object.keys(v[0])[0];
          if (nestedKey) suggestions.push(`$.${k}[*].${nestedKey}`);
        }
      }
      const deepSampleKey = entries.find(([, v]) => typeof v === "object")?. [0];
      if (deepSampleKey) suggestions.push(`$..${deepSampleKey}`);
    }
    return Array.from(new Set(suggestions)).slice(0, 6);
  }, [data]);

  const queryResult = useMemo(
    () => evaluateJsonPath(data, pathQuery),
    [data, pathQuery],
  );

  const queryOutputText = useMemo(
    () =>
      JSON.stringify(
        queryResult.matches.map((m) => m.value),
        null,
        getIndentUnit(indent),
      ),
    [queryResult.matches, indent],
  );

  const csvResult = useMemo(
    () =>
      convertFormat === "csv" ? jsonToCsv(data, csvDelimiter) : null,
    [data, convertFormat, csvDelimiter],
  );

  const xmlOutput = useMemo(
    () =>
      convertFormat === "xml"
        ? jsonToXml(data, xmlRoot, getIndentUnit(indent))
        : "",
    [data, convertFormat, xmlRoot, indent],
  );

  const schemaValidation = useMemo(() => {
    if (!schemaText.trim()) {
      return { status: "empty" as const, parseError: null, result: null };
    }
    try {
      const schema = JSON.parse(schemaText) as JsonValue;
      const result = validateJsonAgainstSchema(data, schema);
      return { status: "ready" as const, parseError: null, result };
    } catch (err) {
      return {
        status: "invalid_schema" as const,
        parseError:
          err instanceof Error ? err.message : "Invalid JSON Schema syntax",
        result: null,
      };
    }
  }, [data, schemaText]);

  const handleInferSchema = () => {
    const inferred = inferJsonSchema(data);
    setSchemaText(JSON.stringify(inferred, null, getIndentUnit(indent)));
    toast({
      variant: "success",
      message: "Generated starter JSON Schema from current JSON.",
    });
  };

  const handleSchemaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const text = await file.text();
    setSchemaText(text);
  };

  const baseName = (fileName ?? "data.json").replace(/\.json$/i, "");

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* Sub-Tabs Header */}
      <div
        role="tablist"
        aria-label="JSON developer utilities"
        className="flex items-center gap-1 overflow-x-auto border-b border-black/8 bg-black/[0.02] px-3 py-2 dark:border-white/10 dark:bg-white/[0.02]"
      >
        {(
          [
            { id: "jsonpath", label: "JSONPath Query", icon: SearchCode },
            { id: "convert", label: "CSV / XML Convert", icon: FileSpreadsheet },
            { id: "schema", label: "Schema Validator", icon: ShieldCheck },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={subTab === id}
            onClick={() => setSubTab(id)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors",
              subTab === id
                ? "border-[#1856FF]/35 bg-[#1856FF]/10 text-[#1856FF] dark:text-[#7ab0ff]"
                : "border-transparent text-[#141414]/65 hover:bg-black/5 hover:text-[#141414] dark:text-white/65 dark:hover:bg-white/8 dark:hover:text-white",
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {/* Panel Body */}
      <div
        data-lenis-prevent
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3.5"
      >
        {/* ── JSONPath Query ── */}
        {subTab === "jsonpath" && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="jsonpath-input"
                className="text-xs font-semibold text-[#141414]/75 dark:text-white/75"
              >
                JSONPath Expression
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="jsonpath-input"
                  type="text"
                  value={pathQuery}
                  onChange={(e) => setPathQuery(e.target.value)}
                  placeholder="$.users[*].email"
                  className="h-9 min-w-48 flex-1 rounded-xl border border-black/12 bg-[var(--surface)] px-3 font-mono text-xs text-[#141414] outline-none focus-visible:border-[#1856FF] focus-visible:ring-2 focus-visible:ring-[#1856FF]/30 dark:border-white/15 dark:bg-white/5 dark:text-white"
                />
                <button
                  type="button"
                  disabled={queryResult.matches.length === 0}
                  onClick={() =>
                    void handleCopy(
                      "jp-res",
                      queryOutputText,
                      "JSONPath query results",
                    )
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-black/10 bg-[var(--surface)] px-3 text-xs font-semibold text-[#141414]/80 hover:border-[#1856FF]/40 hover:text-[#1856FF] disabled:opacity-40 dark:border-white/12 dark:bg-white/5 dark:text-white/80"
                >
                  {copiedId === "jp-res" ? (
                    <Check className="size-3.5 text-[#07CA6B]" aria-hidden="true" />
                  ) : (
                    <Copy className="size-3.5" aria-hidden="true" />
                  )}
                  Copy Results
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-[#141414]/50 dark:text-white/45">
                  Examples:
                </span>
                {suggestedQueries.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setPathQuery(q)}
                    className="rounded-md border border-black/8 bg-black/[0.03] px-2 py-0.5 font-mono text-[11px] text-[#1856FF] hover:border-[#1856FF]/40 dark:border-white/10 dark:bg-white/5 dark:text-[#7ab0ff]"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            {queryResult.error ? (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-[#EA2143]/30 bg-[#EA2143]/8 px-3 py-2 text-xs text-[#b91c1c] dark:text-[#fda4af]"
              >
                <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                <span>{queryResult.error}</span>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs text-[#141414]/65 dark:text-white/60">
                  <span>
                    <strong>{queryResult.matches.length.toLocaleString()}</strong>{" "}
                    {queryResult.matches.length === 1 ? "match" : "matches"}
                  </span>
                  <button
                    type="button"
                    disabled={queryResult.matches.length === 0}
                    onClick={() =>
                      downloadTextFile(
                        queryOutputText,
                        `${baseName}.query.json`,
                      )
                    }
                    className="inline-flex items-center gap-1 text-[#1856FF] hover:underline disabled:opacity-40 dark:text-[#7ab0ff]"
                  >
                    <Download className="size-3" aria-hidden="true" />
                    Download JSON
                  </button>
                </div>

                {queryResult.matches.length === 0 ? (
                  <p className="rounded-xl border border-black/8 bg-black/[0.02] p-4 text-center text-xs text-[#141414]/55 dark:border-white/10 dark:text-white/55">
                    No nodes matched this path expression.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {queryResult.matches.slice(0, 100).map((m, i) => (
                      <div
                        key={`${m.path}-${i}`}
                        className="rounded-xl border border-black/8 bg-[var(--surface)] p-2.5 dark:border-white/10 dark:bg-white/[0.03]"
                      >
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <code className="truncate font-mono text-[11px] font-semibold text-[#1856FF] dark:text-[#7ab0ff]">
                            {m.path}
                          </code>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(
                                `match-${i}`,
                                typeof m.value === "string"
                                  ? m.value
                                  : JSON.stringify(
                                      m.value,
                                      null,
                                      getIndentUnit(indent),
                                    ),
                                `value at ${m.path}`,
                              )
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-[#141414]/55 hover:text-[#1856FF] dark:text-white/55"
                          >
                            <Copy className="size-3" aria-hidden="true" /> Copy
                          </button>
                        </div>
                        <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-words font-mono text-xs text-[#141414]/85 dark:text-white/85">
                          <code>
                            {JSON.stringify(m.value, null, getIndentUnit(indent))}
                          </code>
                        </pre>
                      </div>
                    ))}
                    {queryResult.matches.length > 100 && (
                      <p className="text-center text-xs text-[#141414]/55 dark:text-white/55">
                        Previewing first 100 of{" "}
                        {queryResult.matches.length.toLocaleString()} matches. Use
                        Copy or Download to export all.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── CSV / XML Converter ── */}
        {subTab === "convert" && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-xl border border-black/10 bg-[var(--surface)] p-0.5 dark:border-white/12 dark:bg-white/5">
                <button
                  type="button"
                  onClick={() => setConvertFormat("csv")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold",
                    convertFormat === "csv"
                      ? "bg-[#1856FF] text-white"
                      : "text-[#141414]/70 dark:text-white/70",
                  )}
                >
                  <FileSpreadsheet className="size-3.5" aria-hidden="true" />
                  JSON → CSV
                </button>
                <button
                  type="button"
                  onClick={() => setConvertFormat("xml")}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold",
                    convertFormat === "xml"
                      ? "bg-[#1856FF] text-white"
                      : "text-[#141414]/70 dark:text-white/70",
                  )}
                >
                  <FileCode className="size-3.5" aria-hidden="true" />
                  JSON → XML
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {convertFormat === "csv" ? (
                  <div className="flex items-center gap-1.5 text-xs">
                    <label
                      htmlFor="csv-delim-select"
                      className="text-[#141414]/65 dark:text-white/65"
                    >
                      Delimiter:
                    </label>
                    <select
                      id="csv-delim-select"
                      value={csvDelimiter}
                      onChange={(e) =>
                        setCsvDelimiter(e.target.value as CsvDelimiter)
                      }
                      className="h-7 rounded-lg border border-black/10 bg-[var(--surface)] px-2 text-xs dark:border-white/12 dark:bg-white/5"
                    >
                      <option value=",">Comma (,)</option>
                      <option value=";">Semicolon (;)</option>
                      <option value="	">Tab (\t)</option>
                    </select>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-xs">
                    <label
                      htmlFor="xml-root-input"
                      className="text-[#141414]/65 dark:text-white/65"
                    >
                      Root tag:
                    </label>
                    <input
                      id="xml-root-input"
                      type="text"
                      value={xmlRoot}
                      onChange={(e) => setXmlRoot(e.target.value)}
                      className="h-7 w-24 rounded-lg border border-black/10 bg-[var(--surface)] px-2 font-mono text-xs dark:border-white/12 dark:bg-white/5"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      "conv-copy",
                      convertFormat === "csv"
                        ? csvResult?.csv ?? ""
                        : xmlOutput,
                      convertFormat.toUpperCase(),
                    )
                  }
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-black/10 bg-[var(--surface)] px-2.5 text-xs font-medium hover:border-[#1856FF]/40 dark:border-white/12 dark:bg-white/5"
                >
                  <Copy className="size-3" aria-hidden="true" />
                  Copy {convertFormat.toUpperCase()}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const out =
                      convertFormat === "csv"
                        ? csvResult?.csv ?? ""
                        : xmlOutput;
                    const ext = convertFormat;
                    const mime =
                      convertFormat === "csv"
                        ? "text/csv;charset=utf-8"
                        : "application/xml;charset=utf-8";
                    downloadTextFile(out, `${baseName}.${ext}`, mime);
                  }}
                  className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#1856FF] px-2.5 text-xs font-semibold text-white hover:bg-[#0E4ADB]"
                >
                  <Download className="size-3" aria-hidden="true" />
                  Download .{convertFormat}
                </button>
              </div>
            </div>

            {convertFormat === "csv" && csvResult && (
              <p className="text-xs text-[#141414]/60 dark:text-white/60">
                Flattened into{" "}
                <strong>{csvResult.rowCount.toLocaleString()}</strong> rows ×{" "}
                <strong>{csvResult.columnCount.toLocaleString()}</strong> columns
              </p>
            )}

            <pre
              tabIndex={0}
              className="max-h-96 overflow-auto whitespace-pre rounded-xl border border-black/10 bg-black/[0.03] p-3 font-mono text-xs leading-5 text-[#141414]/90 dark:border-white/10 dark:bg-black/35 dark:text-white/90"
            >
              <code>
                {(convertFormat === "csv"
                  ? csvResult?.csv ?? "(empty)"
                  : xmlOutput
                ).slice(0, 80_000)}
              </code>
            </pre>
          </div>
        )}

        {/* ── JSON Schema Validator ── */}
        {subTab === "schema" && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#141414]/75 dark:text-white/75">
                JSON Schema (Draft 7 / 2020-12)
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleInferSchema}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#1856FF]/30 bg-[#1856FF]/10 px-2.5 text-xs font-semibold text-[#1856FF] hover:bg-[#1856FF]/20 dark:text-[#7ab0ff]"
                >
                  <ScanSearch className="size-3" aria-hidden="true" />
                  Infer Schema
                </button>
                <button
                  type="button"
                  onClick={() => schemaFileRef.current?.click()}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-black/10 bg-[var(--surface)] px-2.5 text-xs font-medium hover:border-[#1856FF]/40 dark:border-white/12 dark:bg-white/5"
                >
                  <Upload className="size-3" aria-hidden="true" />
                  Load Schema File
                </button>
                <input
                  ref={schemaFileRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleSchemaFile}
                  className="sr-only"
                />
              </div>
            </div>

            <textarea
              value={schemaText}
              onChange={(e) => setSchemaText(e.target.value)}
              aria-label="JSON Schema definition"
              placeholder={'{\n  "type": "object",\n  "required": ["status", "users"]\n}'}
              spellCheck={false}
              className="min-h-44 w-full resize-y rounded-xl border border-black/12 bg-[var(--surface)] p-3 font-mono text-xs leading-5 text-[#141414] outline-none focus-visible:border-[#1856FF] focus-visible:ring-2 focus-visible:ring-[#1856FF]/30 dark:border-white/15 dark:bg-black/30 dark:text-white"
            />

            {schemaValidation.status === "invalid_schema" && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#EA2143]/30 bg-[#EA2143]/8 p-3 text-xs text-[#b91c1c] dark:text-[#fda4af]"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>Invalid Schema JSON: {schemaValidation.parseError}</span>
              </div>
            )}

            {schemaValidation.status === "ready" && schemaValidation.result && (
              <div className="flex flex-col gap-2">
                {schemaValidation.result.valid ? (
                  <div className="flex items-center gap-2 rounded-xl border border-[#07CA6B]/30 bg-[#07CA6B]/10 px-3 py-2.5 text-xs font-semibold text-[#05914d] dark:text-[#8ef0c0]">
                    <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                    Document satisfies the JSON Schema (0 validation errors).
                  </div>
                ) : (
                  <>
                    <div
                      role="alert"
                      className="flex items-center gap-2 rounded-xl border border-[#EA2143]/30 bg-[#EA2143]/8 px-3 py-2 text-xs font-semibold text-[#b91c1c] dark:text-[#fda4af]"
                    >
                      <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                      Found {schemaValidation.result.errors.length} schema
                      validation{" "}
                      {schemaValidation.result.errors.length === 1
                        ? "error"
                        : "errors"}
                    </div>
                    <ul className="space-y-1.5">
                      {schemaValidation.result.errors.map((err, idx) => (
                        <li
                          key={`${err.path}-${err.keyword}-${idx}`}
                          className="rounded-xl border border-black/8 bg-[var(--surface)] px-3 py-2 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <code className="font-mono font-semibold text-[#1856FF] dark:text-[#7ab0ff]">
                              {err.path}
                            </code>
                            <span className="rounded bg-[#EA2143]/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#EA2143]">
                              {err.keyword}
                            </span>
                          </div>
                          <p className="mt-1 text-[#141414]/80 dark:text-white/80">
                            {err.message}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
