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
