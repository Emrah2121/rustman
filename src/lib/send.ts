import { useTabs } from "../stores/tabs";
import { useResponses } from "../stores/responses";
import { ipc, isTauri, toIpcError } from "./ipc";
import { newId } from "./id";
import { isDirty, tabLabel } from "./request";
import { confirmDialog } from "../stores/dialogs";
import { toSpec } from "./spec";
import { useSettings } from "../stores/settings";
import { useHistory } from "../stores/history";
import { saveTab } from "./collectionActions";

/** Sends the request of a tab through the Rust engine and stores the result. */
export async function sendTab(tabId: string): Promise<void> {
  const draft = useTabs.getState().tabs.find((t) => t.id === tabId);
  if (!draft) return;
  const responses = useResponses.getState();
  if (responses.byTab[tabId]?.status === "loading") return;

  if (!isTauri()) {
    responses.set(tabId, {
      status: "error",
      error: { kind: "internal", message: "Requests can only be sent from the Rustman desktop app." },
    });
    return;
  }

  const requestId = newId();
  responses.set(tabId, { status: "loading", requestId, startedAt: performance.now() });

  // Ignore results of requests that were superseded (e.g. tab closed).
  const stillCurrent = () => {
    const s = useResponses.getState().byTab[tabId];
    return s?.status === "loading" && s.requestId === requestId;
  };

  try {
    const response = await ipc.sendRequest(requestId, toSpec(draft, useSettings.getState().settings));
    if (stillCurrent()) useResponses.getState().set(tabId, { status: "done", response });
  } catch (err) {
    if (stillCurrent()) useResponses.getState().set(tabId, { status: "error", error: toIpcError(err) });
  }
  // The backend recorded the request; refresh the list if it is loaded.
  if (useSettings.getState().settings.historyEnabled) void useHistory.getState().refresh();
}

export function cancelTab(tabId: string): void {
  const state = useResponses.getState().byTab[tabId];
  if (state?.status === "loading") void ipc.cancelRequest(state.requestId).catch(() => {});
}

/** Cancels any in-flight request and forgets the response of a closed tab. */
export function disposeTab(tabId: string): void {
  cancelTab(tabId);
  useResponses.getState().clear(tabId);
}

/** Closes a request tab, asking first if it has unsaved changes. */
export async function closeRequestTab(tabId: string): Promise<void> {
  const tab = useTabs.getState().tabs.find((t) => t.id === tabId);
  if (!tab) return;
  // With auto-save on, a saved request is saved instead of asking.
  if (isDirty(tab) && tab.savedId && useSettings.getState().settings.autoSave) {
    if (await saveTab(tabId, { quiet: true })) {
      disposeTab(tabId);
      useTabs.getState().closeTab(tabId);
      return;
    }
  }
  const current = useTabs.getState().tabs.find((t) => t.id === tabId) ?? tab;
  if (isDirty(current) && (current.savedId !== null || current.url.trim() !== "")) {
    const ok = await confirmDialog({
      title: "Discard unsaved changes?",
      message: `"${tabLabel(tab)}" has changes that have not been saved.`,
      confirmLabel: "Discard",
      danger: true,
    });
    if (!ok) return;
  }
  disposeTab(tabId);
  useTabs.getState().closeTab(tabId);
}
