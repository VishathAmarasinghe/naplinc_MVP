'use client';

import { create } from 'zustand';
import type { SlideTextField } from '@/lib/editor/slide-text';

export type SlideTextTarget = {
  slideId: string;
  field: SlideTextField;
};

interface SlideTextEditState {
  hovered: SlideTextTarget | null;
  focused: SlideTextTarget | null;
  /** Keep toolbar visible while emoji/icon popover is open. */
  insertPickerOpen: boolean;
  /** Slide field being edited while insert picker is open (survives blur). */
  pinnedTarget: SlideTextTarget | null;
  setHovered: (target: SlideTextTarget | null) => void;
  setFocused: (target: SlideTextTarget | null) => void;
  setInsertPickerOpen: (open: boolean) => void;
  setPinnedTarget: (target: SlideTextTarget | null) => void;
  clearFocus: () => void;
}

export const useSlideTextEditStore = create<SlideTextEditState>((set, get) => ({
  hovered: null,
  focused: null,
  insertPickerOpen: false,
  pinnedTarget: null,
  setHovered: (hovered) => set({ hovered }),
  setFocused: (focused) => set({ focused }),
  setInsertPickerOpen: (open) =>
    set({
      insertPickerOpen: open,
      ...(open ? {} : { pinnedTarget: null }),
    }),
  setPinnedTarget: (pinnedTarget) => set({ pinnedTarget }),
  clearFocus: () => {
    if (get().insertPickerOpen) return;
    set({ focused: null, hovered: null, pinnedTarget: null });
  },
}));
