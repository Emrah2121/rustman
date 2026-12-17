import type { HttpRequestSpec } from "../types/response";

/**
 * cURL import and export.
 *
 * Import understands the options that describe a request (method, URL,
 * headers, data, forms, basic auth, cookies). Options that only change how
 * curl itself behaves (-s, -L, --compressed, -o …) are ignored. Nothing in the
 * command is executed.
 */

type Spec = HttpRequestSpec;
type Field = { key: string; value: string; enabled: boolean };

/** Options that take a value but do not change the request we build. */
const IGNORED_WITH_VALUE = new Set([
  "-o", "--output", "-m", "--max-time", "--connect-timeout", "--retry", "--retry-delay", "--retry-max-time",
  "-x", "--proxy", "-U", "--proxy-user", "--cacert", "--capath", "--cert", "--key", "--cert-type", "--key-type",
  "-w", "--write-out", "-c", "--cookie-jar", "-D", "--dump-header", "--limit-rate", "-r", "--range",
  "--resolve", "--connect-to", "--max-redirs", "-K", "--config", "--interface", "--local-port", "-y",
  "--speed-time", "-Y", "--speed-limit", "-z", "--time-cond", "--trace", "--trace-ascii", "--stderr", "-E",
]);

const VALUE_OPTIONS = new Set([
  "-X", "--request", "-H", "--header", "-d", "--data", "--data-raw", "--data-binary", "--data-ascii",
  "--data-urlencode", "-F", "--form", "--form-string", "-u", "--user", "-b", "--cookie", "-A", "--user-agent",
  "-e", "--referer", "--url", "--oauth2-bearer", "--json",
  ...IGNORED_WITH_VALUE,
]);

/** Splits a shell command into words (POSIX quoting, plus Windows cmd `^` escapes). */
export function tokenize(input: string): string[] {
  let text = input.trim();
  // "Copy as cURL (cmd)" escapes with ^ and continues lines with ^<newline>.
  if (/\^"/.test(text) || /\^\r?\n/.test(text)) text = text.replace(/\^([\s\S])/g, "$1");
  const words: string[] = [];
  let word = "";
  let inWord = false;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === "\\" && (text[i + 1] === "\n" || (text[i + 1] === "\r" && text[i + 2] === "\n"))) {
      i += text[i + 1] === "\r" ? 3 : 2; // line continuation
      continue;
    }
    if (c === "`" && /[\r\n]/.test(text[i + 1] ?? "")) {
      i += 1; // PowerShell line continuation
      continue;
    }
    if (/\s/.test(c)) {
      if (inWord) words.push(word);
      word = "";
      inWord = false;
      i++;
      continue;
    }
    inWord = true;
    if (c === "'") {
      const end = text.indexOf("'", i + 1);
      if (end === -1) throw new Error("The command has an unclosed ' quote.");
      word += text.slice(i + 1, end);
      i = end + 1;
    } else if (c === "$" && text[i + 1] === "'") {
      // ANSI-C quoting: $'...\n...'
      let j = i + 2;
      while (j < text.length && text[j] !== "'") {
        if (text[j] === "\\" && j + 1 < text.length) {
          const n = text[j + 1];
          word += n === "n" ? "\n" : n === "t" ? "\t" : n === "r" ? "\r" : n;
          j += 2;
        } else word += text[j++];
      }
      if (j >= text.length) throw new Error("The command has an unclosed $' quote.");
      i = j + 1;
    } else if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') {
        if (text[j] === "\\" && j + 1 < text.length && '"\\$`\n'.includes(text[j + 1])) {
          if (text[j + 1] !== "\n") word += text[j + 1];
          j += 2;
        } else word += text[j++];
      }
      if (j >= text.length) throw new Error('The command has an unclosed " quote.');
      i = j + 1;
    } else if (c === "\\" && i + 1 < text.length) {
      word += text[i + 1];
      i += 2;
    } else {
      word += c;
      i++;
    }
  }
  if (inWord) words.push(word);
  return words;
}

