"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { parseAndInspectJson } from "../lib/jsonParser";
import { searchJsonTree } from "../lib/jsonTree";
import type {
  JsonValue,
  ParsedDocumentState,
  SearchMatch,
  SearchOptions,
  SortOrder,
} from "../lib/types";
import type { JsonWorkerRequest, JsonWorkerResponse } from "./json.worker";

const SYNC_PARSE_THRESHOLD = 40_000; // <40 KB parses near-instantly without worker round-trip
const SYNC_SEARCH_THRESHOLD = 80_000;

export const EMPTY_PARSED_STATE: ParsedDocumentState = {
  status: "empty",
  data: undefined,
  error: null,
  duplicateWarnings: [],
  stats: null,
  parseTimeMs: 0,
};

export function useJsonWorker() {
  const workerRef = useRef<Worker | null>(null);
  const parseRequestIdRef = useRef(0);
  const searchRequestIdRef = useRef(0);
  const pendingParseRef = useRef<string | null>(null);

  const [parsed, setParsed] = useState<ParsedDocumentState>(EMPTY_PARSED_STATE);
  const [isParsing, setIsParsing] = useState(false);

  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const runParse = useCallback((raw: string) => {
    if (!raw.trim()) {
      parseRequestIdRef.current++;
      pendingParseRef.current = null;
      setParsed(EMPTY_PARSED_STATE);
      setIsParsing(false);
      return;
    }

    // Small documents parse synchronously in <1ms and still prime worker cache if ready
    if (raw.length < SYNC_PARSE_THRESHOLD) {
      const id = ++parseRequestIdRef.current;
      const syncResult = parseAndInspectJson(raw);
      setParsed(syncResult);
      setIsParsing(false);
      if (workerRef.current) {
        const msg: JsonWorkerRequest = { id, type: "parse", raw };
        workerRef.current.postMessage(msg);
      }
      return;
    }

    if (!workerRef.current) {
      pendingParseRef.current = raw;
      setIsParsing(true);
      return;
    }

    const id = ++parseRequestIdRef.current;
    pendingParseRef.current = null;
    setIsParsing(true);
    const msg: JsonWorkerRequest = { id, type: "parse", raw };
    workerRef.current.postMessage(msg);
  }, []);

  useEffect(() => {
    if (typeof Worker === "undefined") {
      return;
    }

    const worker = new Worker(new URL("./json.worker.ts", import.meta.url), {
      type: "module",
    });
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<JsonWorkerResponse>) => {
      const msg = event.data;
      if (msg.type === "parse") {
        if (msg.id === parseRequestIdRef.current) {
          setParsed(msg.result);
          setIsParsing(false);
        }
        return;
      }

      if (msg.type === "search") {
        if (msg.id === searchRequestIdRef.current) {
          setSearchMatches(msg.matches);
          setSearchError(msg.error);
          setIsSearching(false);
        }
      }
    };

    worker.onerror = () => {
      // Fall back to synchronous parse if worker fails to load
      if (pendingParseRef.current !== null) {
        const fallbackRaw = pendingParseRef.current;
        pendingParseRef.current = null;
        setParsed(parseAndInspectJson(fallbackRaw));
      }
      setIsParsing(false);
      setIsSearching(false);
    };

    if (pendingParseRef.current !== null) {
      const queued = pendingParseRef.current;
      pendingParseRef.current = null;
      const id = ++parseRequestIdRef.current;
      worker.postMessage({ id, type: "parse", raw: queued } satisfies JsonWorkerRequest);
    }

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  const runSearch = useCallback(
    (
      data: JsonValue | undefined,
      hasData: boolean,
      rawLength: number,
      options: SearchOptions,
      sortOrder: SortOrder,
    ) => {
      if (!hasData || !options.query.trim()) {
        searchRequestIdRef.current++;
        setSearchMatches([]);
        setSearchError(null);
        setIsSearching(false);
        return;
      }

      if (rawLength < SYNC_SEARCH_THRESHOLD || !workerRef.current) {
        searchRequestIdRef.current++;
        const { matches, error } = searchJsonTree(
          data as JsonValue,
          options,
          sortOrder,
        );
        setSearchMatches(matches);
        setSearchError(error);
        setIsSearching(false);
        return;
      }

      const id = ++searchRequestIdRef.current;
      setIsSearching(true);
      workerRef.current.postMessage({
        id,
        type: "search",
        options,
        sortOrder,
      } satisfies JsonWorkerRequest);
    },
    [],
  );

  return {
    parsed,
    isParsing,
    runParse,
    searchMatches,
    searchError,
    isSearching,
    runSearch,
  };
}
