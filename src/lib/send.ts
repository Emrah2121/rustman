import { useTabs } from "../stores/tabs";
import { useResponses } from "../stores/responses";
import { ipc, isTauri, toIpcError } from "./ipc";
import { newId } from "./id";
import { toSpec } from "./spec";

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
    const response = await ipc.sendRequest(requestId, toSpec(draft));
    if (stillCurrent()) useResponses.getState().set(tabId, { status: "done", response });
  } catch (err) {
    if (stillCurrent()) useResponses.getState().set(tabId, { status: "error", error: toIpcError(err) });
  }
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

/** Closes a request tab and releases its response. */
export function closeRequestTab(tabId: string): void {
  disposeTab(tabId);
  useTabs.getState().closeTab(tabId);
}