function splitHeader(raw: string): Field | null {
  const idx = raw.indexOf(":");
  if (idx <= 0) return null;
  return { key: raw.slice(0, idx).trim(), value: raw.slice(idx + 1).trim(), enabled: true };
}

function decodeForm(s: string): string {
  try {
    return decodeURIComponent(s.replace(/\+/g, " "));
  } catch {
    return s;
  }
}

/** Parses a cURL command into a request. Throws with a readable message. */
export function parseCurl(command: string): Spec {
  const words = tokenize(command);
  if (words.length === 0 || !/^curl(\.exe)?$/i.test(words[0])) {
    throw new Error("Paste a command that starts with curl.");
  }

  let method: string | null = null;
  let url: string | null = null;
  const headers: Field[] = [];
  const data: string[] = [];
  const urlencoded: Field[] = [];
  const form: { key: string; value: string; enabled: boolean; type: "text" | "file" }[] = [];
  let binaryPath: string | null = null;
  let user: string | null = null;
  let bearer: string | null = null;
  let get = false;
  let head = false;
  let json = false;

  const take = (opt: string, i: number, attached: string | null): [string, number] => {
    if (attached !== null) return [attached, i];
    if (i + 1 >= words.length) throw new Error(`The option ${opt} needs a value.`);
    return [words[i + 1], i + 1];
  };

  for (let i = 1; i < words.length; i++) {
    let w = words[i];
    let attached: string | null = null;

    if (w.startsWith("--")) {
      const eq = w.indexOf("=");
      if (eq > 0 && VALUE_OPTIONS.has(w.slice(0, eq))) {
        attached = w.slice(eq + 1);
        w = w.slice(0, eq);
      }
    } else if (w.startsWith("-") && w.length > 2) {
      // -XPOST, -H'..', or grouped flags like -sSL / -sX POST
      const flag = w.slice(0, 2);
      if (VALUE_OPTIONS.has(flag)) {
        attached = w.slice(2);
        w = flag;
      } else {
        const letters = w.slice(1);
        let consumed = false;
        for (let k = 0; k < letters.length; k++) {
          const f = `-${letters[k]}`;
          if (VALUE_OPTIONS.has(f)) {
            // The rest of the group (or the next word) is this option's value.
            const rest = letters.slice(k + 1);
            words.splice(i, 1, f, ...(rest ? [rest] : []));
            consumed = true;
            break;
          }
          if (f === "-G") get = true;
          if (f === "-I") head = true;
        }
        if (consumed) {
          i--;
          continue;
        }
        continue;
      }
    }

    let value: string;
    switch (w) {
      case "-X":
      case "--request":
        [value, i] = take(w, i, attached);
        method = value.toUpperCase();
        break;
      case "--url":
        [value, i] = take(w, i, attached);
        url = value;
        break;
      case "-H":
      case "--header": {
        [value, i] = take(w, i, attached);
        const h = splitHeader(value);
        if (h) headers.push(h);
        break;
      }
      case "-A":
      case "--user-agent":
        [value, i] = take(w, i, attached);
        headers.push({ key: "User-Agent", value, enabled: true });
        break;
      case "-e":
      case "--referer":
        [value, i] = take(w, i, attached);
        headers.push({ key: "Referer", value, enabled: true });
        break;
      case "-b":
      case "--cookie":
        [value, i] = take(w, i, attached);
        // A value without "=" is a cookie file for curl; it cannot be imported.
        if (value.includes("=")) headers.push({ key: "Cookie", value, enabled: true });
        break;
      case "-u":
      case "--user":
        [value, i] = take(w, i, attached);
        user = value;
        break;
      case "--oauth2-bearer":
        [value, i] = take(w, i, attached);
        bearer = value;
        break;
      case "-d":
      case "--data":
      case "--data-ascii":
      case "--data-raw":
      case "--data-binary":
      case "--json":
        [value, i] = take(w, i, attached);
        if (w === "--json") json = true;
        if (w === "--data-binary" && value.startsWith("@")) binaryPath = value.slice(1);
        else data.push(value);
        break;
      case "--data-urlencode": {
        [value, i] = take(w, i, attached);
        const eq = value.indexOf("=");
        if (eq > 0) urlencoded.push({ key: value.slice(0, eq), value: value.slice(eq + 1), enabled: true });
        else urlencoded.push({ key: value.replace(/^=/, ""), value: "", enabled: true });
        break;
      }
      case "-F":
      case "--form":
      case "--form-string": {
        [value, i] = take(w, i, attached);
        const eq = value.indexOf("=");
        if (eq <= 0) throw new Error(`Cannot read the form field "${value}".`);
        const key = value.slice(0, eq);
        let v = value.slice(eq + 1);
        if (w !== "--form-string" && v.startsWith("@")) {
          v = v.slice(1).split(";")[0].replace(/^"(.*)"$/, "$1");
          form.push({ key, value: v, enabled: true, type: "file" });
        } else {
          if (w !== "--form-string") v = v.split(";type=")[0];
          form.push({ key, value: v, enabled: true, type: "text" });
        }
        break;
      }
      case "-G":
      case "--get":
        get = true;
        break;
      case "-I":
      case "--head":
        head = true;
        break;
      default:
        if (IGNORED_WITH_VALUE.has(w)) {
          if (attached === null) i++;
        } else if (!w.startsWith("-") && url === null) {
          url = w;
        }
      // Other flags (-s, -L, -k, --compressed, -v …) do not affect the request.
    }
  }

  if (!url) throw new Error("The cURL command has no URL.");

  const ct = headers.find((h) => h.key.toLowerCase() === "content-type");
  if (json) {
    if (!ct) headers.push({ key: "Content-Type", value: "application/json", enabled: true });
    if (!headers.some((h) => h.key.toLowerCase() === "accept")) {
      headers.push({ key: "Accept", value: "application/json", enabled: true });
    }
  }

  let body: Spec["body"] = { mode: "none" };
  const joined = data.join("&");
  if (get && (data.length || urlencoded.length)) {
    const extra = [joined, ...urlencoded.map((f) => `${encodeURIComponent(f.key)}=${encodeURIComponent(f.value)}`)]
      .filter(Boolean)
      .join("&");
    url += (url.includes("?") ? "&" : "?") + extra;
  } else if (form.length) {
    body = { mode: "form-data", fields: form };
  } else if (binaryPath !== null) {
    body = { mode: "binary", path: binaryPath };
  } else if (urlencoded.length || (data.length && isUrlencodedBody(joined, ct?.value))) {
    const fields = data.length ? parseUrlencoded(joined) : [];
    body = { mode: "form-urlencoded", fields: [...fields, ...urlencoded] };
  } else if (data.length) {
    const isJson = json || /json/i.test(ct?.value ?? "") || looksLikeJson(joined);
    body = { mode: isJson ? "json" : "text", text: joined };
  }

  // The engine sets these Content-Types itself; keep only non-default ones.
  const defaultCt =
    body.mode === "form-urlencoded" ? /^application\/x-www-form-urlencoded\s*$/i
    : body.mode === "json" ? /^application\/json\s*$/i
    : body.mode === "form-data" ? /^multipart\/form-data/i
    : null;
  const finalHeaders = headers.filter((h) => !(defaultCt && h.key.toLowerCase() === "content-type" && defaultCt.test(h.value)));

  let auth: Spec["auth"] = { type: "none" };
  if (user !== null) {
    const idx = user.indexOf(":");
    auth = idx >= 0
      ? { type: "basic", username: user.slice(0, idx), password: user.slice(idx + 1) }
      : { type: "basic", username: user, password: "" };
  } else if (bearer !== null) {
    auth = { type: "bearer", token: bearer };
  }

  const hasBody = body.mode !== "none";
  return {
    method: method ?? (head ? "HEAD" : hasBody ? "POST" : "GET"),
    url,
    headers: finalHeaders,
    auth,
    body,
    options: { timeoutMs: 30_000, followRedirects: true },
  };
}

