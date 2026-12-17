import { describe, expect, it } from "vitest";
import { formatBytes, formatDuration, statusColor } from "./format";

describe("formatting", () => {
  it("formats sizes", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.00 KB");
    expect(formatBytes(50 * 1024)).toBe("50.0 KB");
    expect(formatBytes(3 * 1024 * 1024)).toBe("3.00 MB");
  });

  it("formats durations", () => {
    expect(formatDuration(42.4)).toBe("42 ms");
    expect(formatDuration(1520)).toBe("1.52 s");
  });

  it("colours status classes", () => {
    expect(statusColor(204)).toBe("var(--m-get)");
    expect(statusColor(404)).toBe("var(--m-post)");
    expect(statusColor(503)).toBe("var(--m-delete)");
  });
});
