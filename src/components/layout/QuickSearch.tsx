import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { useCollections } from "../../stores/collections";
import { openSavedRequest } from "../../lib/collectionActions";

export const QUICK_SEARCH_ID = "quick-search";
const MAX_RESULTS = 12;

interface Result {
  id: string;
  name: string;
  method: string;
  url: string;
  path: string;
}

/** Top bar search: finds saved requests by name or URL across all collections. */
export function QuickSearch() {
  const trees = useCollections((s) => s.trees);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  const results = useMemo<Result[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const out: Result[] = [];
    for (const t of trees) {
      const folders = new Map(t.folders.map((f) => [f.id, f]));
      for (const r of t.requests) {
        if (!r.name.toLowerCase().includes(q) && !r.url.toLowerCase().includes(q)) continue;
        const parts: string[] = [];
        for (let id = r.folderId; id; id = folders.get(id)?.parentId ?? null) parts.unshift(folders.get(id)?.name ?? "");
        out.push({ id: r.id, name: r.name, method: r.method, url: r.url, path: [t.name, ...parts].join(" / ") });
        if (out.length >= MAX_RESULTS) return out;
      }
    }
    return out;
  }, [trees, query]);

  useEffect(() => setIndex(0), [query]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);

  const choose = (r: Result | undefined) => {
    if (!r) return;
    void openSavedRequest(r.id);
    setQuery("");
    setOpen(false);
    (document.activeElement as HTMLElement | null)?.blur();
  };

  return (
    <div ref={box} className="relative w-full max-w-[400px]">
      <label className="flex h-8 items-center gap-2 rounded-md border border-line bg-surface-2 px-3 text-muted focus-within:border-focus focus-within:bg-surface">
        <Search size={15} className="shrink-0" />
        <input
          id={QUICK_SEARCH_ID}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") setIndex((i) => Math.min(i + 1, results.length - 1));
            else if (e.key === "ArrowUp") setIndex((i) => Math.max(i - 1, 0));
            else if (e.key === "Enter") choose(results[index]);
            else if (e.key === "Escape") {
              setOpen(false);
              e.currentTarget.blur();
            } else return;
            e.preventDefault();
          }}
          placeholder="Search requests"
          aria-label="Search saved requests"
          title="Search saved requests (Ctrl+K)"
          className="min-w-0 flex-1 bg-transparent text-fg outline-none placeholder:text-muted"
        />
        <kbd className="hidden rounded border border-line px-1 text-[10.5px] text-faint sm:block">Ctrl K</kbd>
      </label>
      {open && query.trim() && (
        <div className="absolute inset-x-0 top-9 z-40 overflow-hidden rounded-md border border-line bg-surface py-1 shadow-xl" role="listbox">
          {results.length === 0 ? (
            <p className="px-3 py-2 text-[12.5px] text-muted">No saved requests match "{query.trim()}"</p>
          ) : (
            results.map((r, i) => (
              <button
                key={r.id}
                type="button"
                role="option"
                aria-selected={i === index}
                onMouseEnter={() => setIndex(i)}
                onClick={() => choose(r)}
                className={`flex w-full items-center gap-2 px-3 py-1.5 text-left ${i === index ? "bg-surface-2" : ""}`}
              >
                <span className={`method-${r.method} w-12 shrink-0 text-[10.5px] font-semibold`}>{r.method}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px]">{r.name}</span>
                  <span className="block truncate text-[11px] text-faint">{r.path}</span>
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
