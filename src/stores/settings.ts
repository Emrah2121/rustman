import { create } from "zustand";
import type { AppSettings } from "../types/collections";
import { ipc, isTauri, toIpcError } from "../lib/ipc";
import { useTheme } from "./theme";

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "light",
  historyEnabled: true,
  timeoutMs: 30_000,
  followRedirects: true,
  activeEnvironmentId: null,
  autoSave: false,
};

interface SettingsState {
  settings: AppSettings;
  load: () => Promise<void>;
  /** Saves a change; throws the backend error message if it is rejected. */
  update: (patch: Partial<AppSettings>) => Promise<void>;
  /** Applies a theme immediately and persists it. */
  setTheme: (theme: AppSettings["theme"]) => void;
}

export const useSettings = create<SettingsState>()((set, get) => ({
  settings: DEFAULT_SETTINGS,

  load: async () => {
    if (!isTauri()) return;
    const settings = await ipc.getSettings();
    set({ settings });
    // The database is the source of truth; localStorage only avoids a flash
    // of the wrong theme at startup.
    if (useTheme.getState().theme !== settings.theme) useTheme.getState().setTheme(settings.theme);
  },

  setTheme: (theme) => {
    useTheme.getState().setTheme(theme);
    void get().update({ theme }).catch(() => {});
  },

  update: async (patch) => {
    const next = { ...get().settings, ...patch };
    if (!isTauri()) {
      set({ settings: next });
      return;
    }
    try {
      set({ settings: await ipc.updateSettings(next) });
    } catch (e) {
      throw new Error(toIpcError(e).message);
    }
  },
}));
