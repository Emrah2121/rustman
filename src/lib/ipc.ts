/**
 * Typed wrappers around Tauri commands. This is the only module that calls
 * `invoke`, so the frontend/backend contract lives in one place.
 */
import { invoke } from "@tauri-apps/api/core";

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

export function errorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err && typeof err === "object" && "message" in err) return String((err as IpcError).message);
  return "Unknown error";
}

export const ipc = {
  appInfo: () => invoke<AppInfo>("app_info"),
};
