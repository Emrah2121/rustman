import { useTabs } from "../stores/tabs";
import { useLayout } from "../stores/layout";
import { useTheme } from "../stores/theme";
import { useSettings } from "../stores/settings";
import { useUpdater } from "../stores/updater";
import { useCollections } from "../stores/collections";
import { setActiveEnvironment, useEnvironments } from "../stores/environments";
import { codeDialog, importDialog, shortcutsDialog } from "../stores/dialogs";
import { newEnvironment } from "../components/environments/EnvironmentsPanel";
import { closeRequestTab, sendTab } from "./send";
import { newCollection, openSavedRequest, saveTab } from "./collectionActions";
import { focusUrlInput, MOD } from "./shortcuts";
import { toCurl } from "./curl";
import { toSpec } from "./spec";
import { tabLabel } from "./request";
import { fuzzyScore } from "./fuzzy";

export type CommandGroup = "Command" | "Environment" | "Open tab" | "Request";

export interface PaletteItem {
  id: string;
  group: CommandGroup;
  title: string;
  /** Secondary text, e.g. a request's collection path. */
  detail?: string;
  /** HTTP method, shown for tabs and requests. */
  method?: string;
  keys?: string;
  /** Marks the current choice (active environment). */
  current?: boolean;
  run: () => unknown;
}

const activeTab = () => useTabs.getState().activeId;

function commands(): PaletteItem[] {
  const theme = useTheme.getState().theme;
  const layout = useLayout.getState();
  const activeEnvId = useSettings.getState().settings.activeEnvironmentId;
  const cmd = (id: string, title: string, run: () => unknown, keys?: string): PaletteItem => ({
    id: `cmd:${id}`,
    group: "Command",
    title,
    keys,
    run,
  });
  const list: PaletteItem[] = [
    cmd("send", "Send request", () => sendTab(activeTab()), `${MOD}+Enter`),
    cmd("save", "Save request", () => saveTab(activeTab()), `${MOD}+S`),
    cmd("new-tab", "New tab", () => {
      useTabs.getState().newTab();
      requestAnimationFrame(focusUrlInput);
    }, `${MOD}+T`),
    cmd("close-tab", "Close tab", () => closeRequestTab(activeTab()), `${MOD}+W`),
    cmd("focus-url", "Focus the URL", focusUrlInput, `${MOD}+L`),
    cmd("curl", "Show request as cURL", () => {
      const tab = useTabs.getState().tabs.find((t) => t.id === activeTab());
      if (tab) void codeDialog("cURL", toCurl(toSpec(tab, useSettings.getState().settings)));
    }),
    cmd("import", "Import cURL, Postman or OpenAPI", importDialog, `${MOD}+O`),
    cmd("new-collection", "New collection", newCollection),
    cmd("new-environment", "New environment", newEnvironment),
    cmd("theme", theme === "dark" ? "Use light theme" : "Use dark theme", () =>
      useTheme.getState().setTheme(theme === "dark" ? "light" : "dark"),
    ),
    cmd("layout", layout.responseLayout === "stacked" ? "Show response beside request" : "Show response below request", () =>
      useLayout.getState().toggleResponseLayout(),
    ),
    cmd("sidebar", layout.sidebarOpen ? "Hide the sidebar" : "Show the sidebar", () => useLayout.getState().toggleSidebar(), `${MOD}+B`),
    cmd("show-collections", "Show collections", () => useLayout.getState().selectSection("collections")),
    cmd("show-environments", "Show environments", () => useLayout.getState().selectSection("environments")),
    cmd("show-history", "Show history", () => useLayout.getState().selectSection("history")),
    cmd("settings", "Open settings", () => useLayout.getState().setSettingsOpen(true), `${MOD}+,`),
    cmd("shortcuts", "Keyboard shortcuts", shortcutsDialog, `${MOD}+/`),
    cmd("updates", "Check for updates", () => {
      useUpdater.getState().openDialog();
      void useUpdater.getState().check();
    }),
  ];
  if (activeEnvId) {
    list.push(cmd("edit-environment", "Edit the active environment", () => useEnvironments.getState().edit(activeEnvId)));
  }
  return list;
}

function environments(): PaletteItem[] {
  const active = useSettings.getState().settings.activeEnvironmentId;
  return [
    {
      id: "env:none",
      group: "Environment" as const,
      title: "Use no environment",
      current: active === null,
      run: () => setActiveEnvironment(null),
    },
    ...useEnvironments.getState().list.map((e) => ({
      id: `env:${e.id}`,
      group: "Environment" as const,
      title: `Use environment: ${e.name}`,
      detail: `${e.variables.length} variable${e.variables.length === 1 ? "" : "s"}`,
      current: active === e.id,
      run: () => setActiveEnvironment(e.id),
    })),
  ];
}

function openTabs(): PaletteItem[] {
  const { tabs, activeId, setActive } = useTabs.getState();
  return tabs
    .filter((t) => t.id !== activeId)
    .map((t) => ({
      id: `tab:${t.id}`,
      group: "Open tab" as const,
      title: tabLabel(t),
      detail: t.url,
      method: t.method,
      run: () => setActive(t.id),
    }));
}

function savedRequests(): PaletteItem[] {
  const out: PaletteItem[] = [];
  for (const tree of useCollections.getState().trees) {
    const folders = new Map(tree.folders.map((f) => [f.id, f]));
    for (const r of tree.requests) {
      const path: string[] = [];
      for (let id = r.folderId; id; id = folders.get(id)?.parentId ?? null) path.unshift(folders.get(id)?.name ?? "");
      out.push({
        id: `req:${r.id}`,
        group: "Request",
        title: r.name,
        detail: [tree.name, ...path].join(" / "),
        method: r.method,
        run: () => openSavedRequest(r.id),
      });
    }
  }
  return out;
}

export const MAX_PALETTE_RESULTS = 60;

/**
 * Everything the palette can do, filtered and ranked by `query`. With an
 * empty query only commands and environments are listed; typing also
 * searches open tabs and saved requests.
 */
export function paletteItems(query: string): PaletteItem[] {
  const q = query.trim();
  if (!q) return [...commands(), ...environments()];
  const all = [...commands(), ...environments(), ...openTabs(), ...savedRequests()];
  const scored: { item: PaletteItem; score: number }[] = [];
  for (const item of all) {
    const own = fuzzyScore(q, item.title);
    // The path counts too, at a discount, so "users get" finds "Users / Get user".
    const extra = item.detail ? fuzzyScore(q, `${item.detail} ${item.title}`) : null;
    const score = Math.max(own ?? -Infinity, extra === null ? -Infinity : extra - 300);
    if (score > -Infinity) scored.push({ item, score });
  }
  // Stable: equal scores keep the order above (commands first).
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_PALETTE_RESULTS)
    .map((s) => s.item);
}
