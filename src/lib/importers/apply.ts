import { ipc, isTauri } from "../ipc";
import { draftFromSpec } from "../requestData";
import { useTabs } from "../../stores/tabs";
import { useCollections } from "../../stores/collections";
import { useEnvironments } from "../../stores/environments";
import { countRequests, type ImportedEnvironment, type ImportResult } from "./types";

export interface ImportOutcome {
  title: string;
  detail: string;
  warnings: string[];
}

async function createEnvironment(env: ImportedEnvironment): Promise<void> {
  await ipc.createEnvironment(env.name, env.variables);
  await useEnvironments.getState().load();
}

/** Saves a parsed import: opens a tab, or creates a collection / environment. */
export async function applyImport(result: ImportResult): Promise<ImportOutcome> {
  if (result.type === "curl") {
    useTabs.getState().openDraft(draftFromSpec(result.spec));
    return { title: "cURL command", detail: "Opened in a new tab.", warnings: [] };
  }
  if (!isTauri()) throw new Error("Importing collections needs the Rustman desktop app.");
  if (result.type === "environment") {
    await createEnvironment(result.environment);
    return {
      title: `Environment "${result.environment.name}"`,
      detail: `${result.format} · ${result.environment.variables.length} variable(s)`,
      warnings: [],
    };
  }
  const created = await ipc.importCollection(result.collection);
  if (result.environment) await createEnvironment(result.environment);
  const collections = useCollections.getState();
  await collections.load();
  collections.expand(created.id);
  const n = countRequests(result.collection.items);
  return {
    title: `Collection "${created.name}"`,
    detail: `${result.format} · ${n} request${n === 1 ? "" : "s"}`,
    warnings: result.warnings,
  };
}
