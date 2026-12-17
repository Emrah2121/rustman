import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useLayout } from "../../stores/layout";
import { useTheme, type Theme } from "../../stores/theme";
import { useSettings } from "../../stores/settings";
import { useHistory } from "../../stores/history";
import { confirmDialog, showError } from "../../stores/dialogs";
import { Button } from "../ui/Button";
import { useUpdater } from "../../stores/updater";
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
  const setTheme = useSettings((s) => s.setTheme);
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

        <RequestSettings />
        <HistorySettings />

        <section>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">About</h3>
          {error && <p className="text-[12px] text-muted">{error}</p>}
          {info && (
            <dl className="grid grid-cols-[140px_1fr] gap-y-1.5 text-[12px]">
              <dt className="text-muted">Version</dt>
              <dd>{info.version}</dd>
              <dt className="text-muted">Updates</dt>
              <dd>
                <UpdateCheck />
              </dd>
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

function SectionTitle({ children }: { children: string }) {
  return <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">{children}</h3>;
}

function RequestSettings() {
  const settings = useSettings((s) => s.settings);
  const update = useSettings((s) => s.update);
  const [timeout, setTimeoutText] = useState(String(settings.timeoutMs / 1000));
  const [error, setError] = useState<string | null>(null);

  const saveTimeout = () => {
    const seconds = Number(timeout);
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 600) {
      setError("Enter a timeout between 0.001 and 600 seconds.");
      return;
    }
    setError(null);
    update({ timeoutMs: Math.round(seconds * 1000) }).catch((e: Error) => setError(e.message));
  };

  return (
    <section>
      <SectionTitle>Requests</SectionTitle>
      <div className="space-y-2 text-[12.5px]">
        <label className="flex items-center gap-3">
          <span className="w-40 text-muted">Request timeout (seconds)</span>
          <input
            type="number"
            min={0.001}
            max={600}
            step="any"
            value={timeout}
            onChange={(e) => setTimeoutText(e.target.value)}
            onBlur={saveTimeout}
            onKeyDown={(e) => e.key === "Enter" && saveTimeout()}
            className="field w-24"
          />
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={settings.followRedirects}
            onChange={(e) => void update({ followRedirects: e.target.checked }).catch((err: Error) => setError(err.message))}
            className="accent-[var(--accent)]"
          />
          Follow redirects automatically
        </label>
        <p className="text-[11.5px] text-faint">TLS certificates are always verified.</p>
        <label className="flex items-center gap-2 pt-1">
          <input
            type="checkbox"
            checked={settings.autoSave}
            onChange={(e) => void update({ autoSave: e.target.checked }).catch((err: Error) => setError(err.message))}
            className="accent-[var(--accent)]"
          />
          Auto-save changes to saved requests
        </label>
        <p className="text-[11.5px] text-faint">
          When off, save with Ctrl+S or the Save button. New requests are always saved by choosing a collection.
        </p>
        {error && <p className="text-[12px] text-danger">{error}</p>}
      </div>
    </section>
  );
}

function HistorySettings() {
  const enabled = useSettings((s) => s.settings.historyEnabled);
  const update = useSettings((s) => s.update);
  const clear = useHistory((s) => s.clear);

  const onClear = async () => {
    const ok = await confirmDialog({
      title: "Clear history?",
      message: "All history entries will be deleted permanently.",
      confirmLabel: "Clear",
      danger: true,
    });
    if (ok) await clear().catch((e) => showError("Could not clear history", e));
  };

  return (
    <section>
      <SectionTitle>History</SectionTitle>
      <div className="flex items-center gap-3 text-[12.5px]">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => void update({ historyEnabled: e.target.checked }).catch((err) => showError("Could not save", err))}
            className="accent-[var(--accent)]"
          />
          Save sent requests to history
        </label>
        <Button className="ml-auto" onClick={onClear}>
          Clear history
        </Button>
      </div>
      <p className="mt-1 text-[11.5px] text-faint">Passwords, tokens and API keys are never written to history.</p>
    </section>
  );
}

function UpdateCheck() {
  const status = useUpdater((s) => s.status);
  const check = useUpdater((s) => s.check);
  const openDialog = useUpdater((s) => s.openDialog);
  const label: Record<string, string> = {
    checking: "Checking…",
    upToDate: "Rustman is up to date.",
    available: `Version ${"version" in status ? status.version : ""} is available.`,
    downloading: "Downloading the update…",
    installing: "Installing the update…",
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        className="h-6 px-2 text-[11.5px]"
        disabled={status.state === "checking" || status.state === "downloading" || status.state === "installing"}
        onClick={async () => {
          await check();
          const s = useUpdater.getState().status.state;
          if (s === "available") openDialog();
        }}
      >
        Check for updates
      </Button>
      {status.state === "available" && (
        <Button variant="primary" className="h-6 px-2 text-[11.5px]" onClick={openDialog}>
          Update
        </Button>
      )}
      <span className={status.state === "error" ? "text-danger" : "text-muted"}>
        {status.state === "error" ? status.message : (label[status.state] ?? "")}
      </span>
    </div>
  );
}
