import { memo } from "react";
import { Plus, X } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useTabs } from "../../stores/tabs";
import { isDirty, tabLabel } from "../../lib/request";
import { closeRequestTab } from "../../lib/send";
import type { HttpMethod } from "../../types/request";

/** Horizontal list of open request tabs. Re-renders only when labels change. */
export function RequestTabsBar() {
  const tabs = useTabs(
    useShallow((s) => s.tabs.map((t) => `${t.id}\u0000${t.method}\u0000${tabLabel(t)}\u0000${isDirty(t) ? 1 : 0}`)),
  );
  const activeId = useTabs((s) => s.activeId);
  const newTab = useTabs((s) => s.newTab);

  return (
    <div className="flex h-9 shrink-0 items-stretch border-b border-line bg-surface" role="tablist" aria-label="Open requests">
      <div className="flex min-w-0 overflow-x-auto">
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
        className="flex w-9 shrink-0 items-center justify-center text-muted hover:bg-surface-3 hover:text-fg"
      >
        <Plus size={15} />
      </button>
    </div>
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
  const closeTab = closeRequestTab;

  return (
    <div
      role="tab"
      aria-selected={active}
      tabIndex={0}
      title={label}
      onClick={() => setActive(id)}
      onAuxClick={(e) => e.button === 1 && void closeTab(id)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setActive(id)}
      className={`group relative flex w-48 shrink-0 cursor-pointer items-center gap-2 border-r border-line pl-3 pr-1 ${
        active ? "bg-bg text-fg" : "text-muted hover:bg-surface-2"
      }`}
    >
      {active && <span className="absolute inset-x-0 top-0 h-0.5 bg-accent" />}
      <span className={`method-${method} shrink-0 font-mono text-[10px] font-semibold`}>{method}</span>
      <span className="min-w-0 flex-1 truncate text-[12px]">{label}</span>
      <button
        type="button"
        aria-label={`Close ${label}`}
        title="Close (Ctrl+W)"
        onClick={(e) => {
          e.stopPropagation();
          void closeTab(id);
        }}
        className={`group/close flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-surface-3 ${
          active || dirty ? "opacity-70" : "opacity-0 group-hover:opacity-70"
        }`}
      >
        {dirty ? (
          <>
            <span className="h-2 w-2 rounded-full bg-fg group-hover/close:hidden" aria-label="Unsaved changes" />
            <X size={13} className="hidden group-hover/close:block" />
          </>
        ) : (
          <X size={13} />
        )}
      </button>
    </div>
  );
});
