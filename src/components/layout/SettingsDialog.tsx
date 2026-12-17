import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useLayout } from "../../stores/layout";
import { useTheme, type Theme } from "../../stores/theme";
import { errorMessage, ipc, isTauri, type AppInfo } from "../../lib/ipc";
import { IconButton } from "../ui/IconButton";

export function SettingsDialog() {
  const open = useLayout((s) => s.settingsOpen);
  const setOpen = useLayout((s) => s.setSettingsOpen);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={() => setOpen(false)}
      onClick={(e) => e.target === ref.current && setOpen(false)}
      className="m-auto w-[560px] max-w-[90vw] rounded-md border border-line bg-surface p-0 text-fg shadow-2xl backdrop:bg-black/50"
    >
      {open && <SettingsContent onClose={() => setOpen(false)} />}
    </dialog>
  );
}

function SettingsContent({ onClose }: { onClose: () => void }) {
  const theme = useTheme((s) => s.theme);
  const setTheme = useTheme((s) => s.setTheme);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isTauri()) {
      setError("Application details are only available in the desktop app.");
      return;
    }
    ipc.appInfo().then(setInfo, (e) => setError(errorMessage(e)));
  }, []);

  return (
    <div>
      <div className="flex h-11 items-center justify-between border-b border-line px-4">
        <h2 className="text-[14px] font-semibold">Settings</h2>
        <IconButton label="Close" onClick={onClose}>
          <X size={15} />
        </IconButton>
      </div>

      <div className="space-y-6 p-4">
        <section>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Appearance</h3>
          <div className="flex gap-2" role="radiogroup" aria-label="Theme">
            {(["dark", "light"] as Theme[]).map((t) => (
              <label
                key={t}
                className="flex h-8 cursor-pointer items-center gap-2 rounded border border-line px-3 capitalize has-[:checked]:border-accent"
              >
                <input type="radio" name="theme" checked={theme === t} onChange={() => setTheme(t)} className="accent-[var(--accent)]" />
                {t}
              </label>
            ))}
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">About</h3>
          {error && <p className="text-[12px] text-muted">{error}</p>}
          {info && (
            <dl className="grid grid-cols-[140px_1fr] gap-y-1.5 text-[12px]">
              <dt className="text-muted">Version</dt>
              <dd>{info.version}</dd>
              <dt className="text-muted">Tauri</dt>
              <dd>{info.tauriVersion}</dd>
              <dt className="text-muted">Platform</dt>
              <dd>
                {info.platform} ({info.arch})
              </dd>
              <dt className="text-muted">Data location</dt>
              <dd className="break-all font-mono text-[11.5px] select-text">{info.dataDir}</dd>
            </dl>
          )}
        </section>
      </div>
    </div>
  );
}
