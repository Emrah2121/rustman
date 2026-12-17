import type { ReactNode } from "react";

export interface TabItem<T extends string> {
  id: T;
  label: ReactNode;
  badge?: number;
}

interface Props<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
  right?: ReactNode;
}

/** Underlined text tabs used for request/response sections. */
export function Tabs<T extends string>({ items, value, onChange, className = "", right }: Props<T>) {
  return (
    <div className={`flex h-9 shrink-0 items-stretch gap-4 border-b border-line px-3 ${className}`} role="tablist">
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(item.id)}
            className={`relative -mb-px flex items-center gap-1.5 border-b-2 text-[13px] ${
              selected ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"
            }`}
          >
            {item.label}
            {item.badge ? <span className="text-[11px] text-[var(--m-get)]">({item.badge})</span> : null}
          </button>
        );
      })}
      {right ? <div className="ml-auto flex items-center gap-1">{right}</div> : null}
    </div>
  );
}
