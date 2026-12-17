import { create } from "zustand";
import type { HttpResponseData } from "../types/response";
import type { IpcError } from "../lib/ipc";

export type ResponseState =
  | { status: "loading"; requestId: string; startedAt: number }
  | { status: "done"; response: HttpResponseData }
  | { status: "error"; error: IpcError };

interface ResponsesState {
  /** Latest response per request tab. Kept separate from drafts so typing in
   *  the editor never re-renders the response viewer. */
  byTab: Record<string, ResponseState | undefined>;
  set: (tabId: string, state: ResponseState) => void;
  clear: (tabId: string) => void;
}

export const useResponses = create<ResponsesState>()((set) => ({
  byTab: {},
  set: (tabId, state) => set((s) => ({ byTab: { ...s.byTab, [tabId]: state } })),
  clear: (tabId) =>
    set((s) => {
      if (!(tabId in s.byTab)) return s;
      const { [tabId]: _, ...rest } = s.byTab;
      return { byTab: rest };
    }),
}));
