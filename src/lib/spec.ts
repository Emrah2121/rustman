import type { RequestDraft } from "../types/request";
import type { HttpRequestSpec } from "../types/response";
import type { AppSettings } from "../types/collections";
import { DEFAULT_SETTINGS } from "../stores/settings";

/** Converts an editor draft into the payload for the Rust HTTP engine. */
export function toSpec(draft: RequestDraft, settings: AppSettings = DEFAULT_SETTINGS): HttpRequestSpec {
  const rows = (list: RequestDraft["headers"]) =>
    list.map(({ key, value, enabled }) => ({ key, value, enabled }));

  let auth: HttpRequestSpec["auth"];
  switch (draft.auth.type) {
    case "basic":
      auth = { type: "basic", ...draft.auth.basic };
      break;
    case "bearer":
      auth = { type: "bearer", token: draft.auth.bearer.token };
      break;
    case "apikey":
      auth = { type: "apikey", ...draft.auth.apiKey };
      break;
    default:
      auth = { type: "none" };
  }

  let body: HttpRequestSpec["body"];
  switch (draft.body.mode) {
    case "json":
    case "text":
      body = { mode: draft.body.mode, text: draft.body.raw };
      break;
    case "form-urlencoded":
      body = { mode: "form-urlencoded", fields: rows(draft.body.form) };
      break;
    case "form-data":
      body = {
        mode: "form-data",
        fields: draft.body.form.map(({ key, value, enabled, type }) => ({ key, value, enabled, type: type ?? "text" })),
      };
      break;
    case "binary":
      body = { mode: "binary", path: draft.body.binaryPath };
      break;
    default:
      body = { mode: "none" };
  }

  return {
    method: draft.method,
    url: draft.url,
    headers: rows(draft.headers),
    auth,
    body,
    options: { timeoutMs: settings.timeoutMs, followRedirects: settings.followRedirects },
  };
}
