import { useEffect, useMemo, useState } from "react";
import { History, Trash2, X } from "lucide-react";
import { useHistory } from "../../stores/history";
import { useSettings } from "../../stores/settings";
import { confirmDialog, showError } from "../../stores/dialogs";
import { openHistoryEntry } from "../../lib/collectionActions";
import { formatDuration, statusColor } from "../../lib/format";
import type { HistoryEntry } from "../../types/collections";
import { IconButton } from "../ui/IconButton";
import { Button } from "../ui/Button";
import { PanelSearch } from "./PanelSearch";

const ERROR_LABELS: Record<string, string> = {
  timeout: "Timeout",
  connection: "No connection",
  tls: "TLS error",
  invalid_input: "Invalid",
};

function dayLabel(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((startOf(today) - startOf(d)) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

export function HistoryPanel() {
  const { entries, loaded, hasMore, error, load, loadMore, remove, clear } = useHistory();
  const enabled = useSettings((s) => s.settings.historyEnabled);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? entries.filter((e) => e.url.toLowerCase().includes(q) || e.method.toLowerCase() === q) : entries;
    const map = new Map<string, HistoryEntry[]>();
    for (const e of list) {
      const key = dayLabel(e.createdAt);
      map.set(key, [...(map.get(key) ?? []), e]);
    }
    return [...map.entries()];
  }, [entries, query]);

  const onClear = async () => {
    const ok = await confirmDialog({
      title: "Clear history?",
      message: "All history entries will be deleted permanently.",
      confirmLabel: "Clear",
      danger: true,
    });
    if (ok) await clear().catch((e) => showError("Could not clear history", e));
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 shrink-0 items-center px-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">History</span>
        <IconButton label="Clear history" className="ml-auto" disabled={!entries.length} onClick={onClear}>
          <Trash2 size={14} />
        </IconButton>
      </div>
      <PanelSearch value={query} onChange={setQuery} placeholder="Search history" />
      {!enabled && (
        <p className="mx-2 mb-2 rounded border border-line bg-surface-2 px-2 py-1.5 text-[11.5px] text-muted">
          History is turned off in Settings. New requests are not recorded.
        </p>
      )}
      {error && <p className="px-3 py-2 text-[12px] text-danger">{error}</p>}
      {loaded && entries.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 pb-16 text-center">
          <History size={28} />
          <p className="text-[13px] font-medium">No history</p>
          <p className="text-[12px] leading-relaxed text-muted">Requests you send will be listed here, newest first.</p>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto pb-4">
          {groups.map(([day, items]) => (
            <section key={day}>
              <h3 className="sticky top-0 bg-surface px-3 py-1 text-[11px] font-medium text-faint">{day}</h3>
              {items.map((e) => (
                <HistoryRow key={e.id} entry={e} onRemove={() => remove(e.id).catch((err) => showError("Could not delete", err))} />
              ))}
            </section>
          ))}
          {hasMore && !query && (
            <div className="p-2 text-center">
              <Button onClick={() => void loadMore()}>Load more</Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function HistoryRow({ entry, onRemove }: { entry: HistoryEntry; onRemove: () => void }) {
  const time = new Date(entry.createdAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  return (
    <div
      role="button"
      tabIndex={0}
      title={`${entry.method} ${entry.url}\n${new Date(entry.createdAt).toLocaleString()}`}
      onClick={() => void openHistoryEntry(entry.id)}
      onKeyDown={(e) => e.key === "Enter" && void openHistoryEntry(entry.id)}
      className="group flex items-center gap-2 px-3 py-1 hover:bg-surface-2"
    >
      <span className={`method-${entry.method} w-11 shrink-0 font-mono text-[9.5px] font-bold`}>{entry.method}</span>
      <div className="min-w-0 flex-1">
        <div className="truncate font-mono text-[11.5px]">{entry.url.replace(/^https?:\/\//, "")}</div>
        <div className="flex gap-2 text-[10.5px] text-faint">
          {entry.status !== null ? (
            <span style={{ color: statusColor(entry.status) }}>{entry.status}</span>
          ) : (
            <span className="text-danger">{ERROR_LABELS[entry.error ?? ""] ?? "Failed"}</span>
          )}
          {entry.durationMs !== null && <span>{formatDuration(entry.durationMs)}</span>}
          <span>{time}</span>
        </div>
      </div>
      <button
        type="button"
        aria-label="Delete history entry"
        title="Delete"
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted opacity-0 hover:bg-surface-3 hover:text-fg group-hover:opacity-100 focus:opacity-100"
      >
        <X size={13} />
      </button>
    </div>
  );
}
