import { create } from 'zustand';
import type { CanvasBridge } from './bridge.ts';

/** The bridge to the frame on screen, for code outside the canvas (toolbar, panels, live checks). */
export const useCanvasStore = create<{ bridge: CanvasBridge | null; setBridge(b: CanvasBridge | null): void }>()((set) => ({
  bridge: null,
  setBridge: (bridge) => set({ bridge }),
}));
