import { create } from "zustand";
import type { CollectionTree } from "../types/collections";
import { ipc, isTauri, toIpcError } from "../lib/ipc";

const EXPANDED_KEY = "rustman.expanded";

function readExpanded(): Record<string, true> {
  try {
    return JSON.parse(localStorage.getItem(EXPANDED_KEY) ?? "{}");
  } catch {
    return {};
  }
}

interface CollectionsState {
  trees: CollectionTree[];
  loaded: boolean;
  error: string | null;
  /** Ids of expanded collections and folders. */
  expanded: Record<string, true>;
  load: () => Promise<void>;
  toggle: (id: string) => void;
  expand: (...ids: string[]) => void;
}

export const useCollections = create<CollectionsState>()((set, get) => ({
  trees: [],
  loaded: false,
  error: null,
  expanded: readExpanded(),

  load: async () => {
    if (!isTauri()) {
      set({ loaded: true });
      return;
    }
    try {
      set({ trees: await ipc.listCollections(), loaded: true, error: null });
    } catch (e) {
      set({ loaded: true, error: toIpcError(e).message });
    }
  },

  toggle: (id) => {
    const expanded = { ...get().expanded };
    if (expanded[id]) delete expanded[id];
    else expanded[id] = true;
    set({ expanded });
    localStorage.setItem(EXPANDED_KEY, JSON.stringify(expanded));
  },

  expand: (...ids) => {
    const expanded = { ...get().expanded };
    for (const id of ids) expanded[id] = true;
    set({ expanded });
    localStorage.setItem(EXPANDED_KEY, JSON.stringify(expanded));
  },
}));
