'use client';

import { create } from 'zustand';
import {
  DEFAULT_CORNER_STYLE,
  DEFAULT_COUNTER_STYLE,
  type CounterStyle,
  type CornerElementStyle,
  type SlideChromeState,
} from '@/lib/editor/slide-chrome';

interface SlideChromeStore extends SlideChromeState {
  setCounter: (patch: Partial<CounterStyle>) => void;
  setCorner: (patch: Partial<CornerElementStyle>) => void;
  resetCounter: () => void;
  resetCorner: () => void;
}

export const useSlideChromeStore = create<SlideChromeStore>((set) => ({
  counter: { ...DEFAULT_COUNTER_STYLE },
  corner: { ...DEFAULT_CORNER_STYLE },

  setCounter: (patch) =>
    set((state) => ({
      counter: { ...state.counter, ...patch },
    })),

  setCorner: (patch) =>
    set((state) => ({
      corner: { ...state.corner, ...patch },
    })),

  resetCounter: () => set({ counter: { ...DEFAULT_COUNTER_STYLE } }),

  resetCorner: () => set({ corner: { ...DEFAULT_CORNER_STYLE } }),
}));
