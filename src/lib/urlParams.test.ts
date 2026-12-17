import { describe, expect, it } from "vitest";
import { buildUrl, paramsFromUrl, parseQuery } from "./urlParams";

const kv = (key: string, value: string, enabled = true) => ({ id: key, key, value, enabled });

describe("URL ↔ params sync", () => {
  it("parses raw query pairs, keeping encoding as typed", () => {
    expect(parseQuery("https://x.test/a?page=1&q=a%20b&flag#top")).toEqual([
      { key: "page", value: "1" },
      { key: "q", value: "a%20b" },
      { key: "flag", value: "" },
    ]);
    expect(parseQuery("https://x.test/a")).toEqual([]);
  });

  it("builds the query from enabled params and keeps the fragment", () => {
    const url = buildUrl("https://x.test/a?old=1#frag", [kv("page", "2"), kv("off", "x", false), kv("flag", "")]);
    expect(url).toBe("https://x.test/a?page=2&flag#frag");
    expect(buildUrl("https://x.test/a?x=1", [])).toBe("https://x.test/a");
  });

  it("keeps disabled params and reuses ids when the URL changes", () => {
    const prev = [kv("a", "1"), kv("hidden", "z", false)];
    const next = paramsFromUrl("https://x.test?a=2&b=3", prev);
    expect(next.map((p) => [p.key, p.value, p.enabled])).toEqual([
      ["a", "2", true],
      ["b", "3", true],
      ["hidden", "z", false],
    ]);
    expect(next[0].id).toBe("a");
  });
});
