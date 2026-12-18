import { describe, expect, it } from "vitest";
import { hasValueSuggestions, headerNameSuggestions, headerValueSuggestions } from "./headerSuggestions";

describe("header suggestions", () => {
  it("ranks prefix matches before matches inside the name", () => {
    const names = headerNameSuggestions("con");
    expect(names[0]).toBe("Connection");
    expect(names).toContain("Content-Type");
    expect(names.indexOf("Content-Type")).toBeLessThan(names.indexOf("Accept-Encoding") === -1 ? Infinity : names.indexOf("Accept-Encoding"));
    expect(headerNameSuggestions("content-type")).toEqual([]);
  });

  it("knows values for a header, whatever its case", () => {
    expect(headerValueSuggestions("content-type", "json")).toEqual(["application/json"]);
    expect(hasValueSuggestions("Accept")).toBe(true);
    expect(hasValueSuggestions("Host")).toBe(false);
    expect(hasValueSuggestions("X-Custom")).toBe(false);
  });
});
