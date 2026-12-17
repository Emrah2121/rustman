import { useEffect } from "react";
import { useSettings } from "./stores/settings";
import { useCollections } from "./stores/collections";
import { useEnvironments } from "./stores/environments";
import { EnvironmentEditor } from "./components/environments/EnvironmentEditor";
import { DialogHost } from "./components/ui/DialogHost";
import { ContextMenu } from "./components/ui/ContextMenu";
import { UpdateDialog } from "./components/layout/UpdateDialog";
import { VariablePopover } from "./components/environments/VariablePopover";
import { CommandPalette } from "./components/layout/CommandPalette";
import { useUpdater } from "./stores/updater";
import { useLayout } from "./stores/layout";
import { installShortcuts } from "./lib/shortcuts";
import { installAutoSave } from "./lib/autoSave";
import { TopBar } from "./components/layout/TopBar";
import { StatusBar } from "./components/layout/StatusBar";
import { Workspace } from "./components/layout/Workspace";
import { SettingsDialog } from "./components/layout/SettingsDialog";
import { SidebarPanel } from "./components/sidebar/Sidebar";
import { SplitPane } from "./components/ui/SplitPane";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";

const sidebarPanel = (
  <ErrorBoundary area="The sidebar">
    <SidebarPanel />
  </ErrorBoundary>
);
const workspace = <Workspace />;

export default function App() {
  const sidebarOpen = useLayout((s) => s.sidebarOpen);
  const sidebarWidth = useLayout((s) => s.sidebarWidth);
  const setSidebarWidth = useLayout((s) => s.setSidebarWidth);

  useEffect(installShortcuts, []);
  useEffect(installAutoSave, []);
  useEffect(() => {
    void useSettings.getState().load();
    void useCollections.getState().load();
    void useEnvironments.getState().load().catch(() => {});
    // Look for a new release shortly after startup, without interrupting.
    const timer = window.setTimeout(() => void useUpdater.getState().check(true), 4000);
    // Long-running sessions still hear about new releases.
    const interval = window.setInterval(() => void useUpdater.getState().check(true), 6 * 60 * 60 * 1000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, []);

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="flex min-h-0 flex-1">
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
      <EnvironmentEditor />
      <DialogHost />
      <ContextMenu />
      <UpdateDialog />
      <VariablePopover />
      <CommandPalette />
    </div>
  );
}
