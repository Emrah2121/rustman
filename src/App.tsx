import { useEffect } from "react";
import { useSettings } from "./stores/settings";
import { useCollections } from "./stores/collections";
import { DialogHost } from "./components/ui/DialogHost";
import { ContextMenu } from "./components/ui/ContextMenu";
import { useLayout } from "./stores/layout";
import { installShortcuts } from "./lib/shortcuts";
import { TopBar } from "./components/layout/TopBar";
import { StatusBar } from "./components/layout/StatusBar";
import { Workspace } from "./components/layout/Workspace";
import { SettingsDialog } from "./components/layout/SettingsDialog";
import { SidebarPanel, SidebarRail } from "./components/sidebar/Sidebar";
import { SplitPane } from "./components/ui/SplitPane";

const sidebarPanel = <SidebarPanel />;
const workspace = <Workspace />;

export default function App() {
  const sidebarOpen = useLayout((s) => s.sidebarOpen);
  const sidebarWidth = useLayout((s) => s.sidebarWidth);
  const setSidebarWidth = useLayout((s) => s.setSidebarWidth);

  useEffect(installShortcuts, []);
  useEffect(() => {
    void useSettings.getState().load();
    void useCollections.getState().load();
  }, []);

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <SidebarRail />
        {sidebarOpen ? (
          <SplitPane
            className="flex-1"
            direction="horizontal"
            size={sidebarWidth}
            onResize={setSidebarWidth}
            minFirst={200}
            minSecond={520}
            label="Resize sidebar"
            first={sidebarPanel}
            second={workspace}
          />
        ) : (
          <div className="min-w-0 flex-1">{workspace}</div>
        )}
      </div>
      <StatusBar />
      <SettingsDialog />
      <DialogHost />
      <ContextMenu />
    </div>
  );
}
