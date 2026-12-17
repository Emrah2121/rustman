import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SavedRequest, SaveRequestInput } from "../types/collections";

const saveRequest = vi.fn();
vi.mock("./ipc", async (orig) => {
  const real = await orig<typeof import("./ipc")>();
  return {
    ...real,
    isTauri: () => true,
    ipc: {
      ...real.ipc,
      saveRequest: (i: SaveRequestInput) => saveRequest(i),
      // The saved request exists, so tabs stay linked to it after a reload.
      listCollections: async () => [
        {
          id: "c1",
          name: "C",
          description: "",
          createdAt: 1,
          updatedAt: 1,
          folders: [],
          requests: [{ id: "r1", collectionId: "c1", folderId: null, name: "Users", method: "GET", url: "" }],
        },
      ],
      updateSettings: async <T,>(s: T) => s,
    },
  };
});

const { useTabs } = await import("../stores/tabs");
const { useSettings } = await import("../stores/settings");
const { useSaving } = await import("../stores/saving");
const { installAutoSave, AUTO_SAVE_DELAY_MS } = await import("./autoSave");
const { saveTab } = await import("./collectionActions");
const { draftFromSaved } = await import("./requestData");
const { isDirty } = await import("./request");

function savedFrom(input: SaveRequestInput): SavedRequest {
  return { ...input, id: input.id ?? "new", folderId: input.folderId, updatedAt: 1 };
}

function openSaved(): string {
  const draft = draftFromSaved({
    id: "r1",
    collectionId: "c1",
    folderId: null,
    name: "Users",
    method: "GET",
    url: "https://api.test/users",
    data: {
      params: [],
      headers: [],
      auth: { type: "none", basic: { username: "", password: "" }, bearer: { token: "" }, apiKey: { key: "", value: "", addTo: "header" } },
      body: { mode: "none", raw: "", form: [], binaryPath: "" },
      description: "",
    },
    updatedAt: 1,
  });
  useTabs.getState().openDraft(draft);
  return draft.id;
}

const tab = (id: string) => useTabs.getState().tabs.find((t) => t.id === id)!;
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

let uninstall: () => void;
beforeEach(() => {
  vi.useFakeTimers();
  saveRequest.mockReset();
  saveRequest.mockImplementation(async (i: SaveRequestInput) => savedFrom(i));
  uninstall = installAutoSave();
});
afterEach(() => {
  uninstall();
  vi.useRealTimers();
});

describe("auto-save", () => {
  it("saves a saved request shortly after the last edit", async () => {
    await useSettings.getState().update({ autoSave: true });
    const id = openSaved();
    useTabs.getState().update(id, { url: "https://api.test/u" });
    useTabs.getState().update(id, { url: "https://api.test/users/1" });
    await vi.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS - 10);
    expect(saveRequest).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(20);
    await flush();
    expect(saveRequest).toHaveBeenCalledTimes(1);
    expect(saveRequest.mock.calls[0][0].url).toBe("https://api.test/users/1");
    expect(isDirty(tab(id))).toBe(false);
  });

  it("does nothing when turned off", async () => {
    await useSettings.getState().update({ autoSave: false });
    const id = openSaved();
    useTabs.getState().update(id, { url: "https://api.test/x" });
    await vi.advanceTimersByTimeAsync(AUTO_SAVE_DELAY_MS * 3);
    expect(saveRequest).not.toHaveBeenCalled();
    expect(isDirty(tab(id))).toBe(true);
  });
});

describe("saveTab", () => {
  it("shows the saving state and keeps edits made during the save unsaved", async () => {
    vi.useRealTimers();
    await useSettings.getState().update({ autoSave: false });
    let release!: () => void;
    saveRequest.mockImplementationOnce(
      (i: SaveRequestInput) => new Promise((res) => (release = () => res(savedFrom(i)))),
    );
    const id = openSaved();
    useTabs.getState().update(id, { url: "https://api.test/a" });
    const done = saveTab(id);
    await flush();
    expect(useSaving.getState().saving[id]).toBe(true);
    useTabs.getState().update(id, { url: "https://api.test/b" }); // edited while saving
    release();
    expect(await done).toBe(true);
    expect(useSaving.getState().saving[id]).toBeUndefined();
    expect(isDirty(tab(id))).toBe(true);

    // A second save writes the newer content.
    expect(await saveTab(id)).toBe(true);
    expect(saveRequest.mock.calls[1][0].url).toBe("https://api.test/b");
    expect(isDirty(tab(id))).toBe(false);
  });
});
