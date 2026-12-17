import { useTabs } from "../stores/tabs";
import { closeRequestTab, sendTab } from "./send";
import { saveTab } from "./collectionActions";

/** Focuses and selects the URL input of the active request. */
export function focusUrlInput() {
  const el = document.getElementById("request-url") as HTMLInputElement | null;
  el?.focus();
  el?.select();
}

/**
 * Global keyboard shortcuts. Only Ctrl/Cmd combinations are handled, so plain
 * typing in inputs and editors is never intercepted.
 */
export function handleShortcut(e: KeyboardEvent): boolean {
  const mod = e.ctrlKey || e.metaKey;
  if (!mod || e.altKey) return false;
  const key = e.key.toLowerCase();
  const tabs = useTabs.getState();

  if (!e.shiftKey && key === "enter") {
    void sendTab(tabs.activeId);
  } else if (!e.shiftKey && (key === "t" || key === "n")) {
    tabs.newTab();
    requestAnimationFrame(focusUrlInput);
  } else if (!e.shiftKey && key === "w") {
    void closeRequestTab(tabs.activeId);
  } else if (!e.shiftKey && key === "l") {
    focusUrlInput();
  } else if (!e.shiftKey && key === "k") {
    document.getElementById("quick-search")?.focus();
  } else if (!e.shiftKey && key === "s") {
    void saveTab(tabs.activeId);
  } else if (!e.shiftKey && (key === "p" || key === "r")) {
    // Block WebView defaults (print, reload) that make no sense here.
  } else {
    return false;
  }
  e.preventDefault();
  return true;
}

export function installShortcuts(): () => void {
  window.addEventListener("keydown", handleShortcut);
  return () => window.removeEventListener("keydown", handleShortcut);
}
