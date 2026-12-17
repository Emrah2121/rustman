import { create } from "zustand";

/** Tabs whose request is being written to the database right now. */
interface SavingState {
  saving: Record<string, true>;
  start: (tabId: string) => void;
  finish: (tabId: string) => void;
}

export const useSaving = create<SavingState>()((set) => ({
  saving: {},
  start: (tabId) => set((s) => ({ saving: { ...s.saving, [tabId]: true } })),
  finish: (tabId) =>
    set((s) => {
      const next = { ...s.saving };
      delete next[tabId];
      return { saving: next };
    }),
}));
