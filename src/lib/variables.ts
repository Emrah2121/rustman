import { useMemo } from "react";
import { useEnvironments } from "../stores/environments";
import { useSettings } from "../stores/settings";
import type { Environment } from "../types/collections";

/** Built-in values generated when a request is sent (see the Rust `variables` module). */
export const DYNAMIC_VARIABLES: Record<string, string> = {
  $guid: "A random UUID v4",
  $randomUUID: "A random UUID v4",
  $timestamp: "The current Unix time in seconds",
  $isoTimestamp: "The current time in ISO 8601 (UTC)",
  $randomInt: "A random integer from 0 to 1000",
};

export type Segment = { text: string; variable?: string };

/**
 * Splits text into plain parts and `{{name}}` references, using the same rules
 * as the Rust substitution: the name is trimmed and an unclosed `{{` is plain text.
 */
export function splitVariables(text: string): Segment[] {
  const out: Segment[] = [];
  let rest = text;
  for (;;) {
    const start = rest.indexOf("{{");
    if (start === -1) break;
    const end = rest.indexOf("}}", start + 2);
    if (end === -1) break;
    const name = rest.slice(start + 2, end).trim();
    if (start > 0) out.push({ text: rest.slice(0, start) });
    const raw = rest.slice(start, end + 2);
    out.push(name ? { text: raw, variable: name } : { text: raw });
    rest = rest.slice(end + 2);
  }
  if (rest) out.push({ text: rest });
  return out;
}

export function hasVariables(text: string): boolean {
  return splitVariables(text).some((s) => s.variable);
}

export interface ResolvedVariable {
  value: string;
  secret: boolean;
  dynamic: boolean;
}

/** Enabled variables of an environment, by name (the first definition wins, like the backend). */
export function variablesOf(env: Environment | undefined): Map<string, ResolvedVariable> {
  const map = new Map<string, ResolvedVariable>();
  for (const v of env?.variables ?? []) {
    if (v.enabled && v.key && !map.has(v.key)) map.set(v.key, { value: v.value, secret: v.secret, dynamic: false });
  }
  return map;
}

export function useActiveEnvironment(): Environment | undefined {
  const id = useSettings((s) => s.settings.activeEnvironmentId);
  return useEnvironments((s) => (id ? s.list.find((e) => e.id === id) : undefined));
}

/** Looks a name up in the active environment and the dynamic variables. */
export function useVariableResolver(): (name: string) => ResolvedVariable | null {
  const env = useActiveEnvironment();
  return useMemo(() => {
    const vars = variablesOf(env);
    return (name: string) =>
      vars.get(name) ?? (name in DYNAMIC_VARIABLES ? { value: "", secret: false, dynamic: true } : null);
  }, [env]);
}
