/**
 * User actions on collections, folders, saved requests and history. Each
 * action calls the backend, then refreshes the affected stores.
 */
import { ipc } from "./ipc";
import { createRequestDraft, draftContent, isDirty } from "./request";
import { draftFromSaved, draftFromSpec, toSaveInput } from "./requestData";
import { useTabs } from "../stores/tabs";
import { useCollections } from "../stores/collections";
import { confirmDialog, promptDialog, saveDialog, showError } from "../stores/dialogs";
import type { CollectionTree, Folder, RequestSummary } from "../types/collections";

async function run<T>(title: string, action: () => Promise<T>): Promise<T | undefined> {
  try {
    return await action();
  } catch (err) {
    await showError(title, err);
    return undefined;
  }
}

/** Reloads the tree and unlinks tabs whose saved request no longer exists. */
async function reload() {
  await useCollections.getState().load();
  const ids = new Set(useCollections.getState().trees.flatMap((t) => t.requests.map((r) => r.id)));
  const { tabs, update } = useTabs.getState();
  for (const tab of tabs) {
    // The tab keeps its content but becomes an unsaved request.
    if (tab.savedId && !ids.has(tab.savedId)) update(tab.id, { savedId: null, baseline: "" });
  }
}

// ------------------------------------------------------------------ save / open

/** Ctrl+S: updates a saved request, or asks where to save a new one. */
export async function saveTab(tabId: string): Promise<boolean> {
  const tab = useTabs.getState().tabs.find((t) => t.id === tabId);
  if (!tab) return false;
  if (!tab.savedId) return saveDialog(tabId);
  const saved = await run("Could not save the request", () => ipc.saveRequest(toSaveInput(tab, null)));
  if (!saved) return false;
  markSaved(tabId, saved.id, saved.name);
  await reload();
  return true;
}

/** Saves a tab as a new request at the given location. */
export async function saveTabAs(
  tabId: string,
  location: { collectionId: string; folderId: string | null; name: string },
): Promise<boolean> {
  const tab = useTabs.getState().tabs.find((t) => t.id === tabId);
  if (!tab) return false;
  const saved = await ipc.saveRequest(toSaveInput(tab, location));
  markSaved(tabId, saved.id, saved.name);
  useCollections.getState().expand(location.collectionId, ...(location.folderId ? [location.folderId] : []));
  await reload();
  return true;
}

function markSaved(tabId: string, savedId: string, name: string) {
  const { tabs, update } = useTabs.getState();
  const tab = tabs.find((t) => t.id === tabId);
  if (!tab) return;
  const next = { ...tab, savedId, name };
  update(tabId, { savedId, name, baseline: draftContent(next) });
}

export async function openSavedRequest(id: string) {
  const { tabs, setActive, openDraft } = useTabs.getState();
  const existing = tabs.find((t) => t.savedId === id);
  if (existing) {
    setActive(existing.id);
    return;
  }
  const saved = await run("Could not open the request", () => ipc.getRequest(id));
  if (saved) openDraft(draftFromSaved(saved));
}

export async function openHistoryEntry(id: number) {
  const spec = await run("Could not open the history entry", () => ipc.getHistoryRequest(id));
  if (spec) useTabs.getState().openDraft(draftFromSpec(spec));
}

// ------------------------------------------------------------------ collections

export async function newCollection(): Promise<string | undefined> {
  const name = await promptDialog({ title: "New collection", label: "Name", confirmLabel: "Create" });
  if (!name) return;
  const created = await run("Could not create the collection", () => ipc.createCollection(name));
  if (!created) return;
  useCollections.getState().expand(created.id);
  await reload();
  return created.id;
}

export async function renameCollection(c: CollectionTree) {
  const name = await promptDialog({ title: "Rename collection", label: "Name", initial: c.name, confirmLabel: "Rename" });
  if (!name || name === c.name) return;
  await run("Could not rename the collection", () => ipc.renameCollection(c.id, name));
  await reload();
}

export async function deleteCollection(c: CollectionTree) {
  const ok = await confirmDialog({
    title: "Delete collection?",
    message: `"${c.name}" and its ${c.requests.length} request(s) will be deleted permanently.`,
    confirmLabel: "Delete",
    danger: true,
  });
  if (!ok) return;
  await run("Could not delete the collection", () => ipc.deleteCollection(c.id));
  await reload();
}

// ------------------------------------------------------------------ folders

export async function newFolder(collectionId: string, parentId: string | null) {
  const name = await promptDialog({ title: "New folder", label: "Name", confirmLabel: "Create" });
  if (!name) return;
  const folder = await run("Could not create the folder", () => ipc.createFolder(collectionId, parentId, name));
  if (!folder) return;
  useCollections.getState().expand(collectionId, ...(parentId ? [parentId] : []));
  await reload();
}

export async function renameFolder(f: Folder) {
  const name = await promptDialog({ title: "Rename folder", label: "Name", initial: f.name, confirmLabel: "Rename" });
  if (!name || name === f.name) return;
  await run("Could not rename the folder", () => ipc.renameFolder(f.id, name));
  await reload();
}

export async function deleteFolder(f: Folder) {
  const ok = await confirmDialog({
    title: "Delete folder?",
    message: `"${f.name}" and everything inside it will be deleted permanently.`,
    confirmLabel: "Delete",
    danger: true,
  });
  if (!ok) return;
  await run("Could not delete the folder", () => ipc.deleteFolder(f.id));
  await reload();
}

// ------------------------------------------------------------------ requests

export async function newRequestIn(collectionId: string, folderId: string | null) {
  const blank = createRequestDraft({ name: "New request" });
  const saved = await run("Could not create the request", () =>
    ipc.saveRequest(toSaveInput(blank, { collectionId, folderId, name: blank.name })),
  );
  if (!saved) return;
  useCollections.getState().expand(collectionId, ...(folderId ? [folderId] : []));
  await reload();
  useTabs.getState().openDraft(draftFromSaved(saved));
}

export async function renameRequest(r: RequestSummary) {
  const name = await promptDialog({ title: "Rename request", label: "Name", initial: r.name, confirmLabel: "Rename" });
  if (!name || name === r.name) return;
  const ok = await run("Could not rename the request", () => ipc.renameRequest(r.id, name));
  if (ok === undefined) return;
  // Keep open tabs in sync without marking them as changed.
  const { tabs, update } = useTabs.getState();
  for (const tab of tabs.filter((t) => t.savedId === r.id)) {
    const clean = !isDirty(tab);
    const next = { ...tab, name };
    update(tab.id, clean ? { name, baseline: draftContent(next) } : { name });
  }
  await reload();
}

export async function duplicateRequest(r: RequestSummary) {
  const copy = await run("Could not duplicate the request", () => ipc.duplicateRequest(r.id));
  if (!copy) return;
  await reload();
  useTabs.getState().openDraft(draftFromSaved(copy));
}

export async function deleteRequest(r: RequestSummary) {
  const ok = await confirmDialog({
    title: "Delete request?",
    message: `"${r.name}" will be deleted permanently.`,
    confirmLabel: "Delete",
    danger: true,
  });
  if (!ok) return;
  await run("Could not delete the request", () => ipc.deleteRequest(r.id));
  await reload();
}

export async function moveRequest(requestId: string, collectionId: string, folderId: string | null) {
  await run("Could not move the request", () => ipc.moveRequest(requestId, collectionId, folderId));
  useCollections.getState().expand(collectionId, ...(folderId ? [folderId] : []));
  await reload();
}
