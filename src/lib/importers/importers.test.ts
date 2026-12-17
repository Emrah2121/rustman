import { describe, expect, it } from "vitest";
import { parseImport } from "./index";
import { countRequests, type ImportItem } from "./types";

const postman = {
  info: { name: "Shop", schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json", description: "Demo" },
  auth: { type: "bearer", bearer: [{ key: "token", value: "{{token}}", type: "string" }] },
  variable: [{ key: "base", value: "https://shop.test" }, { key: "token", value: "s3", type: "secret" }],
  event: [{ listen: "prerequest", script: { exec: ["console.log(1)"] } }],
  item: [
    {
      name: "Users",
      item: [
        {
          name: "Get user",
          request: {
            method: "GET",
            header: [{ key: "Accept", value: "application/json" }, { key: "X-Off", value: "1", disabled: true }],
            url: {
              raw: "{{base}}/users/:id?full=true",
              host: ["{{base}}"],
              path: ["users", ":id"],
              query: [{ key: "full", value: "true" }, { key: "debug", value: "1", disabled: true }],
              variable: [{ key: "id", value: "42" }],
            },
          },
        },
        {
          name: "Create user",
          request: {
            method: "POST",
            auth: { type: "basic", basic: [{ key: "username", value: "ada" }, { key: "password", value: "pw" }] },
            body: { mode: "raw", raw: '{"name":"Ada"}', options: { raw: { language: "json" } } },
            url: "{{base}}/users",
          },
        },
      ],
    },
    {
      name: "Upload",
      request: {
        method: "PUT",
        auth: { type: "noauth" },
        body: {
          mode: "formdata",
          formdata: [
            { key: "file", type: "file", src: "/tmp/a.png" },
            { key: "note", type: "text", value: "hi" },
          ],
        },
        url: "{{base}}/upload",
      },
    },
  ],
};

function find(items: ImportItem[], name: string): Extract<ImportItem, { kind: "request" }> {
  for (const i of items) {
    if (i.kind === "request" && i.name === name) return i;
    if (i.kind === "folder") {
      try {
        return find(i.items, name);
      } catch {
        /* keep looking */
      }
    }
  }
  throw new Error(`no ${name}`);
}

describe("Postman collections", () => {
  it("converts folders, requests, auth inheritance, bodies and variables", async () => {
    const r = await parseImport(JSON.stringify(postman));
    if (r.type !== "collection") throw new Error(r.type);
    expect(r.format).toBe("Postman Collection");
    expect(r.collection.name).toBe("Shop");
    expect(countRequests(r.collection.items)).toBe(3);

    const get = find(r.collection.items, "Get user");
    expect(get.url).toBe("{{base}}/users/{{id}}?full=true");
    expect(get.data.params.map((p) => [p.key, p.enabled])).toEqual([["full", true], ["debug", false]]);
    expect(get.data.headers.map((h) => [h.key, h.enabled])).toEqual([["Accept", true], ["X-Off", false]]);
    expect(get.data.auth.type).toBe("bearer"); // inherited from the collection
    expect(get.data.auth.bearer.token).toBe("{{token}}");

    const create = find(r.collection.items, "Create user");
    expect(create.data.auth.basic).toEqual({ username: "ada", password: "pw" });
    expect(create.data.body).toMatchObject({ mode: "json", raw: '{"name":"Ada"}' });

    const upload = find(r.collection.items, "Upload");
    expect(upload.data.auth.type).toBe("none");
    expect(upload.data.body.mode).toBe("form-data");
    expect(upload.data.body.form.map((f) => [f.key, f.value, f.type])).toEqual([
      ["file", "/tmp/a.png", "file"],
      ["note", "hi", "text"],
    ]);

    const vars = r.environment!.variables.map((v) => [v.key, v.value, v.secret]);
    expect(vars).toEqual([["base", "https://shop.test", false], ["token", "s3", true], ["id", "42", false]]);
    expect(r.warnings.some((w) => /1 pre-request\/test script/.test(w))).toBe(true);
  });

  it("reads Postman environments", async () => {
    const r = await parseImport(
      JSON.stringify({
        name: "Prod",
        _postman_variable_scope: "environment",
        values: [
          { key: "url", value: "https://p.test", enabled: true },
          { key: "key", value: "k", type: "secret", enabled: false },
        ],
      }),
    );
    if (r.type !== "environment") throw new Error(r.type);
    expect(r.environment.name).toBe("Prod");
    expect(r.environment.variables.map((v) => [v.key, v.secret, v.enabled])).toEqual([
      ["url", false, true],
      ["key", true, false],
    ]);
  });
});

const openapiYaml = `
openapi: 3.0.3
info:
  title: Petstore
servers:
  - url: https://{env}.pets.test/v1
    variables:
      env: { default: api }
security:
  - bearer: []
components:
  securitySchemes:
    bearer: { type: http, scheme: bearer }
  schemas:
    Pet:
      type: object
      properties:
        id: { type: integer }
        name: { type: string, example: Rex }
        tags: { type: array, items: { type: string } }
        parent: { $ref: '#/components/schemas/Pet' }
paths:
  /pets/{petId}:
    parameters:
      - { name: petId, in: path, required: true, schema: { type: integer, example: 7 } }
    get:
      tags: [pets]
      summary: Get a pet
      parameters:
        - { name: verbose, in: query, schema: { type: boolean } }
        - { name: limit, in: query, required: true, schema: { type: integer, default: 10 } }
  /pets:
    post:
      tags: [pets]
      operationId: addPet
      requestBody:
        content:
          application/json:
            schema: { $ref: '#/components/schemas/Pet' }
  /health:
    get: {}
  /upload:
    post:
      security: []
      requestBody:
        content:
          multipart/form-data:
            schema:
              type: object
              properties:
                file: { type: string, format: binary }
                note: { type: string }
`;

describe("OpenAPI", () => {
  it("converts a YAML OpenAPI 3 spec", async () => {
    const r = await parseImport(openapiYaml);
    if (r.type !== "collection") throw new Error(r.type);
    expect(r.format).toBe("OpenAPI 3.0.3");
    expect(r.collection.name).toBe("Petstore");
    const [folder, ...rest] = r.collection.items;
    expect(folder).toMatchObject({ kind: "folder", name: "pets" });
    expect(rest.map((i) => i.name)).toEqual(["GET /health", "POST /upload"]);

    const get = find(r.collection.items, "Get a pet");
    expect(get.url).toBe("{{baseUrl}}/pets/{{petId}}?limit=10");
    expect(get.data.params.map((p) => [p.key, p.value, p.enabled])).toEqual([
      ["verbose", "true", false],
      ["limit", "10", true],
    ]);
    expect(get.data.auth).toMatchObject({ type: "bearer", bearer: { token: "{{bearerToken}}" } });

    const add = find(r.collection.items, "addPet");
    expect(JSON.parse(add.data.body.raw)).toEqual({ id: 0, name: "Rex", tags: ["string"], parent: null });

    const upload = find(r.collection.items, "POST /upload");
    expect(upload.data.auth.type).toBe("none");
    expect(upload.data.body.form.map((f) => [f.key, f.type])).toEqual([["file", "file"], ["note", "text"]]);

    const vars = Object.fromEntries(r.environment!.variables.map((v) => [v.key, [v.value, v.secret]]));
    expect(vars.baseUrl).toEqual(["https://api.pets.test/v1", false]);
    expect(vars.petId).toEqual(["7", false]);
    expect(vars.bearerToken).toEqual(["", true]);
  });

  it("converts Swagger 2 JSON", async () => {
    const r = await parseImport(
      JSON.stringify({
        swagger: "2.0",
        info: { title: "Old" },
        host: "old.test",
        basePath: "/api",
        schemes: ["http"],
        securityDefinitions: { key: { type: "apiKey", name: "X-Key", in: "header" } },
        security: [{ key: [] }],
        paths: {
          "/items": {
            post: {
              summary: "Add",
              parameters: [{ in: "body", name: "body", schema: { type: "object", properties: { n: { type: "number" } } } }],
            },
          },
        },
      }),
    );
    if (r.type !== "collection") throw new Error(r.type);
    const add = find(r.collection.items, "Add");
    expect(add.url).toBe("{{baseUrl}}/items");
    expect(JSON.parse(add.data.body.raw)).toEqual({ n: 0 });
    expect(add.data.auth).toMatchObject({ type: "apikey", apiKey: { key: "X-Key", value: "{{apiKey}}", addTo: "header" } });
    expect(r.environment!.variables.find((v) => v.key === "baseUrl")?.value).toBe("http://old.test/api");
  });
});

describe("detection", () => {
  it("handles cURL and rejects unknown data", async () => {
    expect((await parseImport("curl https://a.test")).type).toBe("curl");
    await expect(parseImport('{"hello": 1}')).rejects.toThrow(/not recognised/);
    await expect(parseImport("just text")).rejects.toThrow(/not a cURL/);
    await expect(parseImport("   ")).rejects.toThrow(/Nothing/);
  });
});
