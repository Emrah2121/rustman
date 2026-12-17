import { useTabs } from "../stores/tabs";
import { useSettings } from "../stores/settings";
import { draftContent, isDirty } from "./request";
import { saveTab } from "./collectionActions";

/** Quiet time after the last edit before a saved request is written. */
export const AUTO_SAVE_DELAY_MS = 800;

/**
 * When auto-save is on, saved requests with unsaved changes are written a
 * moment after the user stops editing. New (never saved) requests are left
 * alone: they need a collection, chosen with Ctrl+S.
 */
export function installAutoSave(): () => void {
  const timers = new Map<string, number>();
  const lastSeen = new Map<string, string>();

  const schedule = () => {
    const enabled = useSettings.getState().settings.autoSave;
    const tabs = useTabs.getState().tabs;
    const open = new Set(tabs.map((t) => t.id));
    for (const [id, timer] of timers) {
      if (!enabled || !open.has(id)) {
        window.clearTimeout(timer);
        timers.delete(id);
        lastSeen.delete(id);
      }
    }
    if (!enabled) return;
    for (const tab of tabs) {
      if (!tab.savedId || !isDirty(tab)) continue;
      const content = draftContent(tab);
      if (lastSeen.get(tab.id) === content && timers.has(tab.id)) continue;
      lastSeen.set(tab.id, content);
      window.clearTimeout(timers.get(tab.id));
      timers.set(
        tab.id,
        window.setTimeout(() => {
          timers.delete(tab.id);
          lastSeen.delete(tab.id);
          void saveTab(tab.id, { quiet: true });
        }, AUTO_SAVE_DELAY_MS),
      );
    }
  };

  const unsubTabs = useTabs.subscribe(schedule);
  const unsubSettings = useSettings.subscribe(schedule);
  return () => {
    unsubTabs();
    unsubSettings();
    for (const timer of timers.values()) window.clearTimeout(timer);
  };
}
