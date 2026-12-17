import type { ReactNode } from "react";
import { ListFilter } from "lucide-react";

/** Filter field at the top of a sidebar panel, with optional buttons beside it. */
export function PanelSearch({
  value,
  onChange,
  placeholder,
  actions,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1 px-3 pb-2">
      <label className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-line bg-surface px-2.5 focus-within:border-focus">
        <ListFilter size={15} className="shrink-0 text-muted" />
        <input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-faint"
        />
      </label>
      {actions}
    </div>
  );
}
