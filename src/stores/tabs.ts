import { create } from "zustand";
import type { RequestDraft } from "../types/request";
import { createRequestDraft, draftContent } from "../lib/request";

interface TabsState {
  tabs: RequestDraft[];
  activeId: string;
  newTab: () => void;
  /** Opens a draft in a new tab, or in place of the active tab if that one is empty and untouched. */
  openDraft: (draft: RequestDraft) => void;
  closeTab: (id: string) => void;
  setActive: (id: string) => void;
  /** Replace fields of a request draft. */
  update: (id: string, patch: Partial<RequestDraft>) => void;
}

const first = createRequestDraft();

export const useTabs = create<TabsState>()((set) => ({
  tabs: [first],
  activeId: first.id,

  newTab: () =>
    set((s) => {
      const tab = createRequestDraft();
      return { tabs: [...s.tabs, tab], activeId: tab.id };
    }),

  openDraft: (draft) =>
    set((s) => {
      const active = s.tabs.find((t) => t.id === s.activeId);
      const pristine =
        active && active.savedId === null && active.url === "" && draftContent(active) === active.baseline;
      if (pristine) {
        return { tabs: s.tabs.map((t) => (t.id === active.id ? draft : t)), activeId: draft.id };
      }
      return { tabs: [...s.tabs, draft], activeId: draft.id };
    }),

  closeTab: (id) =>
    set((s) => {
      const index = s.tabs.findIndex((t) => t.id === id);
      if (index === -1) return s;
      const tabs = s.tabs.filter((t) => t.id !== id);
      // Always keep one tab open so the editor is never empty.
      if (tabs.length === 0) {
        const tab = createRequestDraft();
        return { tabs: [tab], activeId: tab.id };
      }
      const activeId =
        s.activeId === id ? tabs[Math.min(index, tabs.length - 1)].id : s.activeId;
      return { tabs, activeId };
    }),

  setActive: (id) => set((s) => (s.tabs.some((t) => t.id === id) ? { activeId: id } : s)),

  update: (id, patch) =>
    set((s) => ({ tabs: s.tabs.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
}));

/** Selects the active request draft. Components re-render only when it changes. */
export function useActiveRequest(): RequestDraft {
  return useTabs((s) => s.tabs.find((t) => t.id === s.activeId) ?? s.tabs[0]);
}
