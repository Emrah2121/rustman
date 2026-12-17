import { describe, expect, it } from "vitest";
import { hasVariables, splitVariables, variablesOf } from "./variables";

describe("splitVariables", () => {
  it("splits text like the Rust substitution", () => {
    expect(splitVariables("{{base}}/a?x={{ id }}&y=1")).toEqual([
      { text: "{{base}}", variable: "base" },
      { text: "/a?x=" },
      { text: "{{ id }}", variable: "id" },
      { text: "&y=1" },
    ]);
    expect(splitVariables("a {{ b")).toEqual([{ text: "a {{ b" }]);
    expect(splitVariables("{{}}x")).toEqual([{ text: "{{}}" }, { text: "x" }]);
    expect(splitVariables("")).toEqual([]);
    expect(hasVariables("no vars")).toBe(false);
    expect(hasVariables("{{$guid}}")).toBe(true);
  });

  it("joins back to the original text", () => {
    const s = "x{{a}}{{b}}y{{c";
    expect(splitVariables(s).map((p) => p.text).join("")).toBe(s);
  });
});

describe("variablesOf", () => {
  it("keeps enabled variables and the first definition of a name", () => {
    const env = {
      id: "e",
      name: "E",
      createdAt: 0,
      updatedAt: 0,
      variables: [
        { id: "1", key: "a", value: "1", enabled: false, secret: false },
        { id: "2", key: "a", value: "2", enabled: true, secret: false },
        { id: "3", key: "a", value: "3", enabled: true, secret: false },
      ],
    };
    expect(variablesOf(env).get("a")?.value).toBe("2");
    expect(variablesOf(undefined).size).toBe(0);
  });
});
