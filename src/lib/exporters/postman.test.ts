import { describe, expect, it } from "vitest";
import { toPostmanCollection, hasSecrets, exportFileName } from "./postman";
import { parseImport } from "../importers";
import type { CollectionTree, SavedRequest } from "../../types/collections";
import type { RequestAuth } from "../../types/request";

const noAuth: RequestAuth = {
  type: "none",
  basic: { username: "", password: "" },
  bearer: { token: "" },
  apiKey: { key: "", value: "", addTo: "header" },
};

const tree: CollectionTree = {
  id: "c1",
  name: "Shop API",
  description: "Demo",
  createdAt: 0,
  updatedAt: 0,
  folders: [
    { id: "f1", collectionId: "c1", parentId: null, name: "Users" },
    { id: "f2", collectionId: "c1", parentId: "f1", name: "Admin" },
  ],
  requests: [
    { id: "r1", collectionId: "c1", folderId: "f1", name: "Get user", method: "GET", url: "{{baseUrl}}/users/1?x=1" },
    { id: "r2", collectionId: "c1", folderId: null, name: "Add product", method: "POST", url: "{{baseUrl}}/products" },
    { id: "r3", collectionId: "c1", folderId: "f2", name: "Upload", method: "PUT", url: "/upload" },
  ],
};

const req = (id: string, extra: Partial<SavedRequest["data"]> = {}): SavedRequest => {
  const s = tree.requests.find((r) => r.id === id)!;
  return {
    ...s,
    updatedAt: 0,
    data: {
      params: [],
      headers: [],
      auth: noAuth,
      body: { mode: "none", raw: "", form: [], binaryPath: "" },
      description: "",
      ...extra,
    },
  };
};

const requests: SavedRequest[] = [
  req("r1", {
    params: [
      { id: "p1", key: "x", value: "1", enabled: true },
      { id: "p2", key: "debug", value: "true", enabled: false },
    ],
    headers: [{ id: "h1", key: "Accept", value: "application/json", enabled: true }],
    auth: { ...noAuth, type: "bearer", bearer: { token: "secret-token" } },
  }),
  req("r2", { body: { mode: "json", raw: '{"title":"Pen"}', form: [], binaryPath: "" }, description: "Adds one" }),
  req("r3", {
    body: {
      mode: "form-data",
      raw: "",
      form: [
        { id: "a", key: "name", value: "logo", enabled: true, type: "text" },
        { id: "b", key: "file", value: "C:/logo.png", enabled: true, type: "file" },
      ],
      binaryPath: "",
    },
  }),
];

describe("Postman export", () => {
  it("writes a v2.1 collection that imports back the same", async () => {
    const json = toPostmanCollection(tree, requests, { includeSecrets: true });
    const back = await parseImport(JSON.stringify(json));
    expect(back.type).toBe("collection");
    if (back.type !== "collection") return;
    const { items } = back.collection;
    expect(back.collection.name).toBe("Shop API");
    expect(items.map((i) => i.name)).toEqual(["Users", "Add product"]);

    const users = items[0];
    if (users.kind !== "folder") throw new Error("expected a folder");
    expect(users.items.map((i) => i.name)).toEqual(["Admin", "Get user"]);
    const get = users.items[1];
    if (get.kind !== "request") throw new Error("expected a request");
    expect(get.url).toBe("{{baseUrl}}/users/1?x=1");
    expect(get.data.params.map((p) => [p.key, p.enabled])).toEqual([["x", true], ["debug", false]]);
    expect(get.data.headers[0]).toMatchObject({ key: "Accept", value: "application/json" });
    expect(get.data.auth).toMatchObject({ type: "bearer", bearer: { token: "secret-token" } });

    const add = items[1];
    if (add.kind !== "request") throw new Error("expected a request");
    expect(add.data.body).toMatchObject({ mode: "json", raw: '{"title":"Pen"}' });
    expect(add.data.description).toBe("Adds one");

    const admin = users.items[0];
    if (admin.kind !== "folder" || admin.items[0].kind !== "request") throw new Error("expected Admin/Upload");
    expect(admin.items[0].data.body.form.map((f) => [f.key, f.type, f.value])).toEqual([
      ["name", "text", "logo"],
      ["file", "file", "C:/logo.png"],
    ]);
  });

  it("blanks secrets unless asked to keep them", () => {
    expect(hasSecrets(requests)).toBe(true);
    expect(hasSecrets([requests[1]])).toBe(false);
    const text = JSON.stringify(toPostmanCollection(tree, requests, { includeSecrets: false }));
    expect(text).not.toContain("secret-token");
    expect(text).toContain('"bearer"');
  });

  it("makes a safe file name", () => {
    expect(exportFileName('My: API/v2')).toBe("My API v2.postman_collection.json");
    expect(exportFileName("  ")).toBe("collection.postman_collection.json");
  });
});
