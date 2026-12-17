import { create } from "zustand";

interface Anchor {
  left: number;
  top: number;
  bottom: number;
}

interface VariablePopoverState {
  name: string | null;
  anchor: Anchor | null;
  /** Kept open while the user works inside it. */
  pinned: boolean;
  show: (name: string, anchor: Anchor) => void;
  hide: () => void;
  setPinned: (pinned: boolean) => void;
}

let openTimer: number | undefined;
let closeTimer: number | undefined;

export const useVariablePopover = create<VariablePopoverState>()((set) => ({
  name: null,
  anchor: null,
  pinned: false,
  show: (name, anchor) => set({ name, anchor, pinned: false }),
  hide: () => set({ name: null, anchor: null, pinned: false }),
  setPinned: (pinned) => set({ pinned }),
}));

/** Opens after a short hover, so moving the mouse across a field does not flash popovers. */
export function hoverVariable(name: string, rect: DOMRect) {
  window.clearTimeout(closeTimer);
  const s = useVariablePopover.getState();
  if (s.pinned) return;
  if (s.name === name && s.anchor && Math.abs(s.anchor.left - rect.left) < 1) return;
  window.clearTimeout(openTimer);
  const anchor = { left: rect.left, top: rect.top, bottom: rect.bottom };
  openTimer = window.setTimeout(() => useVariablePopover.getState().show(name, anchor), s.name ? 0 : 250);
}

/** Closes after a grace period, so the pointer can travel into the popover. */
export function leaveVariable() {
  window.clearTimeout(openTimer);
  window.clearTimeout(closeTimer);
  closeTimer = window.setTimeout(() => {
    if (!useVariablePopover.getState().pinned) useVariablePopover.getState().hide();
  }, 300);
}

export function keepVariablePopover() {
  window.clearTimeout(closeTimer);
}
