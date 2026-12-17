import { memo } from "react";
import { ChevronDown, Plus, X } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useTabs } from "../../stores/tabs";
import { useEnvironments, setActiveEnvironment } from "../../stores/environments";
import { useSettings } from "../../stores/settings";
import { showError } from "../../stores/dialogs";
import { isDirty, tabLabel } from "../../lib/request";
import { closeRequestTab } from "../../lib/send";
import type { HttpMethod } from "../../types/request";

/** Open request tabs, plus the environment selector on the right. */
export function RequestTabsBar() {
  const tabs = useTabs(
    useShallow((s) => s.tabs.map((t) => `${t.id}\u0000${t.method}\u0000${tabLabel(t)}\u0000${isDirty(t) ? 1 : 0}`)),
  );
  const activeId = useTabs((s) => s.activeId);
  const newTab = useTabs((s) => s.newTab);

  return (
    <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface pl-2 pr-3">
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto py-1" role="tablist" aria-label="Open requests">
        {tabs.map((key) => {
          const [id, method, label, dirty] = key.split("\u0000");
          return (
            <Tab key={id} id={id} method={method as HttpMethod} label={label} dirty={dirty === "1"} active={id === activeId} />
          );
        })}
      </div>
      <button
        type="button"
        title="New request (Ctrl+T)"
        aria-label="New request"
        onClick={newTab}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg"
      >
        <Plus size={18} />
      </button>
      <EnvironmentSelect />
    </div>
  );
}

function EnvironmentSelect() {
  const list = useEnvironments((s) => s.list);
  const activeId = useSettings((s) => s.settings.activeEnvironmentId);
  const value = activeId && list.some((e) => e.id === activeId) ? activeId : "";

  return (
    <label className="relative ml-auto flex shrink-0 items-center" title="Active environment">
      <select
        aria-label="Active environment"
        value={value}
        onChange={(e) =>
          void setActiveEnvironment(e.target.value || null).catch((err) => showError("Could not change the environment", err))
        }
        className="h-8 max-w-56 cursor-pointer appearance-none truncate rounded-md bg-transparent pl-3 pr-8 text-[13.5px] text-fg outline-none hover:bg-surface-2"
      >
        <option value="">No Environment</option>
        {list.map((env) => (
          <option key={env.id} value={env.id}>
            {env.name}
          </option>
        ))}
      </select>
      <ChevronDown size={15} className="pointer-events-none absolute right-2 text-muted" />
    </label>
  );
}

const Tab = memo(function Tab({
  id,
  method,
  label,
  dirty,
  active,
}: {
  id: string;
  method: HttpMethod;
  label: string;
  dirty: boolean;
  active: boolean;
}) {
  const setActive = useTabs((s) => s.setActive);

  return (
    <div
      role="tab"
      aria-selected={active}
      tabIndex={0}
      title={label}
      onClick={() => setActive(id)}
      onAuxClick={(e) => e.button === 1 && void closeRequestTab(id)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setActive(id)}
      className={`group flex h-9 w-52 shrink-0 cursor-pointer items-center gap-2 rounded-md pl-3 pr-1 ${
        active ? "bg-surface-3 text-fg" : "text-muted hover:bg-surface-2 hover:text-fg"
      }`}
    >
      <span className={`method-${method} shrink-0 text-[10.5px] font-semibold`}>{method}</span>
      <span className="min-w-0 flex-1 truncate text-[13.5px]">{label}</span>
      <button
        type="button"
        aria-label={`Close ${label}`}
        title="Close (Ctrl+W)"
        onClick={(e) => {
          e.stopPropagation();
          void closeRequestTab(id);
        }}
        className={`group/close flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-surface-2 ${
          active || dirty ? "opacity-80" : "opacity-0 group-hover:opacity-80"
        }`}
      >
        {dirty ? (
          <>
            <span className="h-2 w-2 rounded-full bg-accent group-hover/close:hidden" aria-label="Unsaved changes" />
            <X size={14} className="hidden group-hover/close:block" />
          </>
        ) : (
          <X size={14} />
        )}
      </button>
    </div>
  );
});
