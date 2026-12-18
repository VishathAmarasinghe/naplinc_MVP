import { create } from 'zustand';
import type { CanvasBridge } from './bridge.ts';

type CanvasState = {
  /** The bridge to the frame on screen, for code outside the canvas (toolbar, panels, live checks). */
  bridge: CanvasBridge | null;
  /** The image whose picture a drag repositions inside its frame (instead of moving the part). */
  cropNodeId: string | null;
  setBridge(b: CanvasBridge | null): void;
  setCropNode(id: string | null): void;
};

export const useCanvasStore = create<CanvasState>()((set) => ({
  bridge: null,
  cropNodeId: null,
  setBridge: (bridge) => set({ bridge }),
  setCropNode: (cropNodeId) => set({ cropNodeId }),
}));
