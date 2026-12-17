import { create } from "zustand";
import { persist } from "zustand/middleware";

export type SidebarSection = "collections" | "history" | "environments" | "apis";
export type ResponseLayout = "stacked" | "side-by-side";

interface LayoutState {
  sidebarSection: SidebarSection;
  sidebarOpen: boolean;
  sidebarWidth: number;
  responseLayout: ResponseLayout;
  /** Size in px of the request editor pane (height when stacked, width when side-by-side). */
  editorSize: number;
  settingsOpen: boolean;
  selectSection: (section: SidebarSection) => void;
  toggleSidebar: () => void;
  setSidebarWidth: (px: number) => void;
  toggleResponseLayout: () => void;
  setEditorSize: (px: number) => void;
  setSettingsOpen: (open: boolean) => void;
}

export const useLayout = create<LayoutState>()(
  persist(
    (set) => ({
      sidebarSection: "collections",
      sidebarOpen: true,
      sidebarWidth: 300,
      responseLayout: "stacked",
      editorSize: 320,
      settingsOpen: false,
      selectSection: (section) => set({ sidebarSection: section, sidebarOpen: true }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      setSidebarWidth: (sidebarWidth) => set({ sidebarWidth }),
      toggleResponseLayout: () =>
        set((s) => ({
          responseLayout: s.responseLayout === "stacked" ? "side-by-side" : "stacked",
          editorSize: s.responseLayout === "stacked" ? 560 : 320,
        })),
      setEditorSize: (editorSize) => set({ editorSize }),
      setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
    }),
    {
      name: "rustman.layout",
      partialize: ({ settingsOpen: _, ...rest }) => rest,
    },
  ),
);
