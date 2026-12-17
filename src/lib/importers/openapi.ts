import type { KeyValue, RequestAuth } from "../../types/request";
import { buildUrl } from "../urlParams";
import { arr, emptyData, isObj, noAuth, row, str, variable, type ImportItem, type ImportResult } from "./types";

/**
 * OpenAPI 3.x and Swagger 2.0 → collection. One request per operation,
 * grouped in folders by their first tag. The server URL becomes the
 * `{{baseUrl}}` variable, path parameters become `{{name}}` variables, and
 * bodies get an example generated from the schema.
 */

type Obj = Record<string, unknown>;

const METHODS = ["get", "post", "put", "patch", "delete", "head", "options"] as const;

export function isOpenApi(json: unknown): json is Obj {
  return isObj(json) && (typeof json.openapi === "string" || str(json.swagger).startsWith("2")) && isObj(json.paths);
}

/** Resolves a local `$ref` such as `#/components/schemas/Pet`. */
function deref(root: Obj, v: unknown, seen = new Set<string>()): unknown {
  let cur = v;
  while (isObj(cur) && typeof cur.$ref === "string") {
    const ref = cur.$ref;
    if (!ref.startsWith("#/") || seen.has(ref)) return {};
    seen.add(ref);
    let target: unknown = root;
    for (const part of ref.slice(2).split("/")) {
      const key = part.replace(/~1/g, "/").replace(/~0/g, "~");
      target = isObj(target) ? target[key] : undefined;
    }
    cur = target ?? {};
  }
  return cur;
}

/** Builds an example value from a JSON schema (depth-limited, cycle-safe). */
export function exampleFor(root: Obj, schema: unknown, depth = 0, seen: Set<unknown> = new Set()): unknown {
  if (depth > 8) return null;
  const s = deref(root, schema);
  if (!isObj(s) || seen.has(s)) return null;
  if ("example" in s) return s.example;
  if (Array.isArray(s.examples) && s.examples.length) return s.examples[0];
  if ("default" in s) return s.default;
  if (Array.isArray(s.enum) && s.enum.length) return s.enum[0];
  const next = new Set(seen).add(s);
  if (Array.isArray(s.allOf)) {
    const merged: Obj = {};
    for (const part of s.allOf) {
      const ex = exampleFor(root, part, depth + 1, next);
      if (isObj(ex)) Object.assign(merged, ex);
    }
    return merged;
  }
  for (const key of ["oneOf", "anyOf"] as const) {
    if (Array.isArray(s[key]) && s[key].length) return exampleFor(root, s[key][0], depth + 1, next);
  }
  const type = Array.isArray(s.type) ? str(s.type.find((t) => t !== "null")) : str(s.type);
  if (type === "object" || (!type && isObj(s.properties))) {
    const out: Obj = {};
    for (const [k, v] of Object.entries(isObj(s.properties) ? s.properties : {})) out[k] = exampleFor(root, v, depth + 1, next);
    return out;
  }
  if (type === "array") return [exampleFor(root, s.items, depth + 1, next)].filter((x) => x !== null);
  if (type === "integer" || type === "number") return 0;
  if (type === "boolean") return true;
  if (type === "string") {
    const f = str(s.format);
    if (f === "date-time") return "2026-01-01T00:00:00Z";
    if (f === "date") return "2026-01-01";
    if (f === "uuid") return "00000000-0000-0000-0000-000000000000";
    if (f === "email") return "user@example.com";
    if (f === "uri" || f === "url") return "https://example.com";
    return "string";
  }
  return null;
}

function scalarExample(root: Obj, param: Obj): string {
  if ("example" in param) return str(param.example);
  const ex = exampleFor(root, param.schema ?? param);
  return ex === null || isObj(ex) || Array.isArray(ex) ? "" : str(ex);
}

interface Ctx {
  root: Obj;
  vars: Map<string, { value: string; secret: boolean }>;
  warnings: Set<string>;
}

function addVar(ctx: Ctx, key: string, value = "", secret = false) {
  if (!ctx.vars.has(key)) ctx.vars.set(key, { value, secret });
}

