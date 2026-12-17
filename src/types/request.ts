export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

export interface KeyValue {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
  /** Form-data only: a "file" row sends the file at the path in `value`. */
  type?: "text" | "file";
}

export type AuthType = "none" | "basic" | "bearer" | "apikey";

export interface RequestAuth {
  type: AuthType;
  basic: { username: string; password: string };
  bearer: { token: string };
  apiKey: { key: string; value: string; addTo: "header" | "query" };
}

export type BodyMode = "none" | "json" | "text" | "form-urlencoded" | "form-data" | "binary";

export interface RequestBody {
  mode: BodyMode;
  /** Used by the `json` and `text` modes. */
  raw: string;
  /** Used by the `form-urlencoded` and `form-data` modes. */
  form: KeyValue[];
  /** Used by the `binary` mode: path of the file sent as the body. */
  binaryPath: string;
}

/** An editable request open in a tab. */
export interface RequestDraft {
  id: string;
  name: string;
  method: HttpMethod;
  url: string;
  params: KeyValue[];
  headers: KeyValue[];
  auth: RequestAuth;
  body: RequestBody;
  description: string;
  /** Id of the saved request this tab edits, or null for an unsaved request. */
  savedId: string | null;
  /** Snapshot of the content when it was opened or last saved; used to detect unsaved changes. */
  baseline: string;
}
