export interface HeaderPair {
  name: string;
  value: string;
}

export interface Cookie {
  name: string;
  value: string;
  domain: string | null;
  path: string | null;
  expires: string | null;
  maxAge: string | null;
  httpOnly: boolean;
  secure: boolean;
  sameSite: string | null;
}

export type BodyLanguage = "json" | "html" | "xml" | "text";

export type ResponseBody =
  | { kind: "empty" }
  | { kind: "text"; text: string; pretty: string | null; language: BodyLanguage; truncated: boolean }
  | { kind: "binary"; truncated: boolean };

export interface HttpResponseData {
  /** Used to save the body to a file while it is still held by the backend. */
  id: string;
  status: number;
  statusText: string;
  httpVersion: string;
  url: string;
  contentType: string | null;
  headers: HeaderPair[];
  cookies: Cookie[];
  body: ResponseBody;
  timing: { headersMs: number; totalMs: number };
  size: { headersBytes: number; bodyBytes: number };
}

/** Request payload understood by the Rust `send_request` command. */
export interface HttpRequestSpec {
  method: string;
  url: string;
  headers: { key: string; value: string; enabled: boolean }[];
  auth:
    | { type: "none" }
    | { type: "basic"; username: string; password: string }
    | { type: "bearer"; token: string }
    | { type: "apikey"; key: string; value: string; addTo: "header" | "query" };
  body:
    | { mode: "none" }
    | { mode: "json" | "text"; text: string }
    | { mode: "form-urlencoded"; fields: { key: string; value: string; enabled: boolean }[] }
    | { mode: "form-data"; fields: { key: string; value: string; enabled: boolean; type: "text" | "file" }[] }
    | { mode: "binary"; path: string };
  options: { timeoutMs: number; followRedirects: boolean };
}
