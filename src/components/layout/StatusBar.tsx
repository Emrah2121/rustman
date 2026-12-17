import { Columns2, Keyboard, PanelLeft, Rows2 } from "lucide-react";
import { shortcutsDialog } from "../../stores/dialogs";
import { useLayout } from "../../stores/layout";

export function StatusBar() {
  const responseLayout = useLayout((s) => s.responseLayout);
  const toggleLayout = useLayout((s) => s.toggleResponseLayout);
  const sidebarOpen = useLayout((s) => s.sidebarOpen);
  const toggleSidebar = useLayout((s) => s.toggleSidebar);

  return (
    <footer className="flex h-8 shrink-0 items-center gap-2 border-t border-line bg-surface px-2 text-[12.5px] text-muted">
      <button
        type="button"
        onClick={toggleSidebar}
        title={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
        aria-label={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
        className="flex h-6 w-6 items-center justify-center rounded hover:bg-surface-3 hover:text-fg"
      >
        <PanelLeft size={15} />
      </button>
      <span className="flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-dot" />
        Local · offline-ready
      </span>
      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          onClick={() => void shortcutsDialog()}
          title="Keyboard shortcuts (Ctrl+/)"
          aria-label="Keyboard shortcuts"
          className="flex h-6 w-6 items-center justify-center rounded hover:bg-surface-3 hover:text-fg"
        >
          <Keyboard size={15} />
        </button>
        <button
          type="button"
          onClick={toggleLayout}
          title={responseLayout === "stacked" ? "Show response beside request" : "Show response below request"}
          className="flex h-6 items-center gap-1.5 rounded px-2 hover:bg-surface-3 hover:text-fg"
        >
          {responseLayout === "stacked" ? <Columns2 size={14} /> : <Rows2 size={14} />}
          {responseLayout === "stacked" ? "Side by side" : "Stacked"}
        </button>
      </div>
    </footer>
  );
}
