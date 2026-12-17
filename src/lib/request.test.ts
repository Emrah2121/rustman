import { describe, expect, it } from "vitest";
import { activeCount, createRequestDraft, tabLabel } from "./request";

describe("request helpers", () => {
  it("creates a GET draft with no auth and no body", () => {
    const r = createRequestDraft();
    expect(r.method).toBe("GET");
    expect(r.auth.type).toBe("none");
    expect(r.body.mode).toBe("none");
  });

  it("counts only enabled rows with a key", () => {
    expect(
      activeCount([
        { id: "1", key: "a", value: "", enabled: true },
        { id: "2", key: "b", value: "", enabled: false },
        { id: "3", key: "  ", value: "x", enabled: true },
      ]),
    ).toBe(1);
  });

  it("labels unnamed tabs by URL without the scheme", () => {
    expect(tabLabel({ name: "Untitled request", url: "https://api.test/users" })).toBe("api.test/users");
    expect(tabLabel({ name: "Untitled request", url: "" })).toBe("Untitled request");
    expect(tabLabel({ name: "List users", url: "https://api.test/users" })).toBe("List users");
  });
});
