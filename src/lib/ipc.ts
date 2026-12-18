/**
 * Typed wrappers around Tauri commands. This is the only module that calls
 * `invoke`, so the frontend/backend contract lives in one place.
 */
import { invoke } from "@tauri-apps/api/core";
import type { HttpRequestSpec, HttpResponseData } from "../types/response";
import type { ImportCollection } from "./importers/types";
import type {
  AppSettings,
  CollectionTree,
  Environment,
  Variable,
  Folder,
  HistoryEntry,
  SavedRequest,
  SaveRequestInput,
} from "../types/collections";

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
  /** Opens the system file picker; resolves to null when cancelled. */
  pickFile: () => invoke<string | null>("pick_file"),
  /** Asks where to save a response body; resolves to the path, or null when cancelled. */
  saveResponse: (responseId: string, fileName: string) =>
    invoke<string | null>("save_response", { responseId, fileName }),
  /** Asks where to save a text file (e.g. an exported collection); resolves to the path, or null when cancelled. */
  saveTextFile: (fileName: string, contents: string) =>
    invoke<string | null>("save_text_file", { fileName, contents }),

  listEnvironments: () => invoke<Environment[]>("list_environments"),
  createEnvironment: (name: string, variables: Variable[] = []) =>
    invoke<Environment>("create_environment", { name, variables }),
  updateEnvironment: (id: string, name: string, variables: Variable[]) =>
    invoke<Environment>("update_environment", { id, name, variables }),
  deleteEnvironment: (id: string) => invoke<void>("delete_environment", { id }),
  duplicateEnvironment: (id: string) => invoke<Environment>("duplicate_environment", { id }),

  listCollections: () => invoke<CollectionTree[]>("list_collections"),
  createCollection: (name: string) => invoke<{ id: string; name: string }>("create_collection", { name }),
  renameCollection: (id: string, name: string) => invoke<void>("rename_collection", { id, name }),
  deleteCollection: (id: string) => invoke<void>("delete_collection", { id }),
  createFolder: (collectionId: string, parentId: string | null, name: string) =>
    invoke<Folder>("create_folder", { collectionId, parentId, name }),
  renameFolder: (id: string, name: string) => invoke<void>("rename_folder", { id, name }),
  deleteFolder: (id: string) => invoke<void>("delete_folder", { id }),
  getRequest: (id: string) => invoke<SavedRequest>("get_request", { id }),
  saveRequest: (input: SaveRequestInput) => invoke<SavedRequest>("save_request", { input }),
  renameRequest: (id: string, name: string) => invoke<void>("rename_request", { id, name }),
  duplicateRequest: (id: string) => invoke<SavedRequest>("duplicate_request", { id }),
  /** Moves a request into a folder, before `beforeId` (null = at the end). */
  moveRequest: (id: string, collectionId: string, folderId: string | null, beforeId: string | null = null) =>
    invoke<void>("move_request", { id, collectionId, folderId, beforeId }),
  deleteRequest: (id: string) => invoke<void>("delete_request", { id }),
  /** Creates a collection with all its folders and requests in one transaction. */
  importCollection: (collection: ImportCollection) =>
    invoke<{ id: string; name: string }>("import_collection", { collection }),

  listHistory: (before: number | null, limit = 100) => invoke<HistoryEntry[]>("list_history", { before, limit }),
  getHistoryRequest: (id: number) => invoke<HttpRequestSpec>("get_history_request", { id }),
  deleteHistoryEntry: (id: number) => invoke<void>("delete_history_entry", { id }),
  clearHistory: () => invoke<void>("clear_history"),

  getSettings: () => invoke<AppSettings>("get_settings"),
  updateSettings: (settings: AppSettings) => invoke<AppSettings>("update_settings", { settings }),
};
