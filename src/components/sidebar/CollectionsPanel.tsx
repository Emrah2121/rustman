import { memo, useMemo, useState, type DragEvent, type MouseEvent, type ReactNode } from "react";
import { ChevronRight, Ellipsis, Folder as FolderIcon, FolderOpen, FolderTree, Library, Plus } from "lucide-react";
import { useCollections } from "../../stores/collections";
import { useTabs } from "../../stores/tabs";
import { useContextMenu, type MenuItem } from "../../stores/contextMenu";
import * as actions from "../../lib/collectionActions";
import type { CollectionTree, Folder, RequestSummary } from "../../types/collections";
import { IconButton } from "../ui/IconButton";
import { Button } from "../ui/Button";
import { PanelSearch } from "./PanelSearch";

const DRAG_TYPE = "application/x-rustman-request";

const SHORT_METHOD: Record<string, string> = { DELETE: "DEL", OPTIONS: "OPT", PATCH: "PATCH" };

/** Collections tree: collections → folders → requests, with search and drag and drop. */
export function CollectionsPanel() {
  const trees = useCollections((s) => s.trees);
  const loaded = useCollections((s) => s.loaded);
  const error = useCollections((s) => s.error);
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const visible = useMemo(() => (q ? filterTrees(trees, q) : trees), [trees, q]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 shrink-0 items-center px-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Collections</span>
        <IconButton label="New collection" className="ml-auto" onClick={() => void actions.newCollection()}>
          <Plus size={15} />
        </IconButton>
      </div>
      <PanelSearch value={query} onChange={setQuery} placeholder="Search collections" />
      {error && <p className="px-3 py-2 text-[12px] text-danger">{error}</p>}
      {loaded && trees.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 pb-16 text-center">
          <FolderTree size={28} />
          <p className="text-[13px] font-medium">No collections yet</p>
          <p className="text-[12px] leading-relaxed text-muted">
            Collections group saved requests into folders. Create one, or save a request with Ctrl+S.
          </p>
          <Button className="mt-1" onClick={() => void actions.newCollection()}>
            <Plus size={14} /> New collection
          </Button>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto pb-4" role="tree" aria-label="Collections">
          {visible.map((tree) => (
            <CollectionNode key={tree.id} tree={tree} forceOpen={q !== ""} />
          ))}
          {q && visible.length === 0 && <p className="px-3 py-4 text-center text-[12px] text-muted">No matches</p>}
        </div>
      )}
    </div>
  );
}

/** Keeps requests matching the query plus the folders that lead to them. */
export function filterTrees(trees: CollectionTree[], q: string): CollectionTree[] {
  const out: CollectionTree[] = [];
  for (const t of trees) {
    const nameHit = t.name.toLowerCase().includes(q);
    const requests = t.requests.filter((r) => r.name.toLowerCase().includes(q) || r.url.toLowerCase().includes(q));
    const keep = new Set<string>();
    const byId = new Map(t.folders.map((f) => [f.id, f]));
    const addChain = (id: string | null) => {
      while (id && !keep.has(id)) {
        keep.add(id);
        id = byId.get(id)?.parentId ?? null;
      }
    };
    for (const r of requests) addChain(r.folderId);
    for (const f of t.folders) if (f.name.toLowerCase().includes(q)) addChain(f.id);
    if (nameHit || requests.length || keep.size) {
      out.push(
        nameHit && !requests.length && !keep.size
          ? t
          : { ...t, requests, folders: t.folders.filter((f) => keep.has(f.id)) },
      );
    }
  }
  return out;
}

function openMenu(e: MouseEvent, items: MenuItem[]) {
  e.preventDefault();
  e.stopPropagation();
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const x = e.type === "contextmenu" ? e.clientX : rect.left;
  const y = e.type === "contextmenu" ? e.clientY : rect.bottom;
  useContextMenu.getState().show(x, y, items);
}

function useDropTarget(collectionId: string, folderId: string | null) {
  const [over, setOver] = useState(false);
  return {
    over,
    handlers: {
      onDragOver: (e: DragEvent) => {
        if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setOver(true);
      },
      onDragLeave: () => setOver(false),
      onDrop: (e: DragEvent) => {
        setOver(false);
        const id = e.dataTransfer.getData(DRAG_TYPE);
        if (!id) return;
        e.preventDefault();
        e.stopPropagation();
        void actions.moveRequest(id, collectionId, folderId);
      },
    },
  };
}

function CollectionNode({ tree, forceOpen }: { tree: CollectionTree; forceOpen: boolean }) {
  const open = useCollections((s) => !!s.expanded[tree.id]) || forceOpen;
  const toggle = useCollections((s) => s.toggle);
  const drop = useDropTarget(tree.id, null);
  const menu: MenuItem[] = [
    { label: "Add request", onSelect: () => void actions.newRequestIn(tree.id, null) },
    { label: "Add folder", onSelect: () => void actions.newFolder(tree.id, null) },
    { label: "Rename", onSelect: () => void actions.renameCollection(tree) },
    { label: "Delete", danger: true, onSelect: () => void actions.deleteCollection(tree) },
  ];

  return (
    <div role="treeitem" aria-expanded={open} aria-selected={false}>
      <Row
        depth={0}
        dropOver={drop.over}
        onClick={() => toggle(tree.id)}
        onContextMenu={(e) => openMenu(e, menu)}
        menu={menu}
        {...drop.handlers}
      >
        <Chevron open={open} />
        <Library size={14} className="shrink-0 text-muted" />
        <span className="truncate font-medium">{tree.name}</span>
      </Row>
      {open && <Children tree={tree} parentId={null} depth={1} forceOpen={forceOpen} />}
    </div>
  );
}

