import { describe, expect, it } from "vitest";
import { suggestFileName } from "./fileName";

describe("suggestFileName", () => {
  it("uses the last path segment and adds an extension", () => {
    expect(suggestFileName("https://api.test/v1/users?page=2", "application/json; charset=utf-8")).toBe("users.json");
    expect(suggestFileName("https://cdn.test/img/logo.png", "image/png")).toBe("logo.png");
    expect(suggestFileName("https://api.test/", "text/html")).toBe("response.html");
    expect(suggestFileName("https://api.test/report", null)).toBe("report");
  });

  it("removes unsafe characters", () => {
    expect(suggestFileName("https://api.test/a%3Ab%2F..", "text/plain")).toBe("a_b_.txt");
  });
});
