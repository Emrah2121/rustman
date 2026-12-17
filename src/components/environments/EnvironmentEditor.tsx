import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Lock, LockOpen, Trash2, X } from "lucide-react";
import { useEnvironments } from "../../stores/environments";
import { confirmDialog } from "../../stores/dialogs";
import type { Environment, Variable } from "../../types/collections";
import { newId } from "../../lib/id";
import { Button } from "../ui/Button";
import { IconButton } from "../ui/IconButton";

/** Modal editor for the environment selected in the environments store. */
export function EnvironmentEditor() {
  const editingId = useEnvironments((s) => s.editingId);
  const env = useEnvironments((s) => s.list.find((e) => e.id === s.editingId) ?? null);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (env && !d.open) d.showModal();
    if (!env && d.open) d.close();
  }, [env]);

  // The environment was deleted while open.
  useEffect(() => {
    if (editingId && !env && useEnvironments.getState().loaded) useEnvironments.getState().edit(null);
  }, [editingId, env]);

  return (
    <dialog
      ref={ref}
      aria-label="Edit environment"
      onCancel={(e) => {
        e.preventDefault();
        document.dispatchEvent(new CustomEvent("rustman:close-environment"));
      }}
      className="m-auto h-[min(640px,85vh)] w-[min(860px,92vw)] rounded-md border border-line bg-surface p-0 text-fg shadow-2xl backdrop:bg-black/50"
    >
      {env && <EditorBody key={env.id} env={env} />}
    </dialog>
  );
}

function EditorBody({ env }: { env: Environment }) {
  const [name, setName] = useState(env.name);
  const [rows, setRows] = useState<Variable[]>(env.variables);
  const [ghostId, setGhostId] = useState(newId);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const dirty = name !== env.name || JSON.stringify(rows) !== JSON.stringify(env.variables);

  const close = async () => {
    if (dirty) {
      const ok = await confirmDialog({
        title: "Discard changes?",
        message: `Your changes to "${env.name}" have not been saved.`,
        confirmLabel: "Discard",
        danger: true,
      });
      if (!ok) return;
    }
    useEnvironments.getState().edit(null);
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const onClose = () => void closeRef.current();
    document.addEventListener("rustman:close-environment", onClose);
    return () => document.removeEventListener("rustman:close-environment", onClose);
  }, []);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const kept = rows.filter((r) => r.key.trim() !== "" || r.value !== "");
      const saved = await useEnvironments.getState().save(env.id, name, kept);
      setRows(saved.variables);
      setName(saved.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const update = (id: string, patch: Partial<Variable>) => {
    if (id === ghostId) {
      setRows([...rows, { id: ghostId, key: "", value: "", enabled: true, secret: false, ...patch }]);
      setGhostId(newId());
    } else {
      setRows(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    }
  };

  const toggleReveal = (id: string) =>
    setRevealed((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const cell = "w-full bg-transparent px-2.5 py-2 text-[13.5px] outline-none placeholder:text-faint focus:bg-surface-2";

  return (
    <form
      className="flex h-full flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-3">
        <input
          aria-label="Environment name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="field min-w-0 flex-1 text-[14px] font-semibold"
        />
        <Button type="submit" variant="primary" disabled={!dirty || saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
        <IconButton label="Close" onClick={() => void close()}>
          <X size={16} />
        </IconButton>
      </div>
      <p className="shrink-0 px-4 pt-3 text-[12.5px] text-muted">
        Use variables as <code className="rounded bg-surface-2 px-1">{"{{name}}"}</code> in the URL, headers, auth and
        body. Secret values are masked and kept in your system's credential store, not in the Rustman database.
      </p>
      {error && <p className="shrink-0 px-4 pt-2 text-[12.5px] text-danger">{error}</p>}
      <div className="min-h-0 flex-1 overflow-auto p-4">
        <table className="w-full table-fixed border-collapse text-[13px]">
          <colgroup>
            <col className="w-8" />
            <col className="w-[34%]" />
            <col />
            <col className="w-[72px]" />
            <col className="w-8" />
          </colgroup>
          <thead>
            <tr className="text-left text-[12.5px] text-muted">
              <th className="border border-line" />
              <th className="border border-line px-2.5 py-1.5 font-semibold">Variable</th>
              <th className="border border-line px-2.5 py-1.5 font-semibold">Value</th>
              <th className="border border-line px-2.5 py-1.5 font-semibold">Secret</th>
              <th className="border border-line" />
            </tr>
          </thead>
          <tbody>
            {[...rows, { id: ghostId, key: "", value: "", enabled: true, secret: false }].map((row) => {
              const ghost = row.id === ghostId;
              const masked = row.secret && !revealed.has(row.id);
              return (
                <tr key={row.id} className={`group ${!ghost && !row.enabled ? "text-faint" : ""}`}>
                  <td className="border border-line text-center">
                    {!ghost && (
                      <input
                        type="checkbox"
                        aria-label="Enabled"
                        checked={row.enabled}
                        onChange={(e) => update(row.id, { enabled: e.target.checked })}
                        className="accent-[var(--accent)]"
                      />
                    )}
                  </td>
                  <td className="border border-line p-0">
                    <input
                      className={cell}
                      value={row.key}
                      placeholder="Add variable"
                      spellCheck={false}
                      aria-label="Variable name"
                      onChange={(e) => update(row.id, { key: e.target.value })}
                    />
                  </td>
                  <td className="border border-line p-0">
                    <div className="flex items-center">
                      <input
                        className={`${cell} ${masked ? "font-mono tracking-widest" : ""}`}
                        type={masked ? "password" : "text"}
                        autoComplete="off"
                        value={row.value}
                        placeholder={ghost ? "" : "Value"}
                        spellCheck={false}
                        aria-label="Variable value"
                        onChange={(e) => update(row.id, { value: e.target.value })}
                      />
                      {row.secret && !ghost && (
                        <IconButton
                          label={masked ? "Show value" : "Hide value"}
                          className="mr-1 h-6 w-6 shrink-0"
                          onClick={() => toggleReveal(row.id)}
                        >
                          {masked ? <Eye size={14} /> : <EyeOff size={14} />}
                        </IconButton>
                      )}
                    </div>
                  </td>
                  <td className="border border-line text-center">
                    {!ghost && (
                      <IconButton
                        label={row.secret ? "Secret: stored in the credential store" : "Mark as secret"}
                        active={row.secret}
                        className="h-6 w-6"
                        onClick={() => update(row.id, { secret: !row.secret })}
                      >
                        {row.secret ? <Lock size={14} /> : <LockOpen size={14} />}
                      </IconButton>
                    )}
                  </td>
                  <td className="border border-line text-center">
                    {!ghost && (
                      <button
                        type="button"
                        aria-label="Remove variable"
                        title="Remove variable"
                        onClick={() => setRows(rows.filter((r) => r.id !== row.id))}
                        className="inline-flex h-6 w-6 items-center justify-center rounded text-faint opacity-0 hover:text-danger group-hover:opacity-100 focus:opacity-100"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </form>
  );
}
