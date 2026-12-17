import type { RequestData, Variable } from "../../types/collections";
import type { HttpRequestSpec } from "../../types/response";
import type { KeyValue, RequestAuth } from "../../types/request";
import { newId } from "../id";
import { paramsFromUrl } from "../urlParams";

export type ImportItem =
  | { kind: "folder"; name: string; items: ImportItem[] }
  | { kind: "request"; name: string; method: string; url: string; data: RequestData };

/** Collection payload understood by the Rust `import_collection` command. */
export interface ImportCollection {
  name: string;
  description: string;
  items: ImportItem[];
}

export interface ImportedEnvironment {
  name: string;
  variables: Variable[];
}

export type ImportResult =
  | { type: "curl"; spec: HttpRequestSpec }
  | {
      type: "collection";
      format: string;
      collection: ImportCollection;
      /** Variables that came with the collection, imported as an environment. */
      environment: ImportedEnvironment | null;
      warnings: string[];
    }
  | { type: "environment"; format: string; environment: ImportedEnvironment };

export const noAuth = (): RequestAuth => ({
  type: "none",
  basic: { username: "", password: "" },
  bearer: { token: "" },
  apiKey: { key: "", value: "", addTo: "header" },
});

export function emptyData(): RequestData {
  return {
    params: [],
    headers: [],
    auth: noAuth(),
    body: { mode: "none", raw: "", form: [], binaryPath: "" },
    description: "",
  };
}

export function row(key: string, value: string, enabled = true, type?: "text" | "file"): KeyValue {
  return { id: newId(), key, value, enabled, ...(type ? { type } : {}) };
}

/** Query params for the editor, taken from the URL. */
export function paramsOf(url: string): KeyValue[] {
  return paramsFromUrl(url, []);
}

export function variable(key: string, value: string, secret = false, enabled = true): Variable {
  return { id: newId(), key, value, enabled, secret };
}

/** Counts requests in a tree. */
export function countRequests(items: ImportItem[]): number {
  let n = 0;
  for (const i of items) n += i.kind === "request" ? 1 : countRequests(i.items);
  return n;
}

export const str = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));
export const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
