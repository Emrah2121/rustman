import { Columns2, Rows2 } from "lucide-react";
import { useLayout } from "../../stores/layout";

export function StatusBar() {
  const responseLayout = useLayout((s) => s.responseLayout);
  const toggle = useLayout((s) => s.toggleResponseLayout);

  return (
    <footer className="flex h-6 shrink-0 items-center gap-3 border-t border-line bg-surface px-3 text-[11px] text-muted">
      <span className="flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--m-get)]" />
        Local · offline-ready
      </span>
      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          onClick={toggle}
          title={responseLayout === "stacked" ? "Show response beside request" : "Show response below request"}
          className="flex h-5 items-center gap-1 rounded px-1.5 hover:bg-surface-3 hover:text-fg"
        >
          {responseLayout === "stacked" ? <Columns2 size={12} /> : <Rows2 size={12} />}
          {responseLayout === "stacked" ? "Side by side" : "Stacked"}
        </button>
      </div>
    </footer>
  );
}