function authFor(ctx: Ctx, op: Obj): RequestAuth {
  const { root } = ctx;
  const security = Array.isArray(op.security) ? op.security : arr(root.security);
  const first = security.find(isObj);
  const out = noAuth();
  if (!first) return out;
  const name = Object.keys(first)[0];
  if (!name) return out;
  const schemes = isObj(root.components) && isObj(root.components.securitySchemes)
    ? root.components.securitySchemes
    : isObj(root.securityDefinitions)
      ? root.securityDefinitions
      : {};
  const scheme = deref(root, (schemes as Obj)[name]);
  if (!isObj(scheme)) return out;
  const type = str(scheme.type);
  const httpScheme = str(scheme.scheme).toLowerCase();
  if ((type === "http" && httpScheme === "basic") || type === "basic") {
    out.type = "basic";
    out.basic = { username: "{{username}}", password: "{{password}}" };
    addVar(ctx, "username");
    addVar(ctx, "password", "", true);
  } else if (type === "http" && httpScheme === "bearer") {
    out.type = "bearer";
    out.bearer = { token: "{{bearerToken}}" };
    addVar(ctx, "bearerToken", "", true);
  } else if (type === "apiKey") {
    const where = str(scheme.in);
    if (where === "header" || where === "query") {
      out.type = "apikey";
      out.apiKey = { key: str(scheme.name), value: "{{apiKey}}", addTo: where };
      addVar(ctx, "apiKey", "", true);
    } else {
      ctx.warnings.add(`API keys sent in a ${where} are not supported; set them up manually.`);
    }
  } else if (type === "oauth2" || type === "openIdConnect") {
    out.type = "bearer";
    out.bearer = { token: "{{accessToken}}" };
    addVar(ctx, "accessToken", "", true);
    ctx.warnings.add("OAuth 2.0 flows are not supported yet; requests use a bearer {{accessToken}} variable instead.");
  }
  return out;
}

function bodyFor(ctx: Ctx, op: Obj, params: Obj[], data: ReturnType<typeof emptyData>, consumes: string[]) {
  const { root } = ctx;
  // OpenAPI 3: requestBody.content
  const rb = deref(root, op.requestBody);
  if (isObj(rb) && isObj(rb.content)) {
    const content = rb.content as Obj;
    const types = Object.keys(content);
    const pick =
      types.find((t) => /json/i.test(t)) ??
      types.find((t) => /x-www-form-urlencoded/i.test(t)) ??
      types.find((t) => /multipart\/form-data/i.test(t)) ??
      types[0];
    if (!pick) return;
    const media = isObj(content[pick]) ? (content[pick] as Obj) : {};
    let example: unknown = media.example;
    if (example === undefined && isObj(media.examples)) {
      const firstEx = deref(root, Object.values(media.examples)[0]);
      if (isObj(firstEx)) example = firstEx.value;
    }
    if (example === undefined) example = exampleFor(root, media.schema);
    if (/json/i.test(pick)) {
      data.body.mode = "json";
      data.body.raw = example === null || example === undefined ? "" : JSON.stringify(example, null, 2);
    } else if (/x-www-form-urlencoded|multipart\/form-data/i.test(pick)) {
      const multipart = /multipart/i.test(pick);
      data.body.mode = multipart ? "form-data" : "form-urlencoded";
      const schema = deref(root, media.schema);
      const props = isObj(schema) && isObj(schema.properties) ? schema.properties : {};
      data.body.form = Object.entries(props).map(([k, v]) => {
        const p = deref(root, v);
        const isFile = multipart && isObj(p) && (str(p.format) === "binary" || str(p.format) === "base64");
        return isFile ? row(k, "", true, "file") : row(k, scalarExample(root, isObj(p) ? p : {}), true, multipart ? "text" : undefined);
      });
    } else if (/octet-stream|^image\/|^application\/pdf/i.test(pick)) {
      data.body.mode = "binary";
    } else {
      data.body.mode = "text";
      data.body.raw = typeof example === "string" ? example : "";
    }
    if (!/json|x-www-form-urlencoded|multipart/i.test(pick)) data.headers.push(row("Content-Type", pick));
    return;
  }
  // Swagger 2: in: body / in: formData
  const bodyParam = params.find((p) => p.in === "body");
  if (bodyParam) {
    const ex = exampleFor(root, bodyParam.schema);
    data.body.mode = "json";
    data.body.raw = ex === null ? "" : JSON.stringify(ex, null, 2);
    return;
  }
  const formParams = params.filter((p) => p.in === "formData");
  if (formParams.length) {
    const multipart = consumes.some((c) => /multipart/i.test(c)) || formParams.some((p) => p.type === "file");
    data.body.mode = multipart ? "form-data" : "form-urlencoded";
    data.body.form = formParams.map((p) =>
      p.type === "file" ? row(str(p.name), "", true, "file") : row(str(p.name), scalarExample(root, p), true, multipart ? "text" : undefined),
    );
  }
}

