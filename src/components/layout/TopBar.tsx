import { HardDrive, Import, Moon, Settings, Sun, Command } from "lucide-react";
import { importDialog } from "../../stores/dialogs";
import { useTheme } from "../../stores/theme";
import { openPalette } from "../../stores/palette";
import { useSettings } from "../../stores/settings";
import { useLayout } from "../../stores/layout";
import { UpdateButton } from "./UpdateDialog";
import { IconButton } from "../ui/IconButton";
import { Logo, Wordmark } from "./Logo";
import { QuickSearch } from "./QuickSearch";

export function TopBar() {
  const theme = useTheme((s) => s.theme);
  const setTheme = useSettings((s) => s.setTheme);
  const toggleTheme = () => setTheme(theme === "dark" ? "light" : "dark");
  const openSettings = useLayout((s) => s.setSettingsOpen);

  return (
    <header className="grid h-12 shrink-0 grid-cols-[minmax(0,1fr)_minmax(240px,400px)_minmax(0,1fr)] items-center gap-4 border-b border-line bg-surface px-3">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex shrink-0 items-center gap-2">
          <Logo />
          <Wordmark />
        </div>
        {/* Only the local workspace exists for now. */}
        <span
          title="Workspace stored on this computer"
          className="hidden h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-[13.5px] font-medium text-fg xl:flex"
        >
          <HardDrive size={15} className="text-muted" />
          Local workspace
        </span>
        <button
          type="button"
          onClick={() => void importDialog()}
          title="Import cURL, Postman or OpenAPI"
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-line px-2.5 text-[13px] hover:bg-surface-2"
        >
          <Import size={15} />
          {/* Icon only in narrow windows, so it never runs into the search field. */}
          <span className="hidden lg:inline">Import</span>
        </button>
      </div>

      <QuickSearch />

      <div className="flex items-center justify-end gap-1.5">
        <UpdateButton />
        <IconButton label="Command palette (Ctrl+Shift+P)" onClick={openPalette} className="h-8 w-8">
          <Command size={16} />
        </IconButton>
        <IconButton label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} onClick={toggleTheme} className="h-8 w-8">
          {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
        </IconButton>
        <IconButton label="Settings" onClick={() => openSettings(true)} className="h-8 w-8">
          <Settings size={17} />
        </IconButton>
      </div>
    </header>
  );
}
