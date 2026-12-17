import { ChevronRight, Save } from "lucide-react";
import type { RequestDraft } from "../../types/request";
import { useShallow } from "zustand/react/shallow";
import { useCollections } from "../../stores/collections";
import { saveTab } from "../../lib/collectionActions";
import { isDirty, tabLabel } from "../../lib/request";

/** Breadcrumb (collection › folders › request) and the Save button. */
export function RequestHeader({ request }: { request: RequestDraft }) {
  const path = useCollections(
    useShallow((s): string[] => {
    if (!request.savedId) return [];
    for (const t of s.trees) {
      const r = t.requests.find((x) => x.id === request.savedId);
      if (!r) continue;
      const folders = new Map(t.folders.map((f) => [f.id, f]));
      const parts: string[] = [];
      for (let id = r.folderId; id; id = folders.get(id)?.parentId ?? null) parts.unshift(folders.get(id)?.name ?? "");
      return [t.name, ...parts];
    }
    return [];
    }),
  );
  const dirty = isDirty(request);

  return (
    <div className="flex h-14 shrink-0 items-center gap-2 px-4">
      <span className="flex h-6 shrink-0 items-center rounded border border-line px-1 text-[9.5px] font-bold tracking-wide text-muted">
        HTTP
      </span>
      <nav className="flex min-w-0 items-center gap-1.5 text-[14px]" aria-label="Request location">
        {path.map((p, i) => (
          <span key={i} className="flex min-w-0 items-center gap-1.5 text-muted">
            <span className="truncate">{p}</span>
            <ChevronRight size={14} className="shrink-0" />
          </span>
        ))}
        <span className="truncate font-semibold text-fg">{request.savedId ? request.name : tabLabel(request)}</span>
      </nav>
      <button
        type="button"
        onClick={() => void saveTab(request.id)}
        title="Save (Ctrl+S)"
        className="ml-auto flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-line px-3 text-[13.5px] hover:bg-surface-2"
      >
        <Save size={15} />
        {dirty && request.savedId ? "Save changes" : "Save"}
      </button>
    </div>
  );
}
