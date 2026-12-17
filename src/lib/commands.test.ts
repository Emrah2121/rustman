import { beforeEach, describe, expect, it } from "vitest";
import { paletteItems } from "./commands";
import { useTabs } from "../stores/tabs";
import { useCollections } from "../stores/collections";
import { useEnvironments } from "../stores/environments";
import { useSettings } from "../stores/settings";
import { usePalette } from "../stores/palette";
import { handleShortcut } from "./shortcuts";
import { createRequestDraft } from "./request";

describe("command palette items", () => {
  beforeEach(() => {
    const a = { ...createRequestDraft(), name: "Login", url: "https://a.test/login" };
    const b = createRequestDraft();
    useTabs.setState({ tabs: [a, b], activeId: b.id });
    useCollections.setState({
      trees: [
        {
          id: "c1",
          name: "Shop",
          description: "",
          createdAt: 0,
          updatedAt: 0,
          folders: [{ id: "f1", collectionId: "c1", parentId: null, name: "Users" }],
          requests: [{ id: "r1", collectionId: "c1", folderId: "f1", name: "Get user", method: "GET", url: "/u" }],
        },
      ],
    });
    useEnvironments.setState({
      list: [{ id: "e1", name: "Staging", variables: [], createdAt: 0, updatedAt: 0 }],
    });
    useSettings.setState((s) => ({ settings: { ...s.settings, activeEnvironmentId: "e1" } }));
  });

  it("lists commands and environments when empty, marking the active environment", () => {
    const items = paletteItems("");
    expect(items.some((i) => i.title === "New tab")).toBe(true);
    expect(items.some((i) => i.group === "Request")).toBe(false);
    expect(items.find((i) => i.id === "env:e1")?.current).toBe(true);
    expect(items.find((i) => i.id === "env:none")?.current).toBe(false);
  });

  it("finds saved requests by name or folder path, and other open tabs", () => {
    expect(paletteItems("get user")[0]).toMatchObject({ id: "req:r1", detail: "Shop / Users" });
    expect(paletteItems("users get").some((i) => i.id === "req:r1")).toBe(true);
    expect(paletteItems("login")[0].group).toBe("Open tab");
    expect(paletteItems("staging")[0].id).toBe("env:e1");
    expect(paletteItems("zzzz")).toEqual([]);
  });

  it("opens with Ctrl+Shift+P and Ctrl+P", () => {
    usePalette.setState({ open: false });
    handleShortcut(new KeyboardEvent("keydown", { key: "P", ctrlKey: true, shiftKey: true, cancelable: true }));
    expect(usePalette.getState().open).toBe(true);
    usePalette.setState({ open: false });
    handleShortcut(new KeyboardEvent("keydown", { key: "p", ctrlKey: true, cancelable: true }));
    expect(usePalette.getState().open).toBe(true);
  });
});
