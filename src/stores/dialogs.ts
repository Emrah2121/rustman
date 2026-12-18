import { create } from "zustand";

export type DialogRequest =
  | {
      kind: "confirm";
      title: string;
      message: string;
      confirmLabel: string;
      /** `null` hides the cancel button (simple message box). */
      cancelLabel: string | null;
      danger: boolean;
      resolve: (ok: boolean) => void;
    }
  | {
      kind: "prompt";
      title: string;
      label: string;
      initial: string;
      confirmLabel: string;
      resolve: (value: string | null) => void;
    }
  | { kind: "save"; tabId: string; resolve: (saved: boolean) => void }
  | { kind: "import"; resolve: (done: boolean) => void }
  | { kind: "code"; title: string; code: string; resolve: (done: boolean) => void }
  | { kind: "shortcuts"; resolve: (done: boolean) => void };

interface DialogsState {
  current: DialogRequest | null;
  open: (dialog: DialogRequest) => void;
  close: () => void;
}

/** One modal at a time; opening a new one cancels the previous one. */
export const useDialogs = create<DialogsState>()((set, get) => ({
  current: null,
  open: (dialog) => {
    cancel(get().current);
    set({ current: dialog });
  },
  close: () => set({ current: null }),
}));

function cancel(d: DialogRequest | null) {
  if (!d) return;
  if (d.kind === "prompt") d.resolve(null);
  else d.resolve(false);
}

export function confirmDialog(opts: {
  title: string;
  message: string;
  confirmLabel?: string;
  /** null hides the cancel button (a notice). */
  cancelLabel?: string | null;
  danger?: boolean;
}): Promise<boolean> {
  return new Promise((resolve) =>
    useDialogs.getState().open({
      kind: "confirm",
      confirmLabel: "OK",
      cancelLabel: "Cancel",
      danger: false,
      ...opts,
      resolve,
    }),
  );
}

export function promptDialog(opts: {
  title: string;
  label: string;
  initial?: string;
  confirmLabel?: string;
}): Promise<string | null> {
  return new Promise((resolve) =>
    useDialogs.getState().open({ kind: "prompt", initial: "", confirmLabel: "Save", ...opts, resolve }),
  );
}

export function saveDialog(tabId: string): Promise<boolean> {
  return new Promise((resolve) => useDialogs.getState().open({ kind: "save", tabId, resolve }));
}

export function importDialog(): Promise<boolean> {
  return new Promise((resolve) => useDialogs.getState().open({ kind: "import", resolve }));
}

export function codeDialog(title: string, code: string): Promise<boolean> {
  return new Promise((resolve) => useDialogs.getState().open({ kind: "code", title, code, resolve }));
}

export function shortcutsDialog(): Promise<boolean> {
  return new Promise((resolve) => useDialogs.getState().open({ kind: "shortcuts", resolve }));
}

export function showError(title: string, err: unknown): Promise<boolean> {
  const message = err instanceof Error ? err.message : typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message) : String(err);
  return new Promise((resolve) =>
    useDialogs.getState().open({ kind: "confirm", title, message, confirmLabel: "OK", cancelLabel: null, danger: false, resolve }),
  );
}
