import type { ComponentType } from "react";
import { Boxes, FileInput, FileOutput, FolderTree, History, Layers, Search } from "lucide-react";
import { useLayout, type SidebarSection } from "../../stores/layout";
import { IconButton } from "../ui/IconButton";

interface SectionDef {
  id: SidebarSection;
  label: string;
  icon: ComponentType<{ size?: number }>;
  emptyTitle: string;
  emptyText: string;
}

const SECTIONS: SectionDef[] = [
  {
    id: "collections",
    label: "Collections",
    icon: FolderTree,
    emptyTitle: "No collections yet",
    emptyText: "Collections group saved requests into folders. Saving requests is not available in this build yet.",
  },
  {
    id: "history",
    label: "History",
    icon: History,
    emptyTitle: "No history",
    emptyText: "Requests you send will be listed here, newest first.",
  },
  {
    id: "environments",
    label: "Environments",
    icon: Layers,
    emptyTitle: "No environments",
    emptyText: "Environments hold variables such as {{BASE_URL}} that are resolved before a request is sent.",
  },
  {
    id: "apis",
    label: "APIs",
    icon: Boxes,
    emptyTitle: "No API definitions",
    emptyText: "API definitions will let you browse and generate requests from a specification.",
  },
];

/** Icon rail on the far left. */
export function SidebarRail() {
  const section = useLayout((s) => s.sidebarSection);
  const open = useLayout((s) => s.sidebarOpen);
  const select = useLayout((s) => s.selectSection);

  return (
    <nav className="flex w-11 shrink-0 flex-col items-center gap-1 border-r border-line bg-surface py-2" aria-label="Sidebar">
      {SECTIONS.map(({ id, label, icon: Icon }) => (
        <IconButton key={id} label={label} active={open && section === id} onClick={() => select(id)} className="h-8 w-8">
          <Icon size={17} />
        </IconButton>
      ))}
      <div className="mt-auto flex flex-col items-center gap-1">
        <IconButton label="Import (not available yet)" disabled className="h-8 w-8">
          <FileInput size={17} />
        </IconButton>
        <IconButton label="Export (not available yet)" disabled className="h-8 w-8">
          <FileOutput size={17} />
        </IconButton>
      </div>
    </nav>
  );
}

/** Resizable panel showing the selected sidebar section. */
export function SidebarPanel() {
  const sectionId = useLayout((s) => s.sidebarSection);
  const section = SECTIONS.find((s) => s.id === sectionId) ?? SECTIONS[0];
  const Icon = section.icon;

  return (
    <aside className="flex h-full flex-col bg-surface" aria-label={section.label}>
      <div className="flex h-9 shrink-0 items-center px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">
        {section.label}
      </div>
      <div className="px-2 pb-2">
        <label className="flex h-7 items-center gap-1.5 rounded border border-line bg-bg px-2 focus-within:border-focus">
          <Search size={13} className="shrink-0 text-faint" />
          <input
            type="search"
            placeholder={`Search ${section.label.toLowerCase()}`}
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-faint"
          />
        </label>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 pb-16 text-center">
        <Icon size={28} />
        <p className="text-[13px] font-medium text-fg">{section.emptyTitle}</p>
        <p className="text-[12px] leading-relaxed text-muted">{section.emptyText}</p>
      </div>
    </aside>
  );
}
