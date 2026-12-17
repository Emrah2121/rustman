import type { RequestAuth } from "../../types/request";
import type { RequestData } from "../../types/collections";
import {
  arr,
  emptyData,
  isObj,
  noAuth,
  paramsOf,
  row,
  str,
  variable,
  type ImportItem,
  type ImportResult,
} from "./types";

/**
 * Postman Collection v2.0 / v2.1 and Postman environment files.
 *
 * Pre-request and test scripts are not imported and never executed; the
 * number skipped is reported as a warning.
 */

type Obj = Record<string, unknown>;

export function isPostmanCollection(json: unknown): json is Obj {
  return isObj(json) && isObj(json.info) && /schema\.getpostman\.com\/json\/collection/i.test(str(json.info.schema));
}

export function isPostmanEnvironment(json: unknown): json is Obj {
  return (
    isObj(json) &&
    Array.isArray(json.values) &&
    (str(json._postman_variable_scope) === "environment" || (typeof json.name === "string" && !("info" in json)))
  );
}

function description(d: unknown): string {
  if (typeof d === "string") return d;
  if (isObj(d)) return str(d.content);
  return "";
}

/** Auth parameters come as an array of {key, value} in v2.1 and as an object in v2.0. */
function authParams(v: unknown): Map<string, string> {
  const map = new Map<string, string>();
  if (Array.isArray(v)) {
    for (const p of v) {
      if (isObj(p)) map.set(str(p.key), str(p.value));
    }
  } else if (isObj(v)) {
    for (const [k, val] of Object.entries(v)) map.set(k, str(val));
  }
  return map;
}

/** Returns null for "inherit" (or a missing auth), so the parent's auth applies. */
function parseAuth(auth: unknown, warnings: Set<string>): RequestAuth | null {
  if (!isObj(auth)) return null;
  const type = str(auth.type);
  const p = authParams(auth[type]);
  const out = noAuth();
  switch (type) {
    case "noauth":
      return out;
    case "inherit":
      return null;
    case "basic":
      out.type = "basic";
      out.basic = { username: p.get("username") ?? "", password: p.get("password") ?? "" };
      return out;
    case "bearer":
      out.type = "bearer";
      out.bearer = { token: p.get("token") ?? "" };
      return out;
    case "apikey":
      out.type = "apikey";
      out.apiKey = { key: p.get("key") ?? "", value: p.get("value") ?? "", addTo: p.get("in") === "query" ? "query" : "header" };
      return out;
    default:
      warnings.add(`Authorization type "${type}" is not supported yet; those requests use no authorization.`);
      return out;
  }
}

function urlOf(u: unknown): string {
  if (typeof u === "string") return u;
  if (!isObj(u)) return "";
  if (typeof u.raw === "string") return u.raw;
  const protocol = str(u.protocol);
  const host = Array.isArray(u.host) ? u.host.map(str).join(".") : str(u.host);
  const path = Array.isArray(u.path) ? u.path.map((s) => (isObj(s) ? str(s.value) : str(s))).join("/") : str(u.path);
  const query = arr(u.query)
    .filter((q) => isObj(q) && !q.disabled)
    .map((q) => {
      const o = q as Obj;
      return o.value == null ? str(o.key) : `${str(o.key)}=${str(o.value)}`;
    })
    .join("&");
  return `${protocol ? `${protocol}://` : ""}${host}${path ? `/${path}` : ""}${query ? `?${query}` : ""}`;
}

/** Postman path variables (`:id`) become `{{id}}` variables. */
function pathVariables(url: string, u: unknown, vars: Map<string, string>): string {
  if (!isObj(u)) return url;
  for (const v of arr(u.variable)) {
    if (isObj(v) && v.key) vars.set(str(v.key), str(v.value));
  }
  const q = url.indexOf("?");
  const base = q === -1 ? url : url.slice(0, q);
  const rest = q === -1 ? "" : url.slice(q);
  return base.replace(/\/:([A-Za-z_][\w-]*)/g, (_m, name: string) => {
    if (!vars.has(name)) vars.set(name, "");
    return `/{{${name}}}`;
  }) + rest;
}

