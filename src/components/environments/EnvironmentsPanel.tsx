import { useMemo, useState, type MouseEvent } from "react";
import { Check, Ellipsis, Layers, Plus } from "lucide-react";
import { useEnvironments, setActiveEnvironment } from "../../stores/environments";
import { useSettings } from "../../stores/settings";
import { useContextMenu, type MenuItem } from "../../stores/contextMenu";
import { confirmDialog, promptDialog, showError } from "../../stores/dialogs";
import type { Environment } from "../../types/collections";
import { IconButton } from "../ui/IconButton";
import { Button } from "../ui/Button";
import { PanelSearch } from "../sidebar/PanelSearch";
import { SectionHeader } from "../sidebar/Sidebar";

export async function newEnvironment(): Promise<void> {
  const name = await promptDialog({ title: "New environment", label: "Name", initial: "New Environment", confirmLabel: "Create" });
  if (name === null) return;
  try {
    const env = await useEnvironments.getState().create(name);
    useEnvironments.getState().edit(env.id);
  } catch (e) {
    void showError("Could not create the environment", e);
  }
}

async function deleteEnvironment(env: Environment) {
  const ok = await confirmDialog({
    title: "Delete environment?",
    message: `"${env.name}" and its ${env.variables.length} variable(s) will be deleted. This cannot be undone.`,
    confirmLabel: "Delete",
    danger: true,
  });
  if (!ok) return;
  try {
    await useEnvironments.getState().remove(env.id);
  } catch (e) {
    void showError("Could not delete the environment", e);
  }
}

async function renameEnvironment(env: Environment) {
  const name = await promptDialog({ title: "Rename environment", label: "Name", initial: env.name, confirmLabel: "Rename" });
  if (name === null || name === env.name) return;
  try {
    await useEnvironments.getState().save(env.id, name, env.variables);
  } catch (e) {
    void showError("Could not rename the environment", e);
  }
}

/** Sidebar list of environments; the active one is marked with a check. */
export function EnvironmentsPanel() {
  const list = useEnvironments((s) => s.list);
  const loaded = useEnvironments((s) => s.loaded);
  const editingId = useEnvironments((s) => s.editingId);
  const activeId = useSettings((s) => s.settings.activeEnvironmentId);
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const visible = useMemo(() => (q ? list.filter((e) => e.name.toLowerCase().includes(q)) : list), [list, q]);

  const menu = (e: MouseEvent, env: Environment) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const items: MenuItem[] = [
      { label: "Edit variables", onSelect: () => useEnvironments.getState().edit(env.id) },
      env.id === activeId
        ? { label: "Deactivate", onSelect: () => void setActiveEnvironment(null).catch((err) => showError("Could not change the environment", err)) }
        : { label: "Set as active", onSelect: () => void setActiveEnvironment(env.id).catch((err) => showError("Could not change the environment", err)) },
      { label: "Rename", onSelect: () => void renameEnvironment(env) },
      {
        label: "Duplicate",
        onSelect: () => void useEnvironments.getState().duplicate(env.id).catch((err) => showError("Could not duplicate the environment", err)),
      },
      { label: "Delete", danger: true, onSelect: () => void deleteEnvironment(env) },
    ];
    useContextMenu
      .getState()
      .show(e.type === "contextmenu" ? e.clientX : rect.left, e.type === "contextmenu" ? e.clientY : rect.bottom, items);
  };

  return (
    <div className="flex h-full flex-col">
      <PanelSearch
        value={query}
        onChange={setQuery}
        placeholder="Filter environments"
        actions={
          <IconButton label="New environment" className="h-8 w-8" onClick={() => void newEnvironment()}>
            <Plus size={17} />
          </IconButton>
        }
      />
      <SectionHeader>Environments</SectionHeader>
      {loaded && list.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 pb-16 text-center">
          <Layers size={28} />
          <p className="text-[13px] font-medium">No environments yet</p>
          <p className="text-[12px] leading-relaxed text-muted">
            Environments hold variables such as {"{{baseUrl}}"} that are filled in when a request is sent.
          </p>
          <Button className="mt-1" onClick={() => void newEnvironment()}>
            <Plus size={14} /> New environment
          </Button>
        </div>
      ) : (
        <ul className="min-h-0 flex-1 overflow-auto pb-4" aria-label="Environments">
          {visible.map((env) => (
            <li key={env.id}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => useEnvironments.getState().edit(env.id)}
                onKeyDown={(e) => e.key === "Enter" && useEnvironments.getState().edit(env.id)}
                onContextMenu={(e) => menu(e, env)}
                className={`group mx-2 flex h-8 cursor-pointer items-center gap-2 rounded-md pl-2 pr-1 ${
                  editingId === env.id ? "bg-surface-3" : "hover:bg-surface-2"
                }`}
              >
                <button
                  type="button"
                  title={env.id === activeId ? "Active environment (click to deactivate)" : "Set as active"}
                  aria-label={env.id === activeId ? `Deactivate ${env.name}` : `Activate ${env.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    void setActiveEnvironment(env.id === activeId ? null : env.id).catch((err) =>
                      showError("Could not change the environment", err),
                    );
                  }}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    env.id === activeId ? "border-dot bg-dot text-white" : "border-line-strong text-transparent hover:border-dot"
                  }`}
                >
                  <Check size={12} strokeWidth={3} />
                </button>
                <span className="min-w-0 flex-1 truncate text-[13.5px]">{env.name}</span>
                <span className="text-[11.5px] text-faint">{env.variables.length}</span>
                <IconButton
                  label={`More actions for ${env.name}`}
                  className="h-6 w-6 opacity-0 group-hover:opacity-100 focus:opacity-100"
                  onClick={(e) => menu(e, env)}
                >
                  <Ellipsis size={15} />
                </IconButton>
              </div>
            </li>
          ))}
          {q && visible.length === 0 && <li className="px-3 py-4 text-center text-[12px] text-muted">No matches</li>}
        </ul>
      )}
    </div>
  );
}
