import { describe, expect, it } from "vitest";
import { toSpec } from "./spec";
import { createRequestDraft } from "./request";

describe("toSpec", () => {
  it("maps a plain GET", () => {
    const spec = toSpec(createRequestDraft({ url: "https://x.test" }));
    expect(spec).toMatchObject({ method: "GET", url: "https://x.test", auth: { type: "none" }, body: { mode: "none" } });
    expect(spec.options.followRedirects).toBe(true);
  });

  it("maps auth and body variants", () => {
    const draft = createRequestDraft({ method: "POST" });
    draft.auth = { ...draft.auth, type: "apikey", apiKey: { key: "k", value: "v", addTo: "query" } };
    draft.body = { mode: "json", raw: '{"a":1}', form: [], binaryPath: "" };
    const spec = toSpec(draft);
    expect(spec.auth).toEqual({ type: "apikey", key: "k", value: "v", addTo: "query" });
    expect(spec.body).toEqual({ mode: "json", text: '{"a":1}' });

    draft.auth = { ...draft.auth, type: "basic", basic: { username: "u", password: "p" } };
    draft.body = {
      mode: "form-data",
      raw: "",
      form: [
        { id: "1", key: "f", value: "x", enabled: false },
        { id: "2", key: "doc", value: "C:/a.pdf", enabled: true, type: "file" },
      ],
      binaryPath: "",
    };
    const spec2 = toSpec(draft);
    expect(spec2.auth).toEqual({ type: "basic", username: "u", password: "p" });
    expect(spec2.body).toEqual({
      mode: "form-data",
      fields: [
        { key: "f", value: "x", enabled: false, type: "text" },
        { key: "doc", value: "C:/a.pdf", enabled: true, type: "file" },
      ],
    });

    draft.body = { ...draft.body, mode: "binary", binaryPath: "/tmp/blob.bin" };
    expect(toSpec(draft).body).toEqual({ mode: "binary", path: "/tmp/blob.bin" });
  });
});
