import { useTabs } from "../stores/tabs";
import { useLayout } from "../stores/layout";
import { importDialog, shortcutsDialog } from "../stores/dialogs";
import { openPalette } from "../stores/palette";
import { closeRequestTab, sendTab } from "./send";
import { saveTab } from "./collectionActions";

/** Focuses and selects the URL input of the active request. */
export function focusUrlInput() {
  const el = document.getElementById("request-url") as HTMLInputElement | null;
  el?.focus();
  el?.select();
}

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
export const MOD = isMac ? "⌘" : "Ctrl";

/** Shortcuts as shown in the help dialog. */
export const SHORTCUTS: { group: string; items: { keys: string; label: string }[] }[] = [
  {
    group: "Requests",
    items: [
      { keys: `${MOD}+Enter`, label: "Send the request" },
      { keys: `${MOD}+S`, label: "Save the request" },
      { keys: `${MOD}+L`, label: "Focus the URL" },
      { keys: `${MOD}+O`, label: "Import" },
    ],
  },
  {
    group: "Tabs",
    items: [
      { keys: `${MOD}+T`, label: "New tab" },
      { keys: `${MOD}+W`, label: "Close tab" },
      { keys: `${MOD}+Tab`, label: "Next tab" },
      { keys: `${MOD}+Shift+Tab`, label: "Previous tab" },
      { keys: `${MOD}+1 … 8`, label: "Go to tab 1 to 8" },
      { keys: `${MOD}+9`, label: "Go to the last tab" },
    ],
  },
  {
    group: "Workspace",
    items: [
      { keys: `${MOD}+Shift+P`, label: "Command palette (also ${MOD}+P)" },
      { keys: `${MOD}+K`, label: "Search requests" },
      { keys: `${MOD}+B`, label: "Show or hide the sidebar" },
      { keys: `${MOD}+,`, label: "Settings" },
      { keys: `${MOD}+/`, label: "Keyboard shortcuts" },
    ],
  },
];

function switchTab(to: "next" | "prev" | number) {
  const { tabs, activeId, setActive } = useTabs.getState();
  const i = tabs.findIndex((t) => t.id === activeId);
  let next: number;
  if (to === "next") next = (i + 1) % tabs.length;
  else if (to === "prev") next = (i - 1 + tabs.length) % tabs.length;
  else next = to === 9 ? tabs.length - 1 : to - 1;
  if (tabs[next]) setActive(tabs[next].id);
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

  if (key === "p") {
    // Ctrl+P too: printing makes no sense here, and it is the shortcut many expect.
    openPalette();
  } else if (key === "tab" || key === "pagedown" || key === "pageup") {
    switchTab(key === "pageup" || (key === "tab" && e.shiftKey) ? "prev" : "next");
  } else if (!e.shiftKey && /^[1-9]$/.test(e.key)) {
    switchTab(Number(e.key));
  } else if (!e.shiftKey && key === "enter") {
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
  } else if (!e.shiftKey && key === "o") {
    void importDialog();
  } else if (!e.shiftKey && key === "b") {
    useLayout.getState().toggleSidebar();
  } else if (!e.shiftKey && key === ",") {
    useLayout.getState().setSettingsOpen(true);
  } else if (key === "/" || key === "?") {
    void shortcutsDialog();
  } else if (!e.shiftKey && key === "r") {
    // Block the WebView's reload, which would drop unsaved tabs.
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
