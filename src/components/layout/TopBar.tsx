import { ChevronDown, HardDrive, Moon, Settings, Sun } from "lucide-react";
import { useTheme } from "../../stores/theme";
import { useSettings } from "../../stores/settings";
import { UpdateButton } from "./UpdateDialog";
import { useLayout } from "../../stores/layout";
import { IconButton } from "../ui/IconButton";
import { Logo, Wordmark } from "./Logo";

export function TopBar() {
  const theme = useTheme((s) => s.theme);
  const setTheme = useSettings((s) => s.setTheme);
  const toggleTheme = () => setTheme(theme === "dark" ? "light" : "dark");
  const openSettings = useLayout((s) => s.setSettingsOpen);

  return (
    <header className="flex h-10 shrink-0 items-center gap-3 border-b border-line bg-surface px-3">
      <div className="flex items-center gap-2">
        <Logo />
        <Wordmark />
      </div>

      <div className="h-4 w-px bg-line" />

      {/* Only the local workspace exists for now; it is shown as a selector so
          additional workspaces can be added without changing the layout. */}
      <button
        type="button"
        title="Workspace"
        className="flex h-7 items-center gap-1.5 rounded px-2 text-muted hover:bg-surface-3 hover:text-fg"
      >
        <HardDrive size={14} />
        <span>Local workspace</span>
        <ChevronDown size={13} className="opacity-60" />
      </button>

      <div className="ml-auto flex items-center gap-1">
        <select
          className="field h-7 w-44 cursor-pointer text-muted"
          aria-label="Active environment"
          title="Active environment"
          defaultValue=""
        >
          <option value="">No environment</option>
        </select>
        <UpdateButton />
        <IconButton label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} onClick={toggleTheme}>
          {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
        </IconButton>
        <IconButton label="Settings" onClick={() => openSettings(true)}>
          <Settings size={15} />
        </IconButton>
      </div>
    </header>
  );
}
