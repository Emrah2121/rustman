import type { HttpMethod, KeyValue, RequestDraft } from "../types/request";
import { HTTP_METHODS } from "../types/request";
import type { RequestData, SavedRequest, SaveRequestInput } from "../types/collections";
import type { HttpRequestSpec } from "../types/response";
import { createRequestDraft, draftContent } from "./request";
import { newId } from "./id";
import { paramsFromUrl } from "./urlParams";

function asMethod(method: string): HttpMethod {
  const m = method.toUpperCase();
  return (HTTP_METHODS as readonly string[]).includes(m) ? (m as HttpMethod) : "GET";
}

export function draftData(d: RequestDraft): RequestData {
  return { params: d.params, headers: d.headers, auth: d.auth, body: d.body, description: d.description };
}

export function toSaveInput(
  d: RequestDraft,
  location: { collectionId: string; folderId: string | null; name: string } | null,
): SaveRequestInput {
  return {
    id: location ? null : d.savedId,
    collectionId: location?.collectionId ?? "",
    folderId: location?.folderId ?? null,
    name: location?.name ?? d.name,
    method: d.method,
    url: d.url,
    data: draftData(d),
  };
}

const withIds = (rows: KeyValue[]) => rows.map((r) => ({ ...r, id: r.id || newId() }));

/** Opens a saved request as a clean (not dirty) draft. */
export function draftFromSaved(saved: SavedRequest): RequestDraft {
  const base = createRequestDraft();
  const draft: RequestDraft = {
    ...base,
    name: saved.name,
    method: asMethod(saved.method),
    url: saved.url,
    params: withIds(saved.data.params ?? []),
    headers: withIds(saved.data.headers ?? []),
    auth: { ...base.auth, ...saved.data.auth },
    body: { ...base.body, ...saved.data.body, form: withIds(saved.data.body?.form ?? []) },
    description: saved.data.description ?? "",
    savedId: saved.id,
  };
  draft.baseline = draftContent(draft);
  return draft;
}

/** Re-creates an editable draft from a history entry (secrets were removed). */
export function draftFromSpec(spec: HttpRequestSpec): RequestDraft {
  const base = createRequestDraft();
  const auth = { ...base.auth };
  switch (spec.auth.type) {
    case "basic":
      auth.type = "basic";
      auth.basic = { username: spec.auth.username, password: spec.auth.password };
      break;
    case "bearer":
      auth.type = "bearer";
      auth.bearer = { token: spec.auth.token };
      break;
    case "apikey":
      auth.type = "apikey";
      auth.apiKey = { key: spec.auth.key, value: spec.auth.value, addTo: spec.auth.addTo };
      break;
  }
  const body = { ...base.body };
  if (spec.body.mode === "json" || spec.body.mode === "text") {
    body.mode = spec.body.mode;
    body.raw = spec.body.text;
  } else if (spec.body.mode === "form-urlencoded" || spec.body.mode === "form-data") {
    body.mode = spec.body.mode;
    body.form = spec.body.fields.map((f) => ({ ...f, id: newId() }));
  } else if (spec.body.mode === "binary") {
    body.mode = "binary";
    body.binaryPath = spec.body.path;
  }
  return createRequestDraft({
    method: asMethod(spec.method),
    url: spec.url,
    params: paramsFromUrl(spec.url, []),
    headers: spec.headers.map((h) => ({ ...h, id: newId() })),
    auth,
    body,
  });
}
