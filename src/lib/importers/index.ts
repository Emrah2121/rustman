import { parseCurl } from "../curl";
import { isOpenApi, parseOpenApi } from "./openapi";
import { isPostmanCollection, isPostmanEnvironment, parsePostmanCollection, parsePostmanEnvironment } from "./postman";
import type { ImportResult } from "./types";

export type { ImportResult } from "./types";

/** Largest text accepted for one import (pasted or one file). */
export const MAX_IMPORT_BYTES = 50 * 1024 * 1024;

/**
 * Detects the format of pasted text or a file's contents and parses it:
 * cURL, Postman Collection v2.0/v2.1, Postman environment, or OpenAPI 3 /
 * Swagger 2 (JSON or YAML). Nothing is sent or executed.
 */
export async function parseImport(text: string): Promise<ImportResult> {
  if (text.length > MAX_IMPORT_BYTES) throw new Error("The data is larger than 50 MB.");
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Nothing to import.");
  if (/^curl(\.exe)?\s/i.test(trimmed)) return { type: "curl", spec: parseCurl(trimmed) };

  let json: unknown;
  try {
    json = JSON.parse(trimmed);
  } catch {
    if (/^(openapi|swagger)\s*:/m.test(trimmed)) {
      const yaml = await import("js-yaml");
      try {
        // JSON_SCHEMA: plain data only, no custom YAML types.
        json = yaml.load(trimmed, { schema: yaml.JSON_SCHEMA });
      } catch (e) {
        throw new Error(`The YAML could not be read: ${e instanceof Error ? e.message.split("\n")[0] : String(e)}`);
      }
    } else {
      throw new Error("This is not a cURL command, a Postman collection or environment, or an OpenAPI/Swagger spec.");
    }
  }

  if (isPostmanCollection(json)) return parsePostmanCollection(json);
  if (isOpenApi(json)) return parseOpenApi(json);
  if (isPostmanEnvironment(json)) return parsePostmanEnvironment(json);
  throw new Error("The format was not recognised. Supported: cURL, Postman Collection v2.0/v2.1, Postman environment, OpenAPI 3 and Swagger 2.");
}