function looksLikeJson(s: string): boolean {
  const t = s.trim();
  if (!(t.startsWith("{") || t.startsWith("["))) return false;
  try {
    JSON.parse(t);
    return true;
  } catch {
    return false;
  }
}

function isUrlencodedBody(s: string, contentType: string | undefined): boolean {
  if (contentType && !/x-www-form-urlencoded/i.test(contentType)) return false;
  if (looksLikeJson(s)) return false;
  return /^[^=&\s]+=[^&\s]*(&[^=&\s]+=[^&\s]*)*$/.test(s);
}

function parseUrlencoded(s: string): Field[] {
  return s
    .split("&")
    .filter(Boolean)
    .map((pair) => {
      const eq = pair.indexOf("=");
      const key = eq >= 0 ? pair.slice(0, eq) : pair;
      const value = eq >= 0 ? pair.slice(eq + 1) : "";
      return { key: decodeForm(key), value: decodeForm(value), enabled: true };
    });
}

// ------------------------------------------------------------------ export

/** Quotes a word for a POSIX shell. */
export function shellQuote(s: string): string {
  if (/^[\w@%+=:,./-]+$/.test(s)) return s;
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

/** Builds a cURL command (POSIX shell syntax) for a request. Variables are kept as {{name}}. */
export function toCurl(spec: Spec): string {
  const parts: string[] = [`curl --request ${spec.method.toUpperCase()}`];
  let url = spec.url.trim();
  const headers = spec.headers.filter((h) => h.enabled && h.key.trim() !== "");

  switch (spec.auth.type) {
    case "basic":
      parts.push(`--user ${shellQuote(`${spec.auth.username}:${spec.auth.password}`)}`);
      break;
    case "bearer":
      if (spec.auth.token.trim()) headers.push({ key: "Authorization", value: `Bearer ${spec.auth.token.trim()}`, enabled: true });
      break;
    case "apikey":
      if (spec.auth.key.trim()) {
        if (spec.auth.addTo === "query") {
          url += `${url.includes("?") ? "&" : "?"}${encodeURIComponent(spec.auth.key.trim())}=${encodeURIComponent(spec.auth.value)}`;
        } else headers.push({ key: spec.auth.key.trim(), value: spec.auth.value, enabled: true });
      }
      break;
  }

  parts.splice(1, 0, `--url ${shellQuote(url)}`);
  const hasHeader = (name: string) => headers.some((h) => h.key.toLowerCase() === name);

  const body = spec.body;
  if (body.mode === "json" && !hasHeader("content-type")) {
    headers.push({ key: "Content-Type", value: "application/json", enabled: true });
  }
  for (const h of headers) parts.push(`--header ${shellQuote(`${h.key.trim()}: ${h.value}`)}`);

  switch (body.mode) {
    case "json":
    case "text":
      parts.push(`--data-raw ${shellQuote(body.text)}`);
      break;
    case "form-urlencoded":
      for (const f of body.fields.filter((f) => f.enabled && f.key.trim() !== "")) {
        parts.push(`--data-urlencode ${shellQuote(`${f.key}=${f.value}`)}`);
      }
      break;
    case "form-data":
      for (const f of body.fields.filter((f) => f.enabled && f.key.trim() !== "")) {
        parts.push(
          f.type === "file"
            ? `--form ${shellQuote(`${f.key}=@"${f.value}"`)}`
            : `--form-string ${shellQuote(`${f.key}=${f.value}`)}`,
        );
      }
      break;
    case "binary":
      if (body.path) parts.push(`--data-binary ${shellQuote(`@${body.path}`)}`);
      break;
  }
  return parts.join(" \\\n  ");
}
