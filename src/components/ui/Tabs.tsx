import type { ReactNode } from "react";

export interface TabItem<T extends string> {
  id: T;
  label: ReactNode;
  /** Number shown after the label (e.g. header count). */
  count?: number;
  /** Green dot after the label: the section has content. */
  dot?: boolean;
}

interface Props<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
  right?: ReactNode;
}

/** Section tabs: the selected one gets a soft grey pill. */
export function Tabs<T extends string>({ items, value, onChange, className = "", right }: Props<T>) {
  return (
    <div className={`flex h-11 shrink-0 items-center gap-1 px-3 ${className}`} role="tablist">
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(item.id)}
            className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13.5px] ${
              selected ? "bg-surface-3 font-medium text-fg" : "text-muted hover:text-fg"
            }`}
          >
            {item.label}
            {item.count ? <span className="text-[12px] text-faint">{item.count}</span> : null}
            {item.dot ? <span className="h-1.5 w-1.5 rounded-full bg-dot" aria-label="has content" /> : null}
          </button>
        );
      })}
      {right ? <div className="ml-auto flex items-center gap-1">{right}</div> : null}
    </div>
  );
}
