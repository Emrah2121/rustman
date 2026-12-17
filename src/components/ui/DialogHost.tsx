import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useDialogs, type DialogRequest } from "../../stores/dialogs";
import { useCollections } from "../../stores/collections";
import { useTabs } from "../../stores/tabs";
import { ipc, toIpcError } from "../../lib/ipc";
import { saveTabAs } from "../../lib/collectionActions";
// The importers (Postman, OpenAPI, YAML) load only when the Import window opens.
const ImportPanel = lazy(() => import("../import/ImportPanel"));
import { SHORTCUTS } from "../../lib/shortcuts";
import { tabLabel } from "../../lib/request";
import { Button } from "./Button";

/** Renders the current confirm / prompt / save dialog from the dialogs store. */
export function DialogHost() {
  const current = useDialogs((s) => s.current);
  const close = useDialogs((s) => s.close);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (current && !d.open) d.showModal();
    if (!current && d.open) d.close();
  }, [current]);

  const finish = (dialog: DialogRequest, result: unknown) => {
    close();
    (dialog.resolve as (v: unknown) => void)(result);
  };
  // Esc / backdrop: resolve with the "cancel" value.
  const cancel = () => current && finish(current, current.kind === "prompt" ? null : false);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
      onClick={(e) => e.target === ref.current && cancel()}
      className={`m-auto ${current?.kind === "import" ? "w-[880px]" : current?.kind === "code" || current?.kind === "shortcuts" ? "w-[640px]" : "w-[440px]"} max-w-[90vw] rounded-md border border-line bg-surface p-0 text-fg shadow-2xl backdrop:bg-black/50`}
    >
      {current?.kind === "confirm" && (
        <Frame title={current.title}>
          <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-muted select-text">{current.message}</p>
          <Actions>
            {current.cancelLabel && <Button onClick={() => finish(current, false)}>{current.cancelLabel}</Button>}
            <Button
              variant="primary"
              autoFocus
              className={current.danger ? "!bg-danger !text-white" : ""}
              onClick={() => finish(current, true)}
            >
              {current.confirmLabel}
            </Button>
          </Actions>
        </Frame>
      )}
      {current?.kind === "prompt" && (
        <PromptBody key={current.title + current.initial} dialog={current} onDone={(v) => finish(current, v)} />
      )}
      {current?.kind === "save" && (
        <SaveBody key={current.tabId} tabId={current.tabId} onDone={(v) => finish(current, v)} />
      )}
      {current?.kind === "import" && (
        <Suspense fallback={<p className="p-6 text-[13px] text-muted">Loading…</p>}>
          <ImportPanel onClose={() => finish(current, true)} />
        </Suspense>
      )}
      {current?.kind === "shortcuts" && <ShortcutsBody onDone={() => finish(current, true)} />}
      {current?.kind === "code" && (
        <CodeBody key={current.code} title={current.title} code={current.code} onDone={() => finish(current, true)} />
      )}
    </dialog>
  );
}

function Frame({ title, children, onSubmit }: { title: string; children: ReactNode; onSubmit?: (e: FormEvent) => void }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.(e);
      }}
    >
      <h2 className="border-b border-line px-4 py-3 text-[14px] font-semibold">{title}</h2>
      <div className="space-y-3 p-4">{children}</div>
    </form>
  );
}

function Actions({ children }: { children: ReactNode }) {
  return <div className="flex justify-end gap-2 pt-2">{children}</div>;
}

function PromptBody({
  dialog,
  onDone,
}: {
  dialog: Extract<DialogRequest, { kind: "prompt" }>;
  onDone: (value: string | null) => void;
}) {
  const [value, setValue] = useState(dialog.initial);
  return (
    <Frame title={dialog.title} onSubmit={() => value.trim() && onDone(value.trim())}>
      <label className="block text-[12px] text-muted">
        {dialog.label}
        <input
          autoFocus
          value={value}
          maxLength={200}
          onChange={(e) => setValue(e.target.value)}
          onFocus={(e) => e.target.select()}
          className="field mt-1 block w-full"
        />
      </label>
      <Actions>
        <Button onClick={() => onDone(null)}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!value.trim()}>
          {dialog.confirmLabel}
        </Button>
      </Actions>
    </Frame>
  );
}

