import { useEffect, useRef } from "react";
import { Download } from "lucide-react";
import { useUpdater } from "../../stores/updater";
import { formatBytes } from "../../lib/format";
import { Button } from "../ui/Button";
import { Logo } from "./Logo";

/** Top bar button, shown only when a newer version is available. */
export function UpdateButton() {
  const status = useUpdater((s) => s.status);
  const openDialog = useUpdater((s) => s.openDialog);
  if (status.state !== "available" && status.state !== "downloading" && status.state !== "installing") return null;
  return (
    <button
      type="button"
      onClick={openDialog}
      title={`Rustman ${status.version} is available`}
      className="relative flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-semibold text-accent-fg hover:bg-accent-hover"
    >
      <Download size={15} /> Update
      <span className="absolute -right-1 -top-1 flex h-2.5 w-2.5">
        <span className="absolute h-full w-full animate-ping rounded-full bg-accent opacity-60" />
        <span className="relative h-2.5 w-2.5 rounded-full border-2 border-surface bg-accent" />
      </span>
    </button>
  );
}

export function UpdateDialog() {
  const open = useUpdater((s) => s.dialogOpen);
  const status = useUpdater((s) => s.status);
  const close = useUpdater((s) => s.closeDialog);
  const install = useUpdater((s) => s.install);
  const check = useUpdater((s) => s.check);
  const ref = useRef<HTMLDialogElement>(null);
  const busy = status.state === "downloading" || status.state === "installing";

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      className="m-auto w-[520px] max-w-[90vw] rounded-lg border border-line bg-surface p-0 text-fg shadow-2xl backdrop:bg-black/50"
    >
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <Logo size={36} />
        <div>
          <h2 className="text-[16px] font-semibold">
            {status.state === "available" ? "A new version of Rustman is available" : "Software update"}
          </h2>
          {status.state === "available" && (
            <p className="text-[13px] text-muted">
              Version {status.version} is ready to install. You have {__APP_VERSION__}.
            </p>
          )}
        </div>
      </div>
      <div className="space-y-3 p-4 text-[13px]">
        {status.state === "available" && (
          <>
            {status.notes && (
              <pre className="max-h-56 overflow-auto rounded border border-line bg-bg p-3 font-sans text-[12px] whitespace-pre-wrap text-muted select-text">
                {status.notes}
              </pre>
            )}
            <p className="text-[12px] text-faint">
              The update is downloaded from GitHub, its signature is verified, then Rustman restarts. Your collections,
              history and settings are kept.
            </p>
          </>
        )}
        {status.state === "downloading" && (
          <>
            <p>Downloading Rustman {status.version}…</p>
            <div className="h-1.5 overflow-hidden rounded bg-surface-3">
              <div
                className="h-full bg-accent transition-[width]"
                style={{ width: status.total ? `${Math.min(100, (status.downloaded / status.total) * 100)}%` : "30%" }}
              />
            </div>
            <p className="text-[12px] text-muted">
              {formatBytes(status.downloaded)}
              {status.total ? ` of ${formatBytes(status.total)}` : ""}
            </p>
          </>
        )}
        {status.state === "installing" && <p>Installing Rustman {status.version}. The app will restart…</p>}
        {status.state === "error" && <p className="text-danger select-text">{status.message}</p>}
        {(status.state === "upToDate" || status.state === "idle" || status.state === "checking") && (
          <p>{status.state === "checking" ? "Checking for updates…" : `Rustman ${__APP_VERSION__} is the latest version.`}</p>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button onClick={close} disabled={busy}>
            {status.state === "available" ? "Later" : "Close"}
          </Button>
          {status.state === "available" && (
            <button
              type="button"
              autoFocus
              onClick={() => void install()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-4 text-[13px] font-semibold text-accent-fg hover:bg-accent-hover"
            >
              <Download size={15} /> Update now
            </button>
          )}
          {status.state === "error" && (
            <Button variant="primary" onClick={() => void check()}>
              Try again
            </Button>
          )}
        </div>
      </div>
    </dialog>
  );
}
