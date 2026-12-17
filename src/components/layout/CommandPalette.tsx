import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Command as CommandIcon, FileText, Layers, PanelTop, Search } from "lucide-react";
import { usePalette } from "../../stores/palette";
import { paletteItems, type PaletteItem } from "../../lib/commands";
import { fuzzyRanges } from "../../lib/fuzzy";

const ICONS = {
  Command: CommandIcon,
  Environment: Layers,
  "Open tab": PanelTop,
  Request: FileText,
} as const;

/** Ctrl+Shift+P: search and run any command, switch environments, open tabs and saved requests. */
export function CommandPalette() {
  const open = usePalette((s) => s.open);
  if (!open) return null;
  return <Palette onClose={() => usePalette.getState().setOpen(false)} />;
}

function Palette({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const items = useMemo(() => paletteItems(query), [query]);

  useEffect(() => setIndex(0), [query]);
  useEffect(() => {
    input.current?.focus();
  }, []);
  // Keep the highlighted row visible while moving with the arrow keys.
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-index="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const run = (item: PaletteItem | undefined) => {
    if (!item) return;
    onClose();
    // Let the palette unmount first, so commands that open dialogs or move focus win.
    requestAnimationFrame(() => void item.run());
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center bg-black/30 pt-[12vh]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="flex h-fit max-h-[70vh] w-[640px] max-w-[92vw] flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-2xl"
      >
        <label className="flex shrink-0 items-center gap-2.5 border-b border-line px-4">
          <Search size={16} className="shrink-0 text-muted" />
          <input
            ref={input}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") setIndex((i) => (items.length ? (i + 1) % items.length : 0));
              else if (e.key === "ArrowUp") setIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
              else if (e.key === "PageDown") setIndex((i) => Math.min(i + 8, items.length - 1));
              else if (e.key === "PageUp") setIndex((i) => Math.max(i - 8, 0));
              else if (e.key === "Enter") run(items[index]);
              else if (e.key === "Escape") onClose();
              else return;
              e.preventDefault();
              e.stopPropagation();
            }}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={items[index] ? `palette-${index}` : undefined}
            placeholder="Type a command, an environment or a request name"
            spellCheck={false}
            className="h-12 min-w-0 flex-1 bg-transparent text-[14.5px] outline-none placeholder:text-faint"
          />
          <kbd className="rounded border border-line px-1.5 text-[11px] text-faint">Esc</kbd>
        </label>

        <div ref={list} id="palette-list" role="listbox" className="min-h-0 overflow-y-auto py-1.5">
          {items.length === 0 && <p className="px-4 py-6 text-center text-[13px] text-muted">Nothing matches "{query.trim()}"</p>}
          {items.map((item, i) => {
            const Icon = ICONS[item.group];
            return (
              <div
                key={item.id}
                id={`palette-${i}`}
                data-index={i}
                role="option"
                aria-selected={i === index}
                onMouseMove={() => i !== index && setIndex(i)}
                onClick={() => run(item)}
                className={`mx-1.5 flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 ${
                  i === index ? "bg-surface-2" : ""
                }`}
              >
                <Icon size={15} className="shrink-0 text-muted" />
                {item.method && (
                  <span className={`method-${item.method} w-12 shrink-0 text-[10.5px] font-semibold`}>{item.method}</span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px]">
                    <Highlight text={item.title} query={query} />
                  </span>
                  {item.detail && <span className="block truncate text-[11.5px] text-faint">{item.detail}</span>}
                </span>
                {item.current && <Check size={15} className="shrink-0 text-[var(--m-get)]" aria-label="Current" />}
                {item.keys && (
                  <kbd className="shrink-0 rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-muted">
                    {item.keys}
                  </kbd>
                )}
                <span className="w-16 shrink-0 text-right text-[11px] text-faint">{item.group}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Highlight({ text, query }: { text: string; query: string }) {
  const ranges = fuzzyRanges(query, text);
  if (!ranges.length) return <>{text}</>;
  const parts = [];
  let last = 0;
  for (const [a, b] of ranges) {
    if (a > last) parts.push(text.slice(last, a));
    parts.push(
      <mark key={a} className="bg-transparent font-semibold text-[var(--link)]">
        {text.slice(a, b)}
      </mark>,
    );
    last = b;
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
}