function ShortcutsBody({ onDone }: { onDone: () => void }) {
  return (
    <Frame title="Keyboard shortcuts" onSubmit={onDone}>
      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {SHORTCUTS.map((g) => (
          <section key={g.group}>
            <h3 className="mb-1.5 text-[12px] font-semibold tracking-wide text-muted uppercase">{g.group}</h3>
            <dl className="space-y-1">
              {g.items.map((s) => (
                <div key={s.keys} className="flex items-center justify-between gap-3 text-[13px]">
                  <dt>{s.label}</dt>
                  <dd>
                    <kbd className="rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[11.5px] whitespace-nowrap">
                      {s.keys}
                    </kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <Actions>
        <Button type="submit" variant="primary" autoFocus>
          Close
        </Button>
      </Actions>
    </Frame>
  );
}

function CodeBody({ title, code, onDone }: { title: string; code: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable: the text can still be selected */
    }
  };
  return (
    <Frame title={title} onSubmit={onDone}>
      <pre className="max-h-[50vh] overflow-auto rounded-md border border-line bg-surface-2 p-3 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap break-all select-text">
        {code}
      </pre>
      <p className="text-[12px] text-muted">Variables stay as {"{{name}}"}. Credentials in the request are included.</p>
      <Actions>
        <Button onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</Button>
        <Button type="submit" variant="primary" autoFocus>
          Done
        </Button>
      </Actions>
    </Frame>
  );
}

const NEW_COLLECTION = "__new__";

function SaveBody({ tabId, onDone }: { tabId: string; onDone: (saved: boolean) => void }) {
  const tab = useTabs((s) => s.tabs.find((t) => t.id === tabId));
  const trees = useCollections((s) => s.trees);
  const [name, setName] = useState(() => (tab ? tabLabel(tab) : "New request"));
  const [collectionId, setCollectionId] = useState(trees[0]?.id ?? NEW_COLLECTION);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [folderId, setFolderId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Folder options as indented paths of the chosen collection.
  const folderOptions = useMemo(() => {
    const tree = trees.find((t) => t.id === collectionId);
    if (!tree) return [];
    const out: { id: string; label: string }[] = [];
    const walk = (parent: string | null, depth: number) => {
      for (const f of tree.folders.filter((f) => f.parentId === parent)) {
        out.push({ id: f.id, label: `${"\u2003".repeat(depth)}${f.name}` });
        walk(f.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  }, [trees, collectionId]);

  const submit = async () => {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      let target = collectionId;
      if (target === NEW_COLLECTION) {
        if (!newCollectionName.trim()) throw new Error("Enter a name for the new collection.");
        target = (await ipc.createCollection(newCollectionName.trim())).id;
      }
      await saveTabAs(tabId, { collectionId: target, folderId: folderId || null, name: name.trim() });
      onDone(true);
    } catch (e) {
      setError(toIpcError(e).message);
      setBusy(false);
    }
  };

  return (
    <Frame title="Save request" onSubmit={submit}>
      <label className="block text-[12px] text-muted">
        Request name
        <input autoFocus value={name} maxLength={200} onChange={(e) => setName(e.target.value)} className="field mt-1 block w-full" />
      </label>
      <label className="block text-[12px] text-muted">
        Collection
        <select
          value={collectionId}
          onChange={(e) => {
            setCollectionId(e.target.value);
            setFolderId("");
          }}
          className="field mt-1 block w-full"
        >
          {trees.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
          <option value={NEW_COLLECTION}>+ New collection…</option>
        </select>
      </label>
      {collectionId === NEW_COLLECTION ? (
        <label className="block text-[12px] text-muted">
          New collection name
          <input
            value={newCollectionName}
            maxLength={200}
            onChange={(e) => setNewCollectionName(e.target.value)}
            className="field mt-1 block w-full"
          />
        </label>
      ) : (
        folderOptions.length > 0 && (
          <label className="block text-[12px] text-muted">
            Folder
            <select value={folderId} onChange={(e) => setFolderId(e.target.value)} className="field mt-1 block w-full">
              <option value="">(collection root)</option>
              {folderOptions.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
        )
      )}
      {error && <p className="text-[12px] text-danger">{error}</p>}
      <Actions>
        <Button onClick={() => onDone(false)}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={busy || !name.trim()}>
          Save
        </Button>
      </Actions>
    </Frame>
  );
}
