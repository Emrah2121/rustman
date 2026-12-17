import { create } from "zustand";

export interface MenuItem {
  label: string;
  danger?: boolean;
  onSelect: () => void;
}

interface ContextMenuState {
  menu: { x: number; y: number; items: MenuItem[] } | null;
  show: (x: number, y: number, items: MenuItem[]) => void;
  hide: () => void;
}

export const useContextMenu = create<ContextMenuState>()((set) => ({
  menu: null,
  show: (x, y, items) => set({ menu: { x, y, items } }),
  hide: () => set({ menu: null }),
}));
