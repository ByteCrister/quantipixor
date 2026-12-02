import { parseAndInspectJson } from "../lib/jsonParser";
import { searchJsonTree } from "../lib/jsonTree";
import type {
  JsonValue,
  ParsedDocumentState,
  SearchMatch,
  SearchOptions,
  SortOrder,
} from "../lib/types";

export type JsonWorkerRequest =
  | { id: number; type: "parse"; raw: string }
  | {
      id: number;
      type: "search";
      options: SearchOptions;
      sortOrder: SortOrder;
    };

export type JsonWorkerResponse =
  | { id: number; type: "parse"; result: ParsedDocumentState }
  | {
      id: number;
      type: "search";
      matches: SearchMatch[];
      error: string | null;
    };

let cachedData: JsonValue | undefined;
let hasCachedData = false;

self.onmessage = (event: MessageEvent<JsonWorkerRequest>) => {
  const msg = event.data;
  if (msg.type === "parse") {
    const result = parseAndInspectJson(msg.raw);
    if (result.status === "valid") {
      cachedData = result.data;
      hasCachedData = true;
    } else {
      cachedData = undefined;
      hasCachedData = false;
    }
    const response: JsonWorkerResponse = { id: msg.id, type: "parse", result };
    self.postMessage(response);
    return;
  }

  if (msg.type === "search") {
    if (!hasCachedData) {
      const response: JsonWorkerResponse = {
        id: msg.id,
        type: "search",
        matches: [],
        error: null,
      };
      self.postMessage(response);
      return;
    }
    const { matches, error } = searchJsonTree(
      cachedData as JsonValue,
      msg.options,
      msg.sortOrder,
    );
    const response: JsonWorkerResponse = {
      id: msg.id,
      type: "search",
      matches,
      error,
    };
    self.postMessage(response);
  }
};
