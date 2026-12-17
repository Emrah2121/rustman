import { describe, expect, it } from "vitest";
import { parseCurl, shellQuote, toCurl, tokenize } from "./curl";

describe("tokenize", () => {
  it("handles quotes, escapes and line continuations", () => {
    expect(tokenize(`curl 'a b' "c \\"d\\"" e\\ f \\\n  -H x`)).toEqual(["curl", "a b", 'c "d"', "e f", "-H", "x"]);
    expect(tokenize("curl $'line1\\nline2'")).toEqual(["curl", "line1\nline2"]);
  });

  it("understands Windows cmd escaping", () => {
    const cmd = 'curl ^"https://api.test/a?x=1^&y=2^" ^\n  -H ^"accept: */*^"';
    expect(tokenize(cmd)).toEqual(["curl", "https://api.test/a?x=1&y=2", "-H", "accept: */*"]);
  });

  it("reports unclosed quotes", () => {
    expect(() => tokenize("curl 'abc")).toThrow(/unclosed/);
  });
});

describe("parseCurl", () => {
  it("parses a typical JSON POST", () => {
    const spec = parseCurl(`curl -X POST https://api.test/users \\
      -H 'Content-Type: application/json' -H "X-Trace: 1" \\
      --data-raw '{"name":"Ada"}' --compressed -sSL`);
    expect(spec.method).toBe("POST");
    expect(spec.url).toBe("https://api.test/users");
    expect(spec.headers).toEqual([{ key: "X-Trace", value: "1", enabled: true }]);
    expect(spec.body).toEqual({ mode: "json", text: '{"name":"Ada"}' });
  });

  it("defaults to POST with data and GET without", () => {
    expect(parseCurl("curl https://a.test -d 'a=1&b=x%20y'").method).toBe("POST");
    expect(parseCurl("curl https://a.test -d 'a=1&b=x%20y'").body).toEqual({
      mode: "form-urlencoded",
      fields: [
        { key: "a", value: "1", enabled: true },
        { key: "b", value: "x y", enabled: true },
      ],
    });
    expect(parseCurl("curl https://a.test").method).toBe("GET");
    expect(parseCurl("curl -I https://a.test").method).toBe("HEAD");
  });

  it("handles attached and grouped options", () => {
    const spec = parseCurl("curl -XPUT -sH 'A: 1' --url=https://a.test/x --header='B: 2'");
    expect(spec.method).toBe("PUT");
    expect(spec.url).toBe("https://a.test/x");
    expect(spec.headers.map((h) => h.key)).toEqual(["A", "B"]);
  });

  it("parses basic auth, cookies and user agent", () => {
    const spec = parseCurl("curl -u user:p%3Ass https://a.test -b 'sid=1' -A 'Tool/1.0'");
    expect(spec.auth).toEqual({ type: "basic", username: "user", password: "p%3Ass" });
    expect(spec.headers).toEqual([
      { key: "Cookie", value: "sid=1", enabled: true },
      { key: "User-Agent", value: "Tool/1.0", enabled: true },
    ]);
  });

  it("parses multipart forms with files", () => {
    const spec = parseCurl(`curl https://a.test/up -F 'name=Ada' -F 'doc=@"/home/me/a b.pdf";type=application/pdf'`);
    expect(spec.body).toEqual({
      mode: "form-data",
      fields: [
        { key: "name", value: "Ada", enabled: true, type: "text" },
        { key: "doc", value: "/home/me/a b.pdf", enabled: true, type: "file" },
      ],
    });
  });

  it("parses binary uploads and -G queries", () => {
    expect(parseCurl("curl https://a.test --data-binary @data.bin").body).toEqual({ mode: "binary", path: "data.bin" });
    const spec = parseCurl("curl -G https://a.test/s -d q=rust --data-urlencode 'tag=a b'");
    expect(spec.method).toBe("GET");
    expect(spec.url).toBe("https://a.test/s?q=rust&tag=a%20b");
    expect(spec.body).toEqual({ mode: "none" });
  });

  it("keeps non-JSON text bodies as text", () => {
    const spec = parseCurl("curl https://a.test -H 'Content-Type: text/csv' -d 'a,b'");
    expect(spec.body).toEqual({ mode: "text", text: "a,b" });
    expect(spec.headers).toEqual([{ key: "Content-Type", value: "text/csv", enabled: true }]);
  });

  it("rejects input that is not curl", () => {
    expect(() => parseCurl("wget https://a.test")).toThrow(/curl/);
    expect(() => parseCurl("curl -s")).toThrow(/no URL/);
  });
});

describe("toCurl", () => {
  it("quotes values safely", () => {
    expect(shellQuote("abc")).toBe("abc");
    expect(shellQuote("it's")).toBe(`'it'\\''s'`);
  });

  it("exports and re-imports a request", () => {
    const original = {
      method: "POST",
      url: "https://api.test/items?x=1",
      headers: [
        { key: "X-A", value: "1", enabled: true },
        { key: "X-Off", value: "no", enabled: false },
      ],
      auth: { type: "bearer" as const, token: "{{token}}" },
      body: { mode: "json" as const, text: `{"q":"it's"}` },
      options: { timeoutMs: 30_000, followRedirects: true },
    };
    const cmd = toCurl(original);
    expect(cmd).toContain("--header 'Authorization: Bearer {{token}}'");
    expect(cmd).not.toContain("X-Off");
    const back = parseCurl(cmd);
    expect(back.method).toBe("POST");
    expect(back.url).toBe(original.url);
    expect(back.body).toEqual(original.body);
    expect(back.headers).toEqual([
      { key: "X-A", value: "1", enabled: true },
      { key: "Authorization", value: "Bearer {{token}}", enabled: true },
    ]);
  });

  it("exports forms, api keys in the query and binary bodies", () => {
    const base = { method: "PUT", url: "https://a.test", headers: [], options: { timeoutMs: 1, followRedirects: true } };
    const form = toCurl({
      ...base,
      auth: { type: "apikey", key: "api_key", value: "k 1", addTo: "query" },
      body: {
        mode: "form-data",
        fields: [
          { key: "f", value: "C:\\a.txt", enabled: true, type: "file" },
          { key: "t", value: "@not-a-file", enabled: true, type: "text" },
        ],
      },
    });
    expect(form).toContain("--url 'https://a.test?api_key=k%201'");
    expect(form).toContain(`--form 'f=@"C:\\a.txt"'`);
    expect(form).toContain("--form-string t=@not-a-file");
    const reparsed = parseCurl(form);
    expect(reparsed.body).toEqual({
      mode: "form-data",
      fields: [
        { key: "f", value: "C:\\a.txt", enabled: true, type: "file" },
        { key: "t", value: "@not-a-file", enabled: true, type: "text" },
      ],
    });
    expect(toCurl({ ...base, auth: { type: "none" }, body: { mode: "binary", path: "/x.bin" } })).toContain(
      "--data-binary @/x.bin",
    );
  });
});