function baseUrlOf(root: Obj, warnings: Set<string>): string {
  if (typeof root.openapi === "string") {
    const server = arr(root.servers).find(isObj);
    if (!server) return "";
    let url = str(server.url);
    const vars = isObj(server.variables) ? server.variables : {};
    url = url.replace(/\{([^}]+)\}/g, (_m, name: string) => {
      const v = vars[name];
      return isObj(v) ? str(v.default) : "";
    });
    if (url.startsWith("/")) warnings.add("The server URL is relative; set {{baseUrl}} to the full address.");
    return url.replace(/\/$/, "");
  }
  const host = str(root.host);
  if (!host) return "";
  const scheme = str(arr(root.schemes)[0]) || "https";
  return `${scheme}://${host}${str(root.basePath).replace(/\/$/, "")}`;
}

export function parseOpenApi(root: Obj): Extract<ImportResult, { type: "collection" }> {
  const warnings = new Set<string>();
  const ctx: Ctx = { root, vars: new Map(), warnings };
  const info = isObj(root.info) ? root.info : {};
  const name = str(info.title) || "Imported API";
  addVar(ctx, "baseUrl", baseUrlOf(root, warnings));
  const rootConsumes = arr(root.consumes).map(str);

  const folders = new Map<string, ImportItem[]>();
  const topLevel: ImportItem[] = [];

  for (const [path, rawItem] of Object.entries(root.paths as Obj)) {
    const pathItem = deref(root, rawItem);
    if (!isObj(pathItem)) continue;
    const shared = arr(pathItem.parameters).map((p) => deref(root, p)).filter(isObj);
    for (const method of METHODS) {
      const op = pathItem[method];
      if (!isObj(op)) continue;
      const own = arr(op.parameters).map((p) => deref(root, p)).filter(isObj);
      // Operation parameters override path-level ones with the same name and location.
      const params = [...shared.filter((s) => !own.some((o) => o.name === s.name && o.in === s.in)), ...own];

      const data = emptyData();
      const urlPath = path.replace(/\{([^}]+)\}/g, (_m, p: string) => {
        const param = params.find((x) => x.in === "path" && x.name === p);
        addVar(ctx, p, param ? scalarExample(root, param) : "");
        return `{{${p}}}`;
      });
      const query: KeyValue[] = params
        .filter((p) => p.in === "query")
        .map((p) => row(str(p.name), scalarExample(root, p), p.required === true));
      data.params = query;
      const url = buildUrl(`{{baseUrl}}${urlPath}`, query);
      data.headers = params
        .filter((p) => p.in === "header" && !/^(accept|content-type|authorization)$/i.test(str(p.name)))
        .map((p) => row(str(p.name), scalarExample(root, p), p.required === true));
      bodyFor(ctx, op, params, data, arr(op.consumes).map(str).concat(rootConsumes));
      data.auth = authFor(ctx, op);
      data.description = str(op.description);

      const request: ImportItem = {
        kind: "request",
        name: str(op.summary) || str(op.operationId) || `${method.toUpperCase()} ${path}`,
        method: method.toUpperCase(),
        url,
        data,
      };
      const tag = str(arr(op.tags)[0]);
      if (tag) {
        if (!folders.has(tag)) folders.set(tag, []);
        folders.get(tag)!.push(request);
      } else {
        topLevel.push(request);
      }
    }
  }

  const items: ImportItem[] = [
    ...[...folders].map(([tag, list]): ImportItem => ({ kind: "folder", name: tag, items: list })),
    ...topLevel,
  ];
  const variables = [...ctx.vars].map(([k, v]) => variable(k, v.value, v.secret));
  return {
    type: "collection",
    format: typeof root.openapi === "string" ? `OpenAPI ${str(root.openapi)}` : "Swagger 2.0",
    collection: { name, description: str(info.description), items },
    environment: { name, variables },
    warnings: [...warnings, `Variables such as {{baseUrl}} were added to the environment "${name}".`],
  };
}
