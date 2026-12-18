import type { KeyValue, RequestAuth } from "../../types/request";
import type { CollectionTree, SavedRequest } from "../../types/collections";

/**
 * Turns a collection into a Postman Collection v2.1 file, which Rustman,
 * Postman and most other API clients can import.
 */

export const POSTMAN_SCHEMA = "https://schema.getpostman.com/json/collection/v2.1.0/collection.json";

type Json = Record<string, unknown>;

export interface ExportOptions {
  /** When false, passwords, tokens and API key values are written blank. */
  includeSecrets: boolean;
}

/** Whether any request carries an auth secret worth asking about. */
export function hasSecrets(requests: SavedRequest[]): boolean {
  return requests.some(({ data: { auth } }) => {
    if (auth.type === "basic") return !!auth.basic.password;
    if (auth.type === "bearer") return !!auth.bearer.token;
    if (auth.type === "apikey") return !!auth.apiKey.value;
    return false;
  });
}

const pairs = (rows: KeyValue[]) =>
  rows
    .filter((r) => r.key || r.value)
    .map((r) => ({ key: r.key, value: r.value, ...(r.enabled ? {} : { disabled: true }) }));

function auth(a: RequestAuth, secrets: boolean): Json {
  const s = (v: string) => (secrets ? v : "");
  const list = (o: Record<string, string>) => Object.entries(o).map(([key, value]) => ({ key, value, type: "string" }));
  switch (a.type) {
    case "basic":
      return { type: "basic", basic: list({ username: a.basic.username, password: s(a.basic.password) }) };
    case "bearer":
      return { type: "bearer", bearer: list({ token: s(a.bearer.token) }) };
    case "apikey":
      return { type: "apikey", apikey: list({ key: a.apiKey.key, value: s(a.apiKey.value), in: a.apiKey.addTo }) };
    default:
      return { type: "noauth" };
  }
}

function body(r: SavedRequest): Json | undefined {
  const b = r.data.body;
  switch (b.mode) {
    case "json":
      return { mode: "raw", raw: b.raw, options: { raw: { language: "json" } } };
    case "text":
      return { mode: "raw", raw: b.raw, options: { raw: { language: "text" } } };
    case "form-urlencoded":
      return { mode: "urlencoded", urlencoded: pairs(b.form) };
    case "form-data":
      return {
        mode: "formdata",
        formdata: b.form
          .filter((f) => f.key || f.value)
          .map((f) =>
            f.type === "file"
              ? { key: f.key, type: "file", src: f.value, ...(f.enabled ? {} : { disabled: true }) }
              : { key: f.key, value: f.value, type: "text", ...(f.enabled ? {} : { disabled: true }) },
          ),
      };
    case "binary":
      return { mode: "file", file: { src: b.binaryPath } };
    default:
      return undefined;
  }
}

function requestItem(r: SavedRequest, opts: ExportOptions): Json {
  const request: Json = {
    method: r.method,
    header: pairs(r.data.headers),
    // The raw URL holds the enabled params; `query` also keeps disabled ones.
    url: { raw: r.url, ...(r.data.params.length ? { query: pairs(r.data.params) } : {}) },
    auth: auth(r.data.auth, opts.includeSecrets),
  };
  const b = body(r);
  if (b) request.body = b;
  if (r.data.description) request.description = r.data.description;
  return { name: r.name, request };
}

export function toPostmanCollection(tree: CollectionTree, requests: SavedRequest[], opts: ExportOptions): Json {
  const byId = new Map(requests.map((r) => [r.id, r]));
  const items = (folderId: string | null): Json[] => [
    ...tree.folders
      .filter((f) => f.parentId === folderId)
      .map((f) => ({ name: f.name, item: items(f.id) })),
    ...tree.requests
      .filter((r) => r.folderId === folderId && byId.has(r.id))
      .map((r) => requestItem(byId.get(r.id)!, opts)),
  ];
  return {
    info: {
      name: tree.name,
      ...(tree.description ? { description: tree.description } : {}),
      schema: POSTMAN_SCHEMA,
    },
    item: items(null),
  };
}

/** A file name for the export, e.g. "My API.postman_collection.json". */
export function exportFileName(name: string): string {
  const base = name.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim() || "collection";
  return `${base}.postman_collection.json`;
}
