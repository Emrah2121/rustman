import type { KeyValue, RequestDraft } from "../types/request";
import { newId } from "./id";

export function emptyKeyValue(): KeyValue {
  return { id: newId(), key: "", value: "", enabled: true };
}

export function createRequestDraft(overrides: Partial<RequestDraft> = {}): RequestDraft {
  return {
    id: newId(),
    name: "Untitled request",
    method: "GET",
    url: "",
    params: [],
    headers: [],
    auth: {
      type: "none",
      basic: { username: "", password: "" },
      bearer: { token: "" },
      apiKey: { key: "", value: "", addTo: "header" },
    },
    body: { mode: "none", raw: "", form: [] },
    description: "",
    ...overrides,
  };
}

/** Number of rows that would actually be sent (enabled and with a key). */
export function activeCount(rows: KeyValue[]): number {
  let n = 0;
  for (const r of rows) if (r.enabled && r.key.trim() !== "") n++;
  return n;
}

/** Label shown on a tab: the request name, or the URL for unnamed requests. */
export function tabLabel(req: Pick<RequestDraft, "name" | "url">): string {
  if (req.name !== "Untitled request") return req.name;
  const url = req.url.trim();
  return url === "" ? req.name : url.replace(/^https?:\/\//i, "");
}
