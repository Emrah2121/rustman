import { create } from "zustand";
import type { Environment, Variable } from "../types/collections";
import { ipc, isTauri, toIpcError } from "../lib/ipc";
import { useSettings } from "./settings";

interface EnvironmentsState {
  list: Environment[];
  loaded: boolean;
  /** Environment open in the editor, if any. */
  editingId: string | null;
  load: () => Promise<void>;
  create: (name: string) => Promise<Environment>;
  save: (id: string, name: string, variables: Variable[]) => Promise<Environment>;
  remove: (id: string) => Promise<void>;
  duplicate: (id: string) => Promise<Environment>;
  edit: (id: string | null) => void;
}

function fail(e: unknown): never {
  throw new Error(toIpcError(e).message);
}

const sorted = (list: Environment[]) =>
  [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) || a.createdAt - b.createdAt);

export const useEnvironments = create<EnvironmentsState>()((set, get) => ({
  list: [],
  loaded: false,
  editingId: null,

  load: async () => {
    if (!isTauri()) {
      set({ loaded: true });
      return;
    }
    try {
      set({ list: await ipc.listEnvironments(), loaded: true });
    } catch (e) {
      set({ loaded: true });
      fail(e);
    }
  },

  create: async (name) => {
    const env = await ipc.createEnvironment(name).catch(fail);
    set({ list: sorted([...get().list, env]) });
    return env;
  },

  save: async (id, name, variables) => {
    const env = await ipc.updateEnvironment(id, name, variables).catch(fail);
    set({ list: sorted(get().list.map((e) => (e.id === id ? env : e))) });
    return env;
  },

  remove: async (id) => {
    await ipc.deleteEnvironment(id).catch(fail);
    set((s) => ({ list: s.list.filter((e) => e.id !== id), editingId: s.editingId === id ? null : s.editingId }));
    // The backend clears the selection when the active environment is deleted.
    const settings = useSettings.getState();
    if (settings.settings.activeEnvironmentId === id) await settings.load();
  },

  duplicate: async (id) => {
    const env = await ipc.duplicateEnvironment(id).catch(fail);
    set({ list: sorted([...get().list, env]) });
    return env;
  },

  edit: (id) => set({ editingId: id }),
}));

/** Selects the environment applied to requests (null for none). */
export async function setActiveEnvironment(id: string | null): Promise<void> {
  await useSettings.getState().update({ activeEnvironmentId: id });
}