function parseBody(body: unknown, data: RequestData, warnings: Set<string>) {
  if (!isObj(body) || body.disabled) return;
  const mode = str(body.mode);
  switch (mode) {
    case "raw": {
      const lang = isObj(body.options) && isObj(body.options.raw) ? str(body.options.raw.language) : "";
      const raw = str(body.raw);
      const looksJson = /^\s*[[{]/.test(raw);
      data.body.mode = lang === "json" || (!lang && looksJson) ? "json" : "text";
      data.body.raw = raw;
      break;
    }
    case "urlencoded":
      data.body.mode = "form-urlencoded";
      data.body.form = arr(body.urlencoded)
        .filter(isObj)
        .map((f) => row(str(f.key), str(f.value), !f.disabled));
      break;
    case "formdata":
      data.body.mode = "form-data";
      data.body.form = arr(body.formdata)
        .filter(isObj)
        .map((f) =>
          f.type === "file"
            ? row(str(f.key), Array.isArray(f.src) ? str(f.src[0]) : str(f.src), !f.disabled, "file")
            : row(str(f.key), str(f.value), !f.disabled, "text"),
        );
      break;
    case "file":
      data.body.mode = "binary";
      data.body.binaryPath = isObj(body.file) ? str(body.file.src) : "";
      break;
    case "graphql": {
      const g = isObj(body.graphql) ? body.graphql : {};
      let variables: unknown = {};
      try {
        variables = g.variables ? JSON.parse(str(g.variables)) : {};
      } catch {
        variables = {};
      }
      data.body.mode = "json";
      data.body.raw = JSON.stringify({ query: str(g.query), variables }, null, 2);
      warnings.add("GraphQL bodies were imported as JSON ({ query, variables }).");
      break;
    }
    default:
      if (mode) warnings.add(`Body mode "${mode}" is not supported; those bodies were left empty.`);
  }
}

interface Ctx {
  warnings: Set<string>;
  scripts: number;
  pathVars: Map<string, string>;
}

function countScripts(node: Obj): number {
  return arr(node.event).filter((e) => isObj(e) && isObj(e.script) && arr(e.script.exec).some((l) => str(l).trim())).length;
}

function parseItems(items: unknown, inherited: RequestAuth, ctx: Ctx): ImportItem[] {
  const out: ImportItem[] = [];
  for (const it of arr(items)) {
    if (!isObj(it)) continue;
    ctx.scripts += countScripts(it);
    if (Array.isArray(it.item)) {
      const auth = parseAuth(it.auth, ctx.warnings) ?? inherited;
      out.push({ kind: "folder", name: str(it.name), items: parseItems(it.item, auth, ctx) });
      continue;
    }
    const req = isObj(it.request) ? it.request : typeof it.request === "string" ? { url: it.request } : null;
    if (!req) continue;
    const data = emptyData();
    let url = urlOf(req.url).trim();
    url = pathVariables(url, req.url, ctx.pathVars);
    data.params = paramsOf(url);
    // Disabled query params are not part of the raw URL; keep them as disabled rows.
    if (isObj(req.url)) {
      for (const q of arr(req.url.query)) {
        if (isObj(q) && q.disabled) data.params.push(row(str(q.key), str(q.value), false));
      }
    }
    const headers = typeof req.header === "string" ? [] : arr(req.header);
    data.headers = headers.filter(isObj).map((h) => row(str(h.key), str(h.value), !h.disabled));
    data.auth = parseAuth(req.auth, ctx.warnings) ?? inherited;
    parseBody(req.body, data, ctx.warnings);
    data.description = description(req.description ?? it.description);
    out.push({ kind: "request", name: str(it.name) || url || "Request", method: str(req.method) || "GET", url, data });
  }
  return out;
}

export function parsePostmanCollection(json: Obj): Extract<ImportResult, { type: "collection" }> {
  const info = json.info as Obj;
  const ctx: Ctx = { warnings: new Set(), scripts: countScripts(json), pathVars: new Map() };
  const rootAuth = parseAuth(json.auth, ctx.warnings) ?? noAuth();
  const items = parseItems(json.item, rootAuth, ctx);
  const name = str(info.name) || "Imported collection";

  const variables = arr(json.variable)
    .filter(isObj)
    .filter((v) => str(v.key))
    .map((v) => variable(str(v.key), str(v.value), v.type === "secret", !v.disabled));
  for (const [key, value] of ctx.pathVars) {
    if (!variables.some((v) => v.key === key)) variables.push(variable(key, value));
  }

  const warnings = [...ctx.warnings];
  if (ctx.scripts > 0) {
    warnings.push(`${ctx.scripts} pre-request/test script(s) were not imported. Rustman does not run imported scripts.`);
  }
  if (variables.length) warnings.push(`Collection variables were imported as the environment "${name}".`);
  return {
    type: "collection",
    format: "Postman Collection",
    collection: { name, description: description(info.description), items },
    environment: variables.length ? { name, variables } : null,
    warnings,
  };
}

export function parsePostmanEnvironment(json: Obj): Extract<ImportResult, { type: "environment" }> {
  const variables = arr(json.values)
    .filter(isObj)
    .filter((v) => str(v.key))
    .map((v) => variable(str(v.key), str(v.value), v.type === "secret", v.enabled !== false));
  return {
    type: "environment",
    format: "Postman Environment",
    environment: { name: str(json.name) || "Imported environment", variables },
  };
}

