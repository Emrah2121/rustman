import { beforeEach, describe, expect, it } from "vitest";
import { handleShortcut } from "./shortcuts";
import { useTabs } from "../stores/tabs";
import { createRequestDraft } from "./request";

function key(k: string, opts: KeyboardEventInit = {}) {
  return new KeyboardEvent("keydown", { key: k, cancelable: true, ...opts });
}

describe("keyboard shortcuts", () => {
  beforeEach(() => {
    const tab = createRequestDraft();
    useTabs.setState({ tabs: [tab], activeId: tab.id });
  });

  it("Ctrl+T opens a tab and Ctrl+W closes it", () => {
    const e = key("t", { ctrlKey: true });
    expect(handleShortcut(e)).toBe(true);
    expect(e.defaultPrevented).toBe(true);
    expect(useTabs.getState().tabs).toHaveLength(2);

    handleShortcut(key("w", { ctrlKey: true }));
    expect(useTabs.getState().tabs).toHaveLength(1);
  });

  it("ignores plain typing so inputs are never intercepted", () => {
    const e = key("t");
    expect(handleShortcut(e)).toBe(false);
    expect(e.defaultPrevented).toBe(false);
    expect(useTabs.getState().tabs).toHaveLength(1);
  });
});

describe("tab shortcuts", () => {
  beforeEach(() => {
    const tabs = [createRequestDraft(), createRequestDraft(), createRequestDraft()];
    useTabs.setState({ tabs, activeId: tabs[0].id });
  });

  const active = () => useTabs.getState().tabs.findIndex((t) => t.id === useTabs.getState().activeId);

  it("cycles with Ctrl+Tab and Ctrl+Shift+Tab", () => {
    handleShortcut(key("Tab", { ctrlKey: true }));
    expect(active()).toBe(1);
    handleShortcut(key("Tab", { ctrlKey: true, shiftKey: true }));
    handleShortcut(key("Tab", { ctrlKey: true, shiftKey: true }));
    expect(active()).toBe(2);
  });

  it("jumps with Ctrl+number, Ctrl+9 going to the last tab", () => {
    handleShortcut(key("2", { ctrlKey: true }));
    expect(active()).toBe(1);
    handleShortcut(key("9", { ctrlKey: true }));
    expect(active()).toBe(2);
    expect(handleShortcut(key("7", { ctrlKey: true }))).toBe(true);
    expect(active()).toBe(2); // no 7th tab: nothing changes
  });
});
