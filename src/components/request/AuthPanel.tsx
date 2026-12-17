import type { ReactNode } from "react";
import type { AuthType, RequestAuth } from "../../types/request";
import { splitVariables } from "../../lib/variables";
import { VariableInput } from "../ui/VariableInput";

/** A value made only of `{{variables}}` is a reference, not a secret, so it is shown. */
const onlyVariables = (v: string) => {
  const parts = splitVariables(v);
  return parts.some((p) => p.variable) && parts.every((p) => p.variable || p.text.trim() === "");
};

const AUTH_TYPES: { id: AuthType; label: string }[] = [
  { id: "none", label: "No auth" },
  { id: "basic", label: "Basic auth" },
  { id: "bearer", label: "Bearer token" },
  { id: "apikey", label: "API key" },
];

interface Props {
  auth: RequestAuth;
  onChange: (auth: RequestAuth) => void;
}

export function AuthPanel({ auth, onChange }: Props) {
  return (
    <div className="grid max-w-2xl grid-cols-[140px_1fr] items-center gap-x-4 gap-y-3 p-3">
      <Label htmlFor="auth-type">Type</Label>
      <select
        id="auth-type"
        className="field w-56 cursor-pointer"
        value={auth.type}
        onChange={(e) => onChange({ ...auth, type: e.target.value as AuthType })}
      >
        {AUTH_TYPES.map((t) => (
          <option key={t.id} value={t.id}>
            {t.label}
          </option>
        ))}
      </select>

      {auth.type === "none" && (
        <p className="col-start-2 text-[12px] text-muted">This request does not use any authorization.</p>
      )}

      {auth.type === "basic" && (
        <>
          <Label htmlFor="auth-user">Username</Label>
          <VariableInput
            id="auth-user"
            className="field w-full font-mono text-[12px]"
            value={auth.basic.username}
            onChange={(e) => onChange({ ...auth, basic: { ...auth.basic, username: e.target.value } })}
          />
          <Label htmlFor="auth-pass">Password</Label>
          <VariableInput
            id="auth-pass"
            type={onlyVariables(auth.basic.password) ? "text" : "password"}
            className="field w-full font-mono text-[12px]"
            value={auth.basic.password}
            onChange={(e) => onChange({ ...auth, basic: { ...auth.basic, password: e.target.value } })}
          />
        </>
      )}

      {auth.type === "bearer" && (
        <>
          <Label htmlFor="auth-token">Token</Label>
          <VariableInput
            id="auth-token"
            type={onlyVariables(auth.bearer.token) ? "text" : "password"}
            className="field w-full font-mono text-[12px]"
            placeholder="Token or {{VARIABLE}}"
            value={auth.bearer.token}
            onChange={(e) => onChange({ ...auth, bearer: { token: e.target.value } })}
          />
        </>
      )}

      {auth.type === "apikey" && (
        <>
          <Label htmlFor="auth-key">Key</Label>
          <VariableInput
            id="auth-key"
            className="field w-full font-mono text-[12px]"
            placeholder="X-API-Key"
            value={auth.apiKey.key}
            onChange={(e) => onChange({ ...auth, apiKey: { ...auth.apiKey, key: e.target.value } })}
          />
          <Label htmlFor="auth-value">Value</Label>
          <VariableInput
            id="auth-value"
            type={onlyVariables(auth.apiKey.value) ? "text" : "password"}
            className="field w-full font-mono text-[12px]"
            value={auth.apiKey.value}
            onChange={(e) => onChange({ ...auth, apiKey: { ...auth.apiKey, value: e.target.value } })}
          />
          <Label htmlFor="auth-addto">Add to</Label>
          <select
            id="auth-addto"
            className="field w-56 cursor-pointer"
            value={auth.apiKey.addTo}
            onChange={(e) =>
              onChange({ ...auth, apiKey: { ...auth.apiKey, addTo: e.target.value as "header" | "query" } })
            }
          >
            <option value="header">Header</option>
            <option value="query">Query parameters</option>
          </select>
        </>
      )}
    </div>
  );
}

function Label({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="text-[12px] text-muted">
      {children}
    </label>
  );
}
