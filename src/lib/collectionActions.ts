/**
 * User actions on collections, folders, saved requests and history. Each
 * action calls the backend, then refreshes the affected stores.
 */
import { ipc } from "./ipc";
import { createRequestDraft, draftContent, isDirty } from "./request";
import { draftFromSaved, draftFromSpec, toSaveInput } from "./requestData";
import { useTabs } from "../stores/tabs";
import { useCollections } from "../stores/collections";
import { useSaving } from "../stores/saving";
import type { RequestDraft } from "../types/request";
import { confirmDialog, promptDialog, saveDialog, showError } from "../stores/dialogs";
import type { CollectionTree, Folder, RequestSummary, SavedRequest } from "../types/collections";
import { exportFileName, hasSecrets, toPostmanCollection } from "./exporters/postman";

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

/** Saves running per tab, so two saves of the same tab never overlap. */
const inFlight = new Map<string, Promise<boolean>>();

const findTab = (tabId: string) => useTabs.getState().tabs.find((t) => t.id === tabId);

/**
 * Ctrl+S / Save: updates a saved request, or asks where to save a new one.
 * `quiet` (auto-save) never opens the location dialog and skips clean tabs.
 */
export async function saveTab(tabId: string, { quiet = false }: { quiet?: boolean } = {}): Promise<boolean> {
  const first = findTab(tabId);
  if (!first) return false;
  if (!first.savedId) return quiet ? false : saveDialog(tabId);

  // Let a running save finish, then save whatever changed since.
  const running = inFlight.get(tabId);
  if (running) await running;
  const tab = findTab(tabId);
  if (!tab?.savedId) return false;
  if (quiet && !isDirty(tab)) return true;

  const job = writeTab(tab);
  inFlight.set(tabId, job);
  try {
    return await job;
  } finally {
    if (inFlight.get(tabId) === job) inFlight.delete(tabId);
  }
}

async function writeTab(snapshot: RequestDraft): Promise<boolean> {
  const saving = useSaving.getState();
  saving.start(snapshot.id);
  try {
    const saved = await run("Could not save the request", () => ipc.saveRequest(toSaveInput(snapshot, null)));
    if (!saved) return false;
    markSaved(snapshot, saved.id, saved.name);
    await reload();
    return true;
  } finally {
    useSaving.getState().finish(snapshot.id);
  }
}

/** Saves a tab as a new request at the given location. */
export async function saveTabAs(
  tabId: string,
  location: { collectionId: string; folderId: string | null; name: string },
): Promise<boolean> {
  const tab = findTab(tabId);
  if (!tab) return false;
  const saved = await ipc.saveRequest(toSaveInput(tab, location));
  markSaved(tab, saved.id, saved.name);
  useCollections.getState().expand(location.collectionId, ...(location.folderId ? [location.folderId] : []));
  await reload();
  return true;
}

/**
 * Records that `snapshot` (the content that was sent) is now saved. Edits made
 * while the save was running stay unsaved, because the baseline is taken from
 * the snapshot, not from the current tab.
 */
function markSaved(snapshot: RequestDraft, savedId: string, name: string) {
  if (!findTab(snapshot.id)) return;
  useTabs.getState().update(snapshot.id, { savedId, name, baseline: draftContent({ ...snapshot, name }) });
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

/**
 * Saves a collection as a Postman Collection v2.1 file. Auth secrets are
 * left blank unless the user chooses to include them.
 */
export async function exportCollection(c: CollectionTree) {
  const requests = await run("Could not read the collection", async () => {
    const out: SavedRequest[] = [];
    // A few at a time: each read may touch the OS credential store.
    for (let i = 0; i < c.requests.length; i += 8) {
      out.push(...(await Promise.all(c.requests.slice(i, i + 8).map((r) => ipc.getRequest(r.id)))));
    }
    return out;
  });
  if (!requests) return;
  const includeSecrets =
    hasSecrets(requests) &&
    (await confirmDialog({
      title: "Include passwords and tokens?",
      message:
        "Some requests in this collection have passwords, tokens or API keys. Anyone with the exported file can read them. " +
        "Leave them blank unless you are sure.",
      confirmLabel: "Include them",
      cancelLabel: "Leave them blank",
    }));
  const json = JSON.stringify(toPostmanCollection(c, requests, { includeSecrets }), null, 2);
  const path = await run("Could not export the collection", () => ipc.saveTextFile(exportFileName(c.name), json));
  if (path) {
    await confirmDialog({
      title: "Collection exported",
      message: `"${c.name}" (${requests.length} request${requests.length === 1 ? "" : "s"}) was saved as a Postman Collection v2.1 file:\n${path}`,
      cancelLabel: null,
    });
  }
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

export async function moveRequest(
  requestId: string,
  collectionId: string,
  folderId: string | null,
  beforeId: string | null = null,
) {
  if (requestId === beforeId) return;
  await run("Could not move the request", () => ipc.moveRequest(requestId, collectionId, folderId, beforeId));
  useCollections.getState().expand(collectionId, ...(folderId ? [folderId] : []));
  await reload();
}
