import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CollectionsPanel, filterTrees } from "./CollectionsPanel";
import { useCollections } from "../../stores/collections";
import type { CollectionTree } from "../../types/collections";

afterEach(cleanup);

const tree: CollectionTree = {
  id: "c1",
  name: "Users API",
  description: "",
  createdAt: 0,
  updatedAt: 0,
  folders: [
    { id: "f1", collectionId: "c1", parentId: null, name: "Admin" },
    { id: "f2", collectionId: "c1", parentId: "f1", name: "Deep" },
    { id: "f3", collectionId: "c1", parentId: null, name: "Other" },
  ],
  requests: [
    { id: "r1", collectionId: "c1", folderId: "f2", name: "Ban user", method: "POST", url: "https://x.test/ban" },
    { id: "r2", collectionId: "c1", folderId: null, name: "List", method: "GET", url: "https://x.test/users" },
  ],
};

describe("collections search", () => {
  it("keeps matching requests and the folders leading to them", () => {
    const [t] = filterTrees([tree], "ban");
    expect(t.requests.map((r) => r.id)).toEqual(["r1"]);
    expect(t.folders.map((f) => f.id).sort()).toEqual(["f1", "f2"]);
  });

  it("matches URLs and drops collections without matches", () => {
    expect(filterTrees([tree], "/users")[0].requests.map((r) => r.id)).toEqual(["r2"]);
    expect(filterTrees([tree], "nothing-here")).toEqual([]);
  });
});

describe("CollectionsPanel", () => {
  it("shows an empty state with a create button", () => {
    useCollections.setState({ trees: [], loaded: true, error: null });
    render(<CollectionsPanel />);
    expect(screen.getByText("No collections yet")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /new collection/i }).length).toBeGreaterThan(0);
  });

  it("renders the tree and expands folders on click", () => {
    useCollections.setState({ trees: [tree], loaded: true, error: null, expanded: { c1: true } });
    render(<CollectionsPanel />);
    expect(screen.getByText("Users API")).toBeTruthy();
    expect(screen.getByText("List")).toBeTruthy();
    expect(screen.queryByText("Deep")).toBeNull();
    fireEvent.click(screen.getByText("Admin"));
    expect(screen.getByText("Deep")).toBeTruthy();
  });
});
