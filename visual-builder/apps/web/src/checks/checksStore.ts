import { create } from 'zustand';
import type { CheckItem } from '@vb/schema';

type ChecksState = {
  pageId: string | null;
  items: CheckItem[];
  /** The last edit-to-checks time in ms (redraw start to checks done), for the Debug panel. */
  lastMs: number | null;
  fontsReady: boolean;
  set: (s: Partial<Omit<ChecksState, 'set'>>) => void;
};

export const useChecks = create<ChecksState>()((set) => ({
  pageId: null,
  items: [],
  lastMs: null,
  fontsReady: false,
  set: (s) => set(s),
}));
