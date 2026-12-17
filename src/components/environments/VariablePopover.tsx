import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Eye, EyeOff, Layers, Sparkles } from "lucide-react";
import { useVariablePopover, keepVariablePopover, leaveVariable } from "../../stores/variablePopover";
import { setActiveEnvironment, useEnvironments } from "../../stores/environments";
import { DYNAMIC_VARIABLES, useActiveEnvironment } from "../../lib/variables";
import { newId } from "../../lib/id";
import { isTauri } from "../../lib/ipc";
import { Button } from "../ui/Button";

const WIDTH = 340;
const NEW_ENV = "__new__";

/** Global popover for a hovered `{{variable}}`: shows its value and lets the user set it. */
export function VariablePopover() {
  const name = useVariablePopover((s) => s.name);
  const anchor = useVariablePopover((s) => s.anchor);
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });

  // Place below the variable, or above it when there is no room; keep it on screen.
  useLayoutEffect(() => {
    if (!anchor) return;
    const height = box.current?.offsetHeight ?? 200;
    const below = anchor.bottom + 6;
    const top = below + height > window.innerHeight - 8 ? Math.max(8, anchor.top - height - 6) : below;
    const left = Math.min(Math.max(8, anchor.left), window.innerWidth - WIDTH - 8);
    setPos({ left, top });
  }, [anchor, name]);

  useEffect(() => {
    if (!name) return;
    const close = () => useVariablePopover.getState().hide();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", close);
    };
  }, [name]);

  if (!name || !anchor) return null;
  return (
    <div
      ref={box}
      role="dialog"
      aria-label={`Variable ${name}`}
      style={{ left: pos.left, top: pos.top, width: WIDTH }}
      onMouseEnter={keepVariablePopover}
      onMouseLeave={leaveVariable}
      className="fixed z-50 rounded-lg border border-line bg-surface p-3 text-[13px] shadow-lg"
    >
      {/* Remount per variable so the form starts fresh. */}
      <Content key={name} name={name} />
    </div>
  );
}

function Content({ name }: { name: string }) {
  const list = useEnvironments((s) => s.list);
  const active = useActiveEnvironment();
  const setPinned = useVariablePopover((s) => s.setPinned);
  const existing = active?.variables.find((v) => v.key === name);

  const [value, setValue] = useState(existing?.value ?? "");
  const [target, setTarget] = useState(active?.id ?? list[0]?.id ?? NEW_ENV);
  const [envName, setEnvName] = useState("Local");
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const title = (
    <p className="mb-2 font-mono text-[13px] font-semibold text-[var(--link)] break-all">{`{{${name}}}`}</p>
  );

  if (name.startsWith("$")) {
    const description = DYNAMIC_VARIABLES[name];
    return (
      <>
        {title}
        <p className="flex items-start gap-2 text-muted">
          <Sparkles size={14} className="mt-0.5 shrink-0" />
          {description
            ? `Dynamic variable: ${description.toLowerCase()}, generated each time the request is sent.`
            : "Unknown dynamic variable. Supported: " + Object.keys(DYNAMIC_VARIABLES).join(", ") + "."}
        </p>
      </>
    );
  }

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!isTauri()) throw new Error("Environments need the Rustman desktop app.");
      const envs = useEnvironments.getState();
      let env = target === NEW_ENV ? await envs.create(envName.trim() || "Local") : envs.list.find((e) => e.id === target);
      if (!env) throw new Error("The environment no longer exists.");
      const has = env.variables.some((v) => v.key === name);
      const variables = has
        ? env.variables.map((v) => (v.key === name ? { ...v, value, enabled: true } : v))
        : [...env.variables, { id: newId(), key: name, value, enabled: true, secret: false }];
      env = await envs.save(env.id, env.name, variables);
      if (active?.id !== env.id) await setActiveEnvironment(env.id);
      setSaved(true);
      setPinned(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const defined = existing && existing.enabled;
  const changed = value !== (existing?.value ?? "");
  const secret = existing?.secret ?? false;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && (changed || !defined)) void save();
      }}
      onFocus={() => setPinned(true)}
    >
      {title}
      <p className="mb-2 flex items-center gap-1.5 text-[12.5px] text-muted">
        <Layers size={13} className="shrink-0" />
        {defined
          ? `Environment: ${active!.name}`
          : existing
            ? `Disabled in "${active!.name}". Saving enables it.`
            : active
              ? `Not defined in "${active.name}".`
              : "Not defined: no environment is selected."}
      </p>

      <div className="flex items-center gap-1.5">
        <input
          type={secret && !reveal ? "password" : "text"}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
          placeholder={/url|host|link/i.test(name) ? "https://api.example.com" : "Value"}
          aria-label={`Value of ${name}`}
          spellCheck={false}
          className="field min-w-0 flex-1 font-mono text-[12.5px]"
        />
        {secret && (
          <button
            type="button"
            onClick={() => setReveal((r) => !r)}
            title={reveal ? "Hide value" : "Show value"}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted hover:bg-surface-2"
          >
            {reveal ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        )}
      </div>

      {!existing && (
        <div className="mt-2 flex items-center gap-2">
          <label htmlFor="var-env" className="shrink-0 text-[12.5px] text-muted">
            Save to
          </label>
          <select
            id="var-env"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="field h-8 min-w-0 flex-1 cursor-pointer text-[12.5px]"
          >
            {list.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
            <option value={NEW_ENV}>New environment…</option>
          </select>
        </div>
      )}
      {!existing && target === NEW_ENV && (
        <input
          value={envName}
          onChange={(e) => setEnvName(e.target.value)}
          aria-label="New environment name"
          placeholder="Environment name"
          className="field mt-2 w-full text-[12.5px]"
        />
      )}

      {error && <p className="mt-2 text-[12.5px] text-danger">{error}</p>}
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[12px] text-muted">{saved ? "Saved." : ""}</span>
        <div className="flex gap-2">
          {active && (
            <Button
              onClick={() => {
                useEnvironments.getState().edit(active.id);
                useVariablePopover.getState().hide();
              }}
            >
              Open environment
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={busy || (defined && !changed)}>
            {defined ? "Save" : "Add"}
          </Button>
        </div>
      </div>
    </form>
  );
}
