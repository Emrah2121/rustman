import type { ComponentType } from "react";
import { useState } from "react";
import { Box, Boxes, History, Import, Layers } from "lucide-react";
import { importDialog } from "../../stores/dialogs";
import { useLayout, type SidebarSection } from "../../stores/layout";
import { CollectionsPanel } from "./CollectionsPanel";
import { HistoryPanel } from "./HistoryPanel";
import { PanelSearch } from "./PanelSearch";
import { EnvironmentsPanel } from "../environments/EnvironmentsPanel";

interface SectionDef {
  id: SidebarSection;
  label: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
  emptyTitle: string;
  emptyText: string;
}

const SECTIONS: SectionDef[] = [
  { id: "collections", label: "Collections", icon: Box, emptyTitle: "", emptyText: "" },
  { id: "environments", label: "Environments", icon: Layers, emptyTitle: "", emptyText: "" },
  { id: "history", label: "History", icon: History, emptyTitle: "", emptyText: "" },
  {
    id: "apis",
    label: "APIs",
    icon: Boxes,
    emptyTitle: "No API definitions",
    emptyText: "Import an OpenAPI or Swagger spec to turn it into a collection of ready-to-send requests.",
  },
];

/** Sidebar: section switcher on top, then the selected section's panel. */
export function SidebarPanel() {
  const sectionId = useLayout((s) => s.sidebarSection);
  const select = useLayout((s) => s.selectSection);

  return (
    <aside className="flex h-full flex-col border-r border-line bg-surface" aria-label="Sidebar">
      <nav className="flex h-12 shrink-0 items-center justify-center gap-1" aria-label="Sidebar sections" role="tablist">
        {SECTIONS.map(({ id, label, icon: Icon }, i) => (
          <div key={id} className="flex items-center gap-1">
            {i > 0 && <span className="mx-1 h-4 w-px bg-line" aria-hidden />}
            <button
              type="button"
              role="tab"
              aria-selected={sectionId === id}
              title={label}
              aria-label={label}
              onClick={() => select(id)}
              className={`flex h-8 w-11 items-center justify-center rounded-md ${
                sectionId === id ? "bg-surface-3 text-fg" : "text-muted hover:bg-surface-2 hover:text-fg"
              }`}
            >
              <Icon size={18} strokeWidth={1.75} />
            </button>
          </div>
        ))}
      </nav>
      <div className="min-h-0 flex-1">
        {sectionId === "collections" && <CollectionsPanel />}
        {sectionId === "history" && <HistoryPanel />}
        {sectionId === "environments" && <EnvironmentsPanel />}
        {sectionId === "apis" && (
          <PlaceholderPanel section={SECTIONS.find((s) => s.id === sectionId) ?? SECTIONS[0]} />
        )}
      </div>
    </aside>
  );
}

function PlaceholderPanel({ section }: { section: SectionDef }) {
  const Icon = section.icon;
  const [query, setQuery] = useState("");
  return (
    <div className="flex h-full flex-col">
      <PanelSearch value={query} onChange={setQuery} placeholder={`Filter ${section.label.toLowerCase()}`} />
      <SectionHeader>{section.label}</SectionHeader>
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 pb-16 text-center text-muted">
        <Icon size={28} />
        <p className="text-[13.5px] font-medium text-fg">{section.emptyTitle}</p>
        <p className="text-[12.5px] leading-relaxed">{section.emptyText}</p>
        {section.id === "apis" && (
          <button
            type="button"
            onClick={() => void importDialog()}
            className="mt-2 flex h-8 items-center gap-1.5 rounded-md border border-line px-3 text-[13px] text-fg hover:bg-surface-2"
          >
            <Import size={14} />
            Import a spec
          </button>
        )}
      </div>
    </div>
  );
}

export function SectionHeader({ children, right }: { children: string; right?: React.ReactNode }) {
  return (
    <div className="flex h-8 shrink-0 items-center px-4 text-[12px] font-semibold tracking-wide text-fg uppercase">
      {children}
      {right && <div className="ml-auto flex items-center">{right}</div>}
    </div>
  );
}
