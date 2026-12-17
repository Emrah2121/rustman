import { describe, expect, it } from "vitest";
import { createRequestDraft, isDirty } from "./request";
import { draftFromSaved, draftFromSpec, toSaveInput } from "./requestData";
import type { SavedRequest } from "../types/collections";

const saved: SavedRequest = {
  id: "r1",
  collectionId: "c1",
  folderId: null,
  name: "List users",
  method: "post",
  url: "https://api.test/users?page=2",
  data: {
    params: [{ id: "p1", key: "page", value: "2", enabled: true }],
    headers: [{ id: "", key: "Accept", value: "application/json", enabled: true }],
    auth: { type: "bearer", basic: { username: "", password: "" }, bearer: { token: "t" }, apiKey: { key: "", value: "", addTo: "header" } },
    body: { mode: "json", raw: '{"a":1}', form: [], binaryPath: "" },
    description: "desc",
  },
  updatedAt: 1,
};

describe("saved request conversion", () => {
  it("opens a saved request as a clean draft", () => {
    const d = draftFromSaved(saved);
    expect(d.savedId).toBe("r1");
    expect(d.method).toBe("POST");
    expect(d.headers[0].id).not.toBe(""); // rows get ids for the editor
    expect(isDirty(d)).toBe(false);
    expect(isDirty({ ...d, url: d.url + "&x=1" })).toBe(true);
  });

  it("round-trips through the save payload", () => {
    const d = draftFromSaved(saved);
    const input = toSaveInput(d, null);
    expect(input).toMatchObject({ id: "r1", name: "List users", method: "POST", url: saved.url });
    expect(input.data.body).toEqual(saved.data.body);

    const asNew = toSaveInput(createRequestDraft(), { collectionId: "c2", folderId: "f1", name: "New" });
    expect(asNew).toMatchObject({ id: null, collectionId: "c2", folderId: "f1", name: "New" });
  });

  it("rebuilds a draft from a history spec", () => {
    const d = draftFromSpec({
      method: "DELETE",
      url: "https://api.test/items/1?force=true",
      headers: [{ key: "X-Trace", value: "1", enabled: true }],
      auth: { type: "basic", username: "me", password: "" },
      body: { mode: "form-urlencoded", fields: [{ key: "a", value: "b", enabled: true }] },
      options: { timeoutMs: 1000, followRedirects: true },
    });
    expect(d.savedId).toBeNull();
    expect(d.method).toBe("DELETE");
    expect(d.params.map((p) => [p.key, p.value])).toEqual([["force", "true"]]);
    expect(d.auth.type).toBe("basic");
    expect(d.auth.basic.username).toBe("me");
    expect(d.body.mode).toBe("form-urlencoded");
    expect(d.body.form[0].key).toBe("a");
  });
});
