import { create } from "zustand";
import { isTauri } from "../lib/ipc";
import type { Update } from "@tauri-apps/plugin-updater";

export type UpdateStatus =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "upToDate" }
  | { state: "available"; version: string; notes: string; date: string | null }
  | { state: "downloading"; version: string; downloaded: number; total: number | null }
  | { state: "installing"; version: string }
  | { state: "error"; message: string };

interface UpdaterState {
  status: UpdateStatus;
  dialogOpen: boolean;
  /** Asks GitHub for a newer signed release. `quiet` hides "up to date" and errors. */
  check: (quiet?: boolean) => Promise<void>;
  /** Downloads, verifies the signature, installs and restarts. */
  install: () => Promise<void>;
  openDialog: () => void;
  closeDialog: () => void;
}

// The Update handle holds a native resource; keep it outside React state.
let pending: Update | null = null;
// Versions already announced with the popup in this session ("Later" is respected).
const announced = new Set<string>();

function message(err: unknown): string {
  if (err instanceof Error) return err.message;
  return typeof err === "string" ? err : "The update could not be completed.";
}

export const useUpdater = create<UpdaterState>()((set, get) => ({
  status: { state: "idle" },
  dialogOpen: false,

  check: async (quiet = false) => {
    if (!isTauri()) return;
    const busy = get().status.state;
    if (busy === "checking" || busy === "downloading" || busy === "installing") return;
    set({ status: { state: "checking" } });
    try {
      // Loaded on demand so the updater code is not part of startup.
      const { check } = await import("@tauri-apps/plugin-updater");
      const update = await check();
      if (pending) void pending.close();
      pending = update;
      if (update) {
        // Background checks pop the dialog up once per new version.
        const popup = quiet && !announced.has(update.version);
        announced.add(update.version);
        set({
          status: { state: "available", version: update.version, notes: update.body ?? "", date: update.date ?? null },
          ...(popup ? { dialogOpen: true } : {}),
        });
      } else {
        set({ status: quiet ? { state: "idle" } : { state: "upToDate" } });
      }
    } catch (err) {
      set({ status: quiet ? { state: "idle" } : { state: "error", message: message(err) } });
    }
  },

  install: async () => {
    const update = pending;
    if (!update) return;
    const version = update.version;
    let downloaded = 0;
    let total: number | null = null;
    set({ status: { state: "downloading", version, downloaded, total } });
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") total = event.data.contentLength ?? null;
        else if (event.event === "Progress") downloaded += event.data.chunkLength;
        else if (event.event === "Finished") {
          set({ status: { state: "installing", version } });
          return;
        }
        set({ status: { state: "downloading", version, downloaded, total } });
      });
      set({ status: { state: "installing", version } });
      // On Windows the installer closes the app itself; elsewhere restart it.
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    } catch (err) {
      set({ status: { state: "error", message: message(err) } });
    }
  },

  openDialog: () => set({ dialogOpen: true }),
  closeDialog: () => set({ dialogOpen: false }),
}));
