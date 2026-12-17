/**
 * Typed wrappers around Tauri commands. This is the only module that calls
 * `invoke`, so the frontend/backend contract lives in one place.
 */
import { invoke } from "@tauri-apps/api/core";
import type { HttpRequestSpec, HttpResponseData } from "../types/response";

export interface AppInfo {
  name: string;
  version: string;
  tauriVersion: string;
  platform: string;
  arch: string;
  dataDir: string;
}

/** Error shape produced by the Rust `AppError` serialiser. */
export interface IpcError {
  kind: string;
  message: string;
}

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function toIpcError(err: unknown): IpcError {
  if (err && typeof err === "object" && "kind" in err && "message" in err) {
    return { kind: String((err as IpcError).kind), message: String((err as IpcError).message) };
  }
  if (typeof err === "string") return { kind: "internal", message: err };
  if (err instanceof Error) return { kind: "internal", message: err.message };
  return { kind: "internal", message: "Unknown error" };
}

export function errorMessage(err: unknown): string {
  return toIpcError(err).message;
}

export const ipc = {
  appInfo: () => invoke<AppInfo>("app_info"),
  sendRequest: (requestId: string, request: HttpRequestSpec) =>
    invoke<HttpResponseData>("send_request", { requestId, request }),
  cancelRequest: (requestId: string) => invoke<boolean>("cancel_request", { requestId }),
};
