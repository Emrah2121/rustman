import type { KeyValue } from "../types/request";
import { newId } from "./id";

/**
 * The URL is the source of truth for query parameters; the Params table is an
 * editor for it. Values are kept exactly as typed (no decoding/encoding) so
 * editing one side never rewrites the other unexpectedly.
 */

function splitUrl(url: string): { base: string; query: string | null; hash: string } {
  const hashIndex = url.indexOf("#");
  const hash = hashIndex === -1 ? "" : url.slice(hashIndex);
  const withoutHash = hashIndex === -1 ? url : url.slice(0, hashIndex);
  const q = withoutHash.indexOf("?");
  if (q === -1) return { base: withoutHash, query: null, hash };
  return { base: withoutHash.slice(0, q), query: withoutHash.slice(q + 1), hash };
}

export function parseQuery(url: string): { key: string; value: string }[] {
  const { query } = splitUrl(url);
  if (!query) return [];
  return query
    .split("&")
    .filter((part) => part !== "")
    .map((part) => {
      const eq = part.indexOf("=");
      return eq === -1 ? { key: part, value: "" } : { key: part.slice(0, eq), value: part.slice(eq + 1) };
    });
}

/** Rewrites the query string of `url` from the enabled params. */
export function buildUrl(url: string, params: KeyValue[]): string {
  const { base, hash } = splitUrl(url);
  const query = params
    .filter((p) => p.enabled && p.key !== "")
    .map((p) => (p.value === "" ? p.key : `${p.key}=${p.value}`))
    .join("&");
  return `${base}${query ? `?${query}` : ""}${hash}`;
}

/**
 * Params after the URL was edited: enabled rows mirror the URL query (row ids
 * are reused by position to keep focus stable); disabled rows are kept.
 */
export function paramsFromUrl(url: string, previous: KeyValue[]): KeyValue[] {
  const enabledPrev = previous.filter((p) => p.enabled);
  const parsed = parseQuery(url).map((q, i) => ({
    id: enabledPrev[i]?.id ?? newId(),
    key: q.key,
    value: q.value,
    enabled: true,
  }));
  return [...parsed, ...previous.filter((p) => !p.enabled)];
}
