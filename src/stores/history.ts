import { create } from "zustand";
import type { HistoryEntry } from "../types/collections";
import { ipc, isTauri, toIpcError } from "../lib/ipc";

const PAGE = 100;

interface HistoryState {
  entries: HistoryEntry[];
  loaded: boolean;
  hasMore: boolean;
  error: string | null;
  /** Reloads the first page (only once the panel has been opened). */
  refresh: () => Promise<void>;
  load: () => Promise<void>;
  loadMore: () => Promise<void>;
  remove: (id: number) => Promise<void>;
  clear: () => Promise<void>;
}

export const useHistory = create<HistoryState>()((set, get) => ({
  entries: [],
  loaded: false,
  hasMore: false,
  error: null,

  load: async () => {
    if (!isTauri()) {
      set({ loaded: true });
      return;
    }
    try {
      const entries = await ipc.listHistory(null, PAGE);
      set({ entries, loaded: true, hasMore: entries.length === PAGE, error: null });
    } catch (e) {
      set({ loaded: true, error: toIpcError(e).message });
    }
  },

  refresh: async () => {
    if (get().loaded) await get().load();
  },

  loadMore: async () => {
    const last = get().entries.at(-1);
    if (!last) return;
    const more = await ipc.listHistory(last.id, PAGE);
    set((s) => ({ entries: [...s.entries, ...more], hasMore: more.length === PAGE }));
  },

  remove: async (id) => {
    await ipc.deleteHistoryEntry(id);
    set((s) => ({ entries: s.entries.filter((e) => e.id !== id) }));
  },

  clear: async () => {
    await ipc.clearHistory();
    set({ entries: [], hasMore: false });
  },
}));
