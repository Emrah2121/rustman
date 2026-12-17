import { beforeEach, describe, expect, it } from "vitest";
import { useTabs } from "./tabs";
import { createRequestDraft } from "../lib/request";

function reset() {
  const tab = createRequestDraft();
  useTabs.setState({ tabs: [tab], activeId: tab.id });
}

describe("tabs store", () => {
  beforeEach(reset);

  it("opens a new tab and activates it", () => {
    useTabs.getState().newTab();
    const { tabs, activeId } = useTabs.getState();
    expect(tabs).toHaveLength(2);
    expect(activeId).toBe(tabs[1].id);
  });

  it("activates the neighbouring tab when the active tab is closed", () => {
    const s = useTabs.getState();
    s.newTab();
    s.newTab();
    const [a, b, c] = useTabs.getState().tabs;
    useTabs.getState().setActive(b.id);
    useTabs.getState().closeTab(b.id);
    expect(useTabs.getState().tabs.map((t) => t.id)).toEqual([a.id, c.id]);
    expect(useTabs.getState().activeId).toBe(c.id);
  });

  it("always keeps one tab open", () => {
    const only = useTabs.getState().tabs[0];
    useTabs.getState().closeTab(only.id);
    const { tabs, activeId } = useTabs.getState();
    expect(tabs).toHaveLength(1);
    expect(tabs[0].id).not.toBe(only.id);
    expect(activeId).toBe(tabs[0].id);
  });

  it("updates only the targeted request", () => {
    useTabs.getState().newTab();
    const [a, b] = useTabs.getState().tabs;
    useTabs.getState().update(b.id, { method: "POST", url: "https://example.test" });
    const [a2, b2] = useTabs.getState().tabs;
    expect(a2).toBe(a);
    expect(b2.method).toBe("POST");
    expect(b2.url).toBe("https://example.test");
  });

  it("opens a draft in place of an untouched empty tab", () => {
    const pristine = useTabs.getState().tabs[0];
    const draft = createRequestDraft({ url: "https://x.test", savedId: "saved-1" });
    useTabs.getState().openDraft(draft);
    expect(useTabs.getState().tabs.map((t) => t.id)).toEqual([draft.id]);
    expect(useTabs.getState().tabs.some((t) => t.id === pristine.id)).toBe(false);

    const second = createRequestDraft({ url: "https://y.test" });
    useTabs.getState().openDraft(second);
    expect(useTabs.getState().tabs).toHaveLength(2);
    expect(useTabs.getState().activeId).toBe(second.id);
  });
});