function Children({
  tree,
  parentId,
  depth,
  forceOpen,
}: {
  tree: CollectionTree;
  parentId: string | null;
  depth: number;
  forceOpen: boolean;
}) {
  const folders = tree.folders.filter((f) => f.parentId === parentId);
  const requests = tree.requests.filter((r) => r.folderId === parentId);
  if (!folders.length && !requests.length) {
    return (
      <div className="py-1 text-[12px] text-faint" style={{ paddingLeft: 12 + depth * 14 + 18 }}>
        {parentId ? "Empty folder" : "Empty collection"}
      </div>
    );
  }
  return (
    <div role="group">
      {folders.map((f) => (
        <FolderNode key={f.id} tree={tree} folder={f} depth={depth} forceOpen={forceOpen} />
      ))}
      {requests.map((r) => (
        <RequestNode key={r.id} request={r} depth={depth} />
      ))}
    </div>
  );
}

function FolderNode({
  tree,
  folder,
  depth,
  forceOpen,
}: {
  tree: CollectionTree;
  folder: Folder;
  depth: number;
  forceOpen: boolean;
}) {
  const open = useCollections((s) => !!s.expanded[folder.id]) || forceOpen;
  const toggle = useCollections((s) => s.toggle);
  const drop = useDropTarget(tree.id, folder.id);
  const menu: MenuItem[] = [
    { label: "Add request", onSelect: () => void actions.newRequestIn(tree.id, folder.id) },
    { label: "Add folder", onSelect: () => void actions.newFolder(tree.id, folder.id) },
    { label: "Rename", onSelect: () => void actions.renameFolder(folder) },
    { label: "Delete", danger: true, onSelect: () => void actions.deleteFolder(folder) },
  ];
  return (
    <div role="treeitem" aria-expanded={open} aria-selected={false}>
      <Row
        depth={depth}
        dropOver={drop.over}
        onClick={() => toggle(folder.id)}
        onContextMenu={(e) => openMenu(e, menu)}
        menu={menu}
        {...drop.handlers}
      >
        <Chevron open={open} />
        {open ? (
          <FolderOpen size={14} className="shrink-0 text-muted" />
        ) : (
          <FolderIcon size={14} className="shrink-0 text-muted" />
        )}
        <span className="truncate">{folder.name}</span>
      </Row>
      {open && <Children tree={tree} parentId={folder.id} depth={depth + 1} forceOpen={forceOpen} />}
    </div>
  );
}

const RequestNode = memo(function RequestNode({ request, depth }: { request: RequestSummary; depth: number }) {
  const active = useTabs((s) => s.tabs.find((t) => t.id === s.activeId)?.savedId === request.id);
  const menu: MenuItem[] = [
    { label: "Open", onSelect: () => void actions.openSavedRequest(request.id) },
    { label: "Rename", onSelect: () => void actions.renameRequest(request) },
    { label: "Duplicate", onSelect: () => void actions.duplicateRequest(request) },
    { label: "Delete", danger: true, onSelect: () => void actions.deleteRequest(request) },
  ];
  return (
    <div role="treeitem" aria-selected={active}>
      <Row
        depth={depth}
        active={active}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData(DRAG_TYPE, request.id);
          e.dataTransfer.effectAllowed = "move";
        }}
        onClick={() => void actions.openSavedRequest(request.id)}
        onContextMenu={(e) => openMenu(e, menu)}
        menu={menu}
        title={request.url || request.name}
      >
        <span className="w-[18px]" />
        <span className={`method-${request.method} w-9 shrink-0 text-right font-mono text-[9.5px] font-bold`}>
          {SHORT_METHOD[request.method] ?? request.method}
        </span>
        <span className="truncate">{request.name}</span>
      </Row>
    </div>
  );
});

function Chevron({ open }: { open: boolean }) {
  return <ChevronRight size={13} className={`w-[18px] shrink-0 text-faint transition-transform ${open ? "rotate-90" : ""}`} />;
}

interface RowProps {
  depth: number;
  active?: boolean;
  dropOver?: boolean;
  menu: MenuItem[];
  children: ReactNode;
  title?: string;
  draggable?: boolean;
  onClick: () => void;
  onContextMenu: (e: MouseEvent) => void;
  onDragStart?: (e: DragEvent) => void;
  onDragOver?: (e: DragEvent) => void;
  onDragLeave?: () => void;
  onDrop?: (e: DragEvent) => void;
}

function Row({ depth, active, dropOver, menu, children, ...rest }: RowProps) {
  return (
    <div
      {...rest}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          rest.onClick();
        }
      }}
      style={{ paddingLeft: 6 + depth * 14 }}
      className={`group flex h-7 items-center gap-1 pr-1 text-[12.5px] select-none ${
        active ? "bg-surface-3 text-fg" : "text-fg/90 hover:bg-surface-2"
      } ${dropOver ? "outline outline-1 -outline-offset-1 outline-focus bg-surface-2" : ""}`}
    >
      {children}
      <button
        type="button"
        aria-label="More actions"
        title="More actions"
        onClick={(e) => openMenu(e, menu)}
        className="ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted opacity-0 hover:bg-surface-3 hover:text-fg group-hover:opacity-100 focus:opacity-100"
      >
        <Ellipsis size={14} />
      </button>
    </div>
  );
}
