import { describe, expect, it } from "vitest";
import { beautifyJson } from "./jsonFormat";

describe("beautifyJson", () => {
  it("indents objects and arrays", () => {
    expect(beautifyJson('{"a":1,"b":[true,null],"c":{}}')).toBe(
      '{\n  "a": 1,\n  "b": [\n    true,\n    null\n  ],\n  "c": {}\n}',
    );
  });

  it("keeps large numbers and string contents exactly", () => {
    expect(beautifyJson('{"id":12345678901234567890,"s":"a, b: {c} \\"q\\""}')).toBe(
      '{\n  "id": 12345678901234567890,\n  "s": "a, b: {c} \\"q\\""\n}',
    );
  });

  it("returns null for invalid or empty JSON", () => {
    expect(beautifyJson("{a:1}")).toBeNull();
    expect(beautifyJson("   ")).toBeNull();
  });
});
