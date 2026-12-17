import { describe, expect, it } from "vitest";
import { fuzzyRanges, fuzzyScore } from "./fuzzy";

describe("fuzzyScore", () => {
  it("matches subsequences and rejects the rest", () => {
    expect(fuzzyScore("nt", "New tab")).not.toBeNull();
    expect(fuzzyScore("xyz", "New tab")).toBeNull();
    expect(fuzzyScore("", "anything")).toBe(0);
  });

  it("ranks substrings, word starts and early matches higher", () => {
    const rank = (q: string, items: string[]) =>
      items
        .map((t) => [t, fuzzyScore(q, t)] as const)
        .filter(([, s]) => s !== null)
        .sort((a, b) => b[1]! - a[1]!)
        .map(([t]) => t);
    expect(rank("tab", ["Close tab", "New tab", "Toggle sidebar"])[0]).toBe("New tab");
    expect(rank("nt", ["Environment: Dev", "New tab"])[0]).toBe("New tab");
    expect(rank("dark", ["Use dark theme", "Show the sidebar"])).toEqual(["Use dark theme"]);
  });

  it("returns highlight ranges", () => {
    expect(fuzzyRanges("tab", "New tab")).toEqual([[4, 7]]);
    expect(fuzzyRanges("nt", "New tab")).toEqual([[0, 1], [4, 5]]);
    expect(fuzzyRanges("zz", "New tab")).toEqual([]);
  });
});
